"""Aggregate graded runs of one skill: score per case and arm, and how often each check passed.

Usage: python summarize.py runs/<skill>   (writes runs/<skill>/summary.json and prints a table)
"""

from __future__ import annotations

import json
import statistics
import sys
from collections import defaultdict
from pathlib import Path


def main() -> None:
    root = Path(sys.argv[1])
    cases: dict = defaultdict(lambda: defaultdict(list))
    checks: dict = defaultdict(lambda: defaultdict(lambda: defaultdict(int)))
    for grading in sorted(root.glob("*/*/run-*/grading.json")):
        run_dir = grading.parent
        case, arm = run_dir.parent.parent.name, run_dir.parent.name
        g = json.loads(grading.read_text(encoding="utf-8"))
        info = json.loads((run_dir / "run.json").read_text(encoding="utf-8"))
        trace = [json.loads(line) for line in (run_dir / "trace.jsonl").read_text(encoding="utf-8").splitlines()
                 if line.startswith("{")]
        usage = next((e.get("usage", {}) for e in trace if e.get("type") == "result"), {})
        tokens = sum(usage.get(k, 0) for k in ("input_tokens", "output_tokens",
                                                "cache_read_input_tokens", "cache_creation_input_tokens"))
        cases[case][arm].append({"run": run_dir.name, "passed": g["passed"], "total": g["total"],
                                 "wrong": len(g.get("wrong_claims", [])), "tokens": tokens,
                                 "skill_used": info["skill_used"]})
        for c in g["checks"]:
            checks[case][c["id"]][arm] += 1 if c["pass"] else 0
    out = {}
    for case, arms in sorted(cases.items()):
        out[case] = {"arms": {}, "checks": {k: dict(v) for k, v in sorted(checks[case].items())}}
        for arm, runs in sorted(arms.items()):
            passed, total = sum(r["passed"] for r in runs), sum(r["total"] for r in runs)
            out[case]["arms"][arm] = {
                "runs": len(runs), "passed": passed, "total": total,
                "pct": round(100 * passed / total) if total else None,
                "per_run": [r["passed"] for r in runs],
                "wrong_claims": sum(r["wrong"] for r in runs),
                "median_tokens": statistics.median(r["tokens"] for r in runs),
                "skill_used": sum(r["skill_used"] for r in runs),
            }
    (root / "summary.json").write_text(json.dumps(out, indent=2), encoding="utf-8")
    for case, data in out.items():
        print(f"\n{case}")
        for arm, a in data["arms"].items():
            print(f"  {arm:14} {a['passed']}/{a['total']} = {a['pct']}%  per run {a['per_run']}  "
                  f"wrong {a['wrong_claims']}  tokens {a['median_tokens']}  skill used {a['skill_used']}/{a['runs']}")
        for cid, by_arm in data["checks"].items():
            print(f"    {cid:45} with {by_arm.get('with_skill', 0)}  without {by_arm.get('without_skill', 0)}")


if __name__ == "__main__":
    main()
