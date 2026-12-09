"""Run one eval case with and without a skill in clean, identical folders.

Each run gets a fresh work folder with the case files. The with-skill arm also gets the skill
(without its evals/ folder, so no answer key is visible) in .claude/skills/<name>. Both arms run
`claude -p` with project settings only, no CLAUDE.md, no MCP servers and the same tools.

--fresh runs Claude Code as a new user has it instead: a config folder that holds nothing but a
login (BENCH_CONFIG_DIR, logged in with `claude` and /login once), the plan's default model, user
and project settings loaded, and every built-in tool allowed, as if each permission prompt was
accepted. Claude.ai connectors of the account stay off, since a new user has none.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
BASH = r"C:\Program Files\Git\bin\bash.exe" if os.name == "nt" else "bash"


def read_case(case_dir: Path) -> tuple[dict, str]:
    text = (case_dir / "prompt.md").read_text(encoding="utf-8")
    _, front, body = text.split("---", 2)
    meta: dict = {}
    for line in front.strip().splitlines():
        key, _, value = line.partition(":")
        meta[key.strip()] = value.strip()
    tools = meta.get("allowed_tools", "[]").strip("[]")
    meta["allowed_tools"] = [t.strip() for t in tools.split(",") if t.strip()]
    return meta, body.strip()


FRESH_TOOLS = ["Bash", "PowerShell", "Read", "Write", "Edit", "Glob", "Grep", "WebFetch", "WebSearch",
               "Skill", "Agent", "TodoWrite", "NotebookEdit"]


def record(run_dir: Path, case: str, arm: str, n: int, model: str | None, arm_skill: Path | None,
           code, err: str, seconds: int) -> dict:
    """Read the run's trace, write answer.md and run.json, and return the run info."""
    final, cost, turns, skill_used = "", None, None, False
    for line in (run_dir / "trace.jsonl").read_text(encoding="utf-8").splitlines():
        try:
            ev = json.loads(line)
        except json.JSONDecodeError:
            continue
        if ev.get("type") == "system" and ev.get("subtype") == "init" and not model:
            model = ev.get("model")
        if ev.get("type") == "result":
            final, cost, turns = ev.get("result") or "", ev.get("total_cost_usd"), ev.get("num_turns")
        if ev.get("type") == "assistant":
            for block in ev.get("message", {}).get("content", []):
                if block.get("type") == "tool_use" and block.get("name") == "Skill":
                    skill_used = skill_used or bool(arm_skill and arm_skill.name in json.dumps(block.get("input")))
                if arm_skill and block.get("type") == "tool_use" and block.get("name") in ("Read", "Bash", "PowerShell"):
                    used = json.dumps(block.get("input", {})).replace("\\\\", "/")
                    skill_used = skill_used or f"skills/{arm_skill.name}" in used
    (run_dir / "answer.md").write_text(final, encoding="utf-8")
    info = {"case": case, "arm": arm, "run": n, "model": model, "exit": code,
            "seconds": seconds, "turns": turns, "list_cost_usd": cost, "skill_used": skill_used,
            "stderr_tail": err}
    (run_dir / "run.json").write_text(json.dumps(info, indent=2), encoding="utf-8")
    print(json.dumps({k: info[k] for k in ("case", "arm", "run", "exit", "seconds", "skill_used")}),
          flush=True)
    return info


