"""Grade every run of one skill blind: answers get random letters, one judge call per run.

The judge sees the task, the checks of its case, the final answer and the files the agent
wrote (inputs from the case and the skill copy are left out). It never sees the arm.
Writes grading.json per run and blind_mapping.json beside the runs.
"""

from __future__ import annotations

import argparse
import json
import os
import random
import re
import shutil
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
DATA_URI = re.compile(r"(data:[a-z]+/[a-z0-9.+-]+;base64,)[A-Za-z0-9+/=]+")
TEXT = {".md", ".html", ".htm", ".css", ".js", ".mjs", ".json", ".txt", ".csv", ".svg", ".py"}

JUDGE = """You grade one anonymous answer to a task, check by check. Be strict and literal.
A check passes only if the answer or the files clearly meet it. Quote short evidence.
Also list claims in the answer you judge factually wrong about the task's inputs (not opinions).

## Task given to the agent
{prompt}

## Checks
{checks}

## Final answer of the agent
{answer}

## Files the agent wrote
{files}

Reply with JSON only, no fence:
{{"checks": [{{"id": "<check id>", "pass": true, "evidence": "<short quote or reason>"}}],
 "wrong_claims": ["<claim>"]}}
"""


def case_checks(case_dir: Path) -> list[tuple[str, str]]:
    out = []
    for g in sorted((case_dir / "graders").glob("*.md")):
        body = g.read_text(encoding="utf-8").split("---", 2)[2].strip()
        out.append((g.stem, body))
    return out


def show(p: Path, label: str) -> str:
    body = DATA_URI.sub(r"\1<embedded image removed>", p.read_text(encoding="utf-8", errors="replace"))
    return f"### {label}\n```\n{body}\n```"


def written_files(work: Path, case_dir: Path) -> str:
    """Files the agent wrote: everything new in its folder, plus reports it left in its temp folder."""
    inputs = {p.relative_to(case_dir / "files") for p in (case_dir / "files").rglob("*") if p.is_file()}
    parts = []
    for p in sorted(work.rglob("*")):
        rel = p.relative_to(work)
        if not p.is_file() or rel.parts[0] == ".claude" or "node_modules" in rel.parts or rel in inputs:
            continue
        if p.suffix.lower() not in TEXT:
            parts.append(f"### {rel.as_posix()} (binary, {p.stat().st_size} bytes)")
            continue
        parts.append(show(p, rel.as_posix()))
    tmp = work.parent / "tmp"
    if tmp.is_dir():
        for p in sorted(tmp.rglob("*")):
            rel = p.relative_to(tmp)
            if p.is_file() and rel.parts[0] != "claude" and not rel.parts[0].startswith("playwright") \
                    and (p.suffix.lower() in (".md", ".html") or p.name.startswith("findings")):
                parts.append(show(p, f"(temp folder) {rel.as_posix()}"))
    return "\n\n".join(parts) or "(none)"


def judge(run_dir: Path, case_dir: Path, letter: str, model: str, scratch: Path) -> None:
    prompt = (case_dir / "prompt.md").read_text(encoding="utf-8").split("---", 2)[2].strip()
    checks = case_checks(case_dir)
    text = JUDGE.format(prompt=prompt,
                        checks="\n".join(f"- {cid}: {body}" for cid, body in checks),
                        answer=(run_dir / "answer.md").read_text(encoding="utf-8") or "(empty)",
                        files=written_files(run_dir / "work", case_dir))
    cwd = scratch / letter
    cwd.mkdir(parents=True, exist_ok=True)
    env = dict(os.environ, CLAUDE_CODE_DISABLE_CLAUDE_MDS="1", CLAUDE_CODE_DISABLE_AUTO_MEMORY="1",
               CLAUDE_CODE_MAX_OUTPUT_TOKENS="16000")  # a verdict is ~2k tokens; one runaway reply cost $2.65
    config_dir = os.environ.get("BENCH_CONFIG_DIR")
    if config_dir:  # a Claude Code config logged in with an API key: bills API credit, not the plan
        env["CLAUDE_CONFIG_DIR"] = str(Path(config_dir).expanduser())
        for var in ("CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT", "ANTHROPIC_API_KEY",
                    "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN"):
            env.pop(var, None)
    cmd = [shutil.which("claude") or "claude", "-p", "--model", model, "--output-format", "json",
           "--setting-sources", "project", "--strict-mcp-config", "--no-session-persistence",
           "--disable-slash-commands", "--max-turns", "1", "--tools", ""]
    verdict = None
    for _ in range(3):
        proc = subprocess.run(cmd, cwd=cwd, env=env, input=text, capture_output=True, text=True,
                              encoding="utf-8", creationflags=NO_WINDOW, check=False)
        try:
            raw = json.loads(proc.stdout)["result"].strip()
            raw = raw[raw.index("{"): raw.rindex("}") + 1]
            verdict = json.loads(raw)
            break
        except (ValueError, KeyError):
            (cwd / "last_raw.txt").write_text(f"{proc.stdout}\n---\n{proc.stderr}", encoding="utf-8")
    if verdict is None:
        print(f"{letter}: judge gave no valid JSON in 3 tries, see {cwd / 'last_raw.txt'}", flush=True)
        return
    ids = {cid for cid, _ in checks}
    verdict["checks"] = [c for c in verdict["checks"] if c.get("id") in ids]
    verdict["passed"] = sum(1 for c in verdict["checks"] if c.get("pass"))
    verdict["total"] = len(checks)
    verdict["letter"] = letter
    (run_dir / "grading.json").write_text(json.dumps(verdict, indent=2), encoding="utf-8")
    print(f"{letter}: {verdict['passed']}/{verdict['total']}", flush=True)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("skill_dir", type=Path)
    ap.add_argument("runs_dir", type=Path)
    ap.add_argument("--model", default="claude-opus-5-5")
    ap.add_argument("-j", "--jobs", type=int, default=2)
    ap.add_argument("--only-missing", action="store_true")
    args = ap.parse_args()
    runs = sorted(p.parent for p in args.runs_dir.rglob("run.json"))
    letters = [f"R{i:02d}" for i in range(len(runs))]
    random.Random(7).shuffle(letters)
    mapping = {letter: str(r.relative_to(args.runs_dir)) for letter, r in zip(letters, runs)}
    (args.runs_dir / "blind_mapping.json").write_text(json.dumps(mapping, indent=2), encoding="utf-8")
    scratch = args.runs_dir / "_judge"
    jobs = []
    for letter, r in zip(letters, runs):
        if args.only_missing and (r / "grading.json").exists():
            continue
        case_dir = args.skill_dir / "evals" / r.relative_to(args.runs_dir).parts[0]
        jobs.append((r, case_dir, letter, args.model, scratch))
    with ThreadPoolExecutor(max_workers=args.jobs) as pool:
        list(pool.map(lambda a: judge(*a), jobs))


if __name__ == "__main__":
    main()