def one_run(skill_dir: Path, case_dir: Path, arm: str, n: int, out: Path, model: str | None,
            invoke: bool, shell: str = "Bash", arm_skill: Path | None = None, fresh: bool = False,
            timeout: int | None = None) -> dict:
    """arm_skill is the skill this arm gets: the tested skill, another skill to compare with, or None."""
    meta, prompt = read_case(case_dir)
    if fresh:
        meta["allowed_tools"] = sorted(set(FRESH_TOOLS) | set(meta["allowed_tools"]))
    elif shell != "Bash":
        meta["allowed_tools"] = [shell if t == "Bash" else t for t in meta["allowed_tools"]]
    if invoke and arm_skill:
        prompt = f"/{arm_skill.name} {prompt}"
    run_dir = out / case_dir.name / arm / f"run-{n}"
    work = run_dir / "work"
    done = run_dir / "run.json"
    if done.exists() and json.loads(done.read_text(encoding="utf-8"))["exit"] == 0:
        return json.loads(done.read_text(encoding="utf-8"))
    if run_dir.exists():
        shutil.rmtree(run_dir)
    work.mkdir(parents=True)
    scaffold = case_dir / "place-files.sh"
    if scaffold.exists():
        subprocess.run([BASH, str(scaffold)], cwd=work, check=True, creationflags=NO_WINDOW)
    if arm_skill:
        shutil.copytree(arm_skill, work / ".claude" / "skills" / arm_skill.name,
                        ignore=shutil.ignore_patterns(".git", "evals", "__pycache__"))
    env = dict(os.environ, CLAUDE_CODE_DISABLE_CLAUDE_MDS="1", CLAUDE_CODE_DISABLE_AUTO_MEMORY="1",
               CLAUDE_CODE_DISABLE_BACKGROUND_TASKS="1")  # -p never wakes on a background job
    tmp =run_dir / "tmp"  # own temp folder, so parallel runs never share a browser session
    tmp.mkdir()
    env.update(TEMP=str(tmp), TMP=str(tmp), TMPDIR=str(tmp))
    config_dir = os.environ.get("BENCH_CONFIG_DIR")
    if config_dir:  # a separate Claude Code config: an API-key login bills API credit, a plan login the plan
        env["CLAUDE_CONFIG_DIR"] = str(Path(config_dir).expanduser())
        for var in ("CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT", "ANTHROPIC_API_KEY",
                    "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN"):
            env.pop(var, None)
    cmd = [shutil.which("claude") or "claude", "-p", "--output-format", "stream-json", "--verbose",
           "--strict-mcp-config", "--no-session-persistence",
           "--permission-mode", "dontAsk", "--max-turns", meta.get("max_turns", "80"),
           "--allowedTools", *meta["allowed_tools"]]
    if model:
        cmd += ["--model", model]
    if not fresh:
        cmd += ["--setting-sources", "project"]
    started = time.time()
    timeout = timeout or int(meta.get("timeout_seconds", "1800"))
    with open(run_dir / "trace.jsonl", "w", encoding="utf-8") as trace:
        try:
            proc = subprocess.run(cmd, cwd=work, env=env, input=prompt, stdout=trace,
                                  stderr=subprocess.PIPE, text=True, encoding="utf-8", errors="replace",
                                  timeout=timeout, creationflags=NO_WINDOW, check=False)
            code, err = proc.returncode, proc.stderr[-2000:]
        except subprocess.TimeoutExpired:
            code, err = "timeout", ""
    return record(run_dir, case_dir.name, arm, n, model, arm_skill, code, err, round(time.time() - started))


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("skill_dir", type=Path)
    ap.add_argument("--cases", nargs="+", required=True, help="case folder names under evals/")
    ap.add_argument("--runs", type=int, default=3)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--model", default=None, help="default: claude-sonnet-5-5, or the plan's default with --fresh")
    ap.add_argument("--fresh", action="store_true",
                    help="run Claude Code as a new user has it (needs BENCH_CONFIG_DIR, see the docstring)")
    ap.add_argument("-j", "--jobs", type=int, default=2)
    ap.add_argument("--timeout", type=int, default=None, help="seconds per run; default: the case's timeout_seconds")
    ap.add_argument("--invoke", action="store_true",
                    help="start the with-skill prompt with /<skill>, as a user calling it would")
    ap.add_argument("--shell", default="Bash", choices=["Bash", "PowerShell"],
                    help="shell tool given to every arm in place of Bash")
    ap.add_argument("--compare", nargs="*", type=Path, default=[],
                    help="other skill folders to run as extra arms (arm name: skill_<folder name>)")
    args = ap.parse_args()
    if args.fresh and not os.environ.get("BENCH_CONFIG_DIR"):
        ap.error("--fresh needs BENCH_CONFIG_DIR: a config folder with nothing but a login")
    if not args.fresh and not args.model:
        args.model = "claude-sonnet-5-5"
    skill_dir = args.skill_dir.resolve()
    arms = [("with_skill", skill_dir), ("without_skill", None)]
    arms += [(f"skill_{d.resolve().name}", d.resolve()) for d in args.compare]
    jobs = [(skill_dir, skill_dir / "evals" / c, arm, n, args.out.resolve(), args.model, args.invoke, args.shell, s,
             args.fresh, args.timeout)
            for c in args.cases for n in range(1, args.runs + 1) for arm, s in arms]
    with ThreadPoolExecutor(max_workers=args.jobs) as pool:
        results = list(pool.map(lambda a: one_run(*a), jobs))
    bad = [r for r in results if r["exit"] != 0]
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
