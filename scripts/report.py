#!/usr/bin/env python3
"""Turn the stuck points from a first-users walk into one ranked report.

  python report.py findings.json --out run/report        # writes report.html and report.md

Input (JSON, see --schema for a filled example):
  personas   [{id, name, viewport, about}]
  goals      [{persona, goal, verdict: done | friction | gave-up, steps, note}]
  findings   [{persona, goal, screen, kind, what, step, severity, screenshot, blocked}]
  not_tested ["..."]

What it does, so the numbers are not left to judgement:
  - merges duplicates: the same screen, the same kind and similar wording, across personas;
  - ranks by goals blocked, then people affected, then goals affected, then severity;
  - sorts into three fix batches, worst first;
  - flags a severity that the evidence does not support (a "blocker" nobody was blocked by);
  - masks emails and long key-like strings, so nothing private from the app lands in a report;
  - embeds the screenshots, so report.html is one file.

Exit 0 when no goal was given up, 1 when at least one was (useful in CI), 2 on bad input.
"""
import argparse
import base64
import difflib
import html
import json
import os
import re
import sys

KINDS = {
    "dead-end": "Dead end",
    "does-nothing": "Control does nothing",
    "misleading-label": "Vague or misleading label",
    "lost-input": "Loses what was typed",
    "error-no-way-forward": "Error with no way forward",
    "empty-no-next-step": "Empty screen, no next step",
    "cut-off": "Cut off or unreachable",
    "no-feedback": "No feedback after an action",
    "missing-knowledge": "Needs knowledge the screen never gave",
    "other": "Other",
}
SEVERITIES = ["blocker", "major", "minor", "cosmetic"]
VERDICTS = {"done": "done", "friction": "done with friction", "gave-up": "gave up"}
BATCHES = [
    ("1", "Fix first: people could not finish, or lost something"),
    ("2", "Fix next: finished, but it cost steps or trust"),
    ("3", "Polish: noticed, did not slow anyone much"),
]

EXAMPLE = {
    "app": "Demo shop",
    "url": "http://127.0.0.1:8000/",
    "personas": [
        {"id": "p1", "name": "Rushed parent", "viewport": "phone", "about": "one hand free, 11 pm"},
        {"id": "p2", "name": "Never seen it", "viewport": "desktop", "about": "clicked a link a friend sent"},
    ],
    "goals": [
        {"persona": "p1", "goal": "order the same thing as last week", "verdict": "gave-up", "steps": 9, "note": ""},
        {"persona": "p2", "goal": "find out what delivery costs", "verdict": "friction", "steps": 6, "note": ""},
    ],
    "findings": [
        {"persona": "p1", "goal": "order the same thing as last week", "screen": "/checkout",
         "kind": "cut-off", "what": "The Pay button sits under the cookie bar and cannot be tapped.",
         "step": "basket > Checkout > filled address", "severity": "blocker",
         "screenshot": "p1/shots/009.png", "blocked": True},
    ],
    "not_tested": ["payment itself (no test card was given)"],
}

_EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
_BEARER = re.compile(r"(?i)\b(bearer|token|key|password|secret)(\s*[:=]\s*|\s+)([^\s\"']{8,})")
_LONG = re.compile(r"\b(?=[A-Za-z0-9_\-]*\d)(?=[A-Za-z0-9_\-]*[A-Za-z])[A-Za-z0-9_\-]{28,}\b")


def redact(text):
    """Mask emails and key-like strings. A report is shared; the app's data is not ours to share."""
    text = _EMAIL.sub("[email]", str(text))
    text = _BEARER.sub(lambda m: m.group(1) + m.group(2) + "[hidden]", text)
    return _LONG.sub("[hidden]", text)


def norm_screen(screen):
    s = str(screen or "").strip().lower()
    s = re.sub(r"^https?://[^/]+", "", s)
    s = s.split("?")[0].rstrip("/")
    s = re.sub(r"/\d+(?=/|$)", "/:id", s)
    return s or "/"


_STOP = set("the and for with that this was were are but not you your from has have had its into out can could "
            "then than there here when what which who all any nothing did does only too very just also "
            "page screen".split())


def _words(text):
    return set(re.findall(r"[a-z0-9]{3,}", str(text).lower())) - _STOP


def similar(a, b):
    """Same stuck point told twice? Two people rarely use the same sentence, so compare the
    words that carry meaning: most of the shorter telling must appear in the longer one."""
    wa, wb = _words(a), _words(b)
    shared = len(wa & wb)
    if shared >= 3 and shared / min(len(wa), len(wb)) >= 0.5:
        return True
    return difflib.SequenceMatcher(None, str(a).lower(), str(b).lower()).ratio() >= 0.7


class BadInput(Exception):
    pass


def load(data):
    if not isinstance(data, dict):
        raise BadInput("top level must be an object with personas, goals and findings")
    personas = {}
    for p in data.get("personas") or []:
        if not p.get("id"):
            raise BadInput("every persona needs an id")
        personas[str(p["id"])] = p
    goals = []
    for g in data.get("goals") or []:
        if str(g.get("persona")) not in personas:
            raise BadInput(f"goal {g.get('goal')!r} names an unknown persona {g.get('persona')!r}")
        if g.get("verdict") not in VERDICTS:
            raise BadInput(f"goal {g.get('goal')!r}: verdict must be one of {', '.join(VERDICTS)}")
        goals.append(g)
    findings = []
    for i, f in enumerate(data.get("findings") or []):
        if str(f.get("persona")) not in personas:
            raise BadInput(f"finding {i + 1} names an unknown persona {f.get('persona')!r}")
        if f.get("kind") not in KINDS:
            raise BadInput(f"finding {i + 1}: kind must be one of {', '.join(KINDS)}")
        if f.get("severity") not in SEVERITIES:
            raise BadInput(f"finding {i + 1}: severity must be one of {', '.join(SEVERITIES)}")
        if not str(f.get("what") or "").strip():
            raise BadInput(f"finding {i + 1} does not say what happened")
        findings.append(f)
    if not goals:
        raise BadInput("no goals: a walk without a verdict per goal is not a usability test")
    return personas, goals, findings, [str(x) for x in data.get("not_tested") or []]


def merge(findings, personas, goals):
    """Group duplicates and compute the ranking facts for each group."""
    verdict = {(str(g["persona"]), str(g["goal"])): g["verdict"] for g in goals}
    groups = []
    for f in findings:
        key = (norm_screen(f.get("screen")), f["kind"])
        for g in groups:
            if g["key"] == key and any(similar(f["what"], x["what"]) for x in g["records"]):
                g["records"].append(f)
                break
        else:
            groups.append({"key": key, "records": [f]})
    out = []
    for g in groups:
        recs = g["records"]
        who = sorted({str(r["persona"]) for r in recs})
        pairs = sorted({(str(r["persona"]), str(r.get("goal") or "")) for r in recs})
        blocked = sorted({(str(r["persona"]), str(r.get("goal") or "")) for r in recs if r.get("blocked")})
        sev = min((r["severity"] for r in recs), key=SEVERITIES.index)
        views = sorted({str(personas[p].get("viewport") or "?") for p in who})
        notes = []
        touched = [verdict.get(p) for p in pairs]
        if sev == "blocker" and not blocked and "gave-up" not in touched:
            notes.append("marked blocker, but nobody gave up a goal here: check the severity")
        if blocked and sev in ("minor", "cosmetic"):
            notes.append(f"marked {sev}, but it stopped a goal: check the severity")
        batch = "1" if blocked or sev == "blocker" else "2" if sev == "major" else "3"
        shots = []
        for r in recs:
            if r.get("screenshot") and r["screenshot"] not in shots:
                shots.append(r["screenshot"])
        best = max(recs, key=lambda r: len(str(r["what"])))
        out.append({
            "screen": str(recs[0].get("screen") or g["key"][0]), "kind": g["key"][1],
            "what": redact(best["what"]), "step": redact(best.get("step") or ""),
            "personas": who, "goals": pairs, "blocked": blocked, "severity": sev, "viewports": views,
            "reports": len(recs), "screenshots": shots[:3], "notes": notes, "batch": batch,
        })
    out.sort(key=lambda m: (m["batch"], -len(m["blocked"]), -len(m["personas"]), -len(m["goals"]),
                            SEVERITIES.index(m["severity"]), m["screen"]))
    for n, m in enumerate(out, 1):
        m["rank"] = n
    return out


def _n(count, word):
    return f"{count} {word}" + ("" if count == 1 else "s")


def _img(path, base, link):
    full = path if os.path.isabs(path) else os.path.join(base, path)
    if not os.path.isfile(full):
        return f'<p class="missing">screenshot not found: {html.escape(path)}</p>'
    if link:
        src = html.escape(os.path.relpath(full, link).replace(os.sep, "/"))
    else:
        ext = os.path.splitext(full)[1].lower().lstrip(".") or "png"
        mime = {"jpg": "jpeg"}.get(ext, ext)
        with open(full, "rb") as f:
            src = f"data:image/{mime};base64," + base64.b64encode(f.read()).decode("ascii")
    return f'<a href="{src}"><img loading="lazy" src="{src}" alt="screenshot: {html.escape(path)}"></a>'


CSS = """
:root{--bg:#f7f6f2;--card:#fff;--ink:#1f2933;--quiet:#5b6770;--line:#dcd9d0;--bad:#a4372b;--mid:#8a5a00;--ok:#2f6b4f}
@media (prefers-color-scheme: dark){:root{--bg:#15181b;--card:#1e2327;--ink:#e8eaec;--quiet:#9aa5ad;--line:#343b41;--bad:#ef8a7d;--mid:#e0b25a;--ok:#7fc8a2}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{padding:24px 32px 64px}h1{font-size:1.6rem;margin:0 0 4px}h2{font-size:1.2rem;margin:32px 0 10px}
.quiet{color:var(--quiet)}table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line)}
th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}th{font-size:.85rem;color:var(--quiet)}
.wrap{overflow-x:auto}.gave-up{color:var(--bad);font-weight:700}.friction{color:var(--mid);font-weight:700}.done{color:var(--ok);font-weight:700}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px 16px;margin:0 0 14px}
.card h3{margin:0 0 6px;font-size:1.05rem}.meta{color:var(--quiet);font-size:.9rem;margin:0 0 8px}
.shots{display:flex;gap:10px;flex-wrap:wrap;margin-top:10px}.shots img{max-height:340px;max-width:100%;border:1px solid var(--line);border-radius:6px}
.flag{color:var(--mid);font-size:.9rem}.missing{color:var(--quiet);font-size:.85rem}.sev-blocker{border-left:5px solid var(--bad)}
.sev-major{border-left:5px solid var(--mid)}.sev-minor,.sev-cosmetic{border-left:5px solid var(--line)}
"""


def build(data, base=".", link=None):
    personas, goals, findings, not_tested = load(data)
    merged = merge(findings, personas, goals)
    pname = lambda pid: str(personas[pid].get("name") or pid)  # noqa: E731
    counts = {v: sum(1 for g in goals if g["verdict"] == v) for v in VERDICTS}
    app = redact(data.get("app") or "the app")
    head = (f"{len(personas)} simulated first-time users, {len(goals)} goals: {counts['done']} done, "
            f"{counts['friction']} done with friction, {counts['gave-up']} given up. "
            f"{len(merged)} distinct stuck points from {len(findings)} reports.")

    md = [f"# First-users report: {app}", "", head, "",
          "Simulated users are not real users. Treat this as where to look first, not as proof.", "",
          "## Goals", "", "| User | Screen | Goal | Verdict | Steps |", "|---|---|---|---|---|"]
    for g in goals:
        p = str(g["persona"])
        md.append(f"| {pname(p)} | {personas[p].get('viewport') or ''} | {redact(g['goal'])} | "
                  f"{VERDICTS[g['verdict']]} | {g.get('steps', '')} |")
    for num, title in BATCHES:
        items = [m for m in merged if m["batch"] == num]
        md += ["", f"## Batch {num}. {title}", ""]
        if not items:
            md.append("Nothing in this batch.")
        for m in items:
            md.append(f"{m['rank']}. **{KINDS[m['kind']]}** on `{m['screen']}` ({m['severity']}; "
                      f"{len(m['personas'])} of {len(personas)} users, {_n(len(m['goals']), 'goal')}, "
                      f"{len(m['blocked'])} blocked; seen on {', '.join(m['viewports'])}"
                      f"{'; merged from ' + str(m['reports']) + ' reports' if m['reports'] > 1 else ''})")
            md.append(f"   {m['what']}")
            if m["step"]:
                md.append(f"   How they got there: {m['step']}")
            md.append(f"   Who: {', '.join(pname(p) for p in m['personas'])}")
            for s in m["screenshots"]:
                md.append(f"   Screenshot: {s}")
            for n in m["notes"]:
                md.append(f"   Check: {n}")
    md += ["", "## Not tested", ""]
    md += [f"- {redact(x)}" for x in not_tested] or ["- Nothing was listed. Say what the walk could not cover before sharing this."]
    md_text = "\n".join(md) + "\n"

    e = html.escape
    h = [f"<!doctype html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>",
         f"<title>First-users report</title><style>{CSS}</style></head><body><main>",
         f"<h1>First-users report: {e(app)}</h1><p>{e(head)}</p>",
         "<p class='quiet'>Simulated users are not real users. Treat this as where to look first, not as proof.</p>",
         "<h2>Goals</h2><div class='wrap'><table><tr><th>User</th><th>Screen</th><th>Goal</th><th>Verdict</th><th>Steps</th></tr>"]
    for g in goals:
        p = str(g["persona"])
        note = f"<br><span class='quiet'>{e(redact(g['note']))}</span>" if g.get("note") else ""
        h.append(f"<tr><td>{e(pname(p))}<br><span class='quiet'>{e(redact(personas[p].get('about') or ''))}</span></td>"
                 f"<td>{e(str(personas[p].get('viewport') or ''))}</td><td>{e(redact(g['goal']))}{note}</td>"
                 f"<td class='{g['verdict']}'>{VERDICTS[g['verdict']]}</td><td>{e(str(g.get('steps', '')))}</td></tr>")
    h.append("</table></div>")
    for num, title in BATCHES:
        items = [m for m in merged if m["batch"] == num]
        h.append(f"<h2>Batch {num}. {e(title)}</h2>")
        if not items:
            h.append("<p class='quiet'>Nothing in this batch.</p>")
        for m in items:
            h.append(f"<div class='card sev-{m['severity']}'><h3>{m['rank']}. {e(KINDS[m['kind']])} on <code>{e(m['screen'])}</code></h3>")
            h.append(f"<p class='meta'>{m['severity']} · {len(m['personas'])} of {len(personas)} users · {_n(len(m['goals']), 'goal')} · "
                     f"{len(m['blocked'])} blocked · seen on {e(', '.join(m['viewports']))}"
                     f"{' · merged from ' + str(m['reports']) + ' reports' if m['reports'] > 1 else ''}</p>")
            h.append(f"<p>{e(m['what'])}</p>")
            if m["step"]:
                h.append(f"<p class='quiet'>How they got there: {e(m['step'])}</p>")
            h.append(f"<p class='quiet'>Who: {e(', '.join(pname(p) for p in m['personas']))}</p>")
            for n in m["notes"]:
                h.append(f"<p class='flag'>Check: {e(n)}</p>")
            if m["screenshots"]:
                h.append("<div class='shots'>" + "".join(_img(s, base, link) for s in m["screenshots"]) + "</div>")
            h.append("</div>")
    h.append("<h2>Not tested</h2><ul>")
    h += [f"<li>{e(redact(x))}</li>" for x in not_tested] or ["<li>Nothing was listed. Say what the walk could not cover before sharing this.</li>"]
    h.append("</ul></main></body></html>")
    return md_text, "\n".join(h), merged, counts


def main(argv=None):
    p = argparse.ArgumentParser(
        description="Merge, rank and batch the stuck points from a first-users walk; write report.html and report.md.",
        epilog="Exit 0 = every goal reached, 1 = at least one goal was given up, 2 = bad input.",
    )
    p.add_argument("findings", nargs="?", help="findings JSON written during the walk")
    p.add_argument("--out", default=".", help="folder for report.html and report.md (default: current)")
    p.add_argument("--base", help="folder that relative screenshot paths start from (default: the findings file's folder)")
    p.add_argument("--link-images", action="store_true", help="link to the screenshots instead of embedding them in the HTML")
    p.add_argument("--schema", action="store_true", help="print a filled example of the input and exit")
    a = p.parse_args(argv)
    if a.schema:
        print(json.dumps(EXAMPLE, indent=2))
        print("\nkinds: " + ", ".join(KINDS) + "\nseverities: " + ", ".join(SEVERITIES) +
              "\nverdicts: " + ", ".join(VERDICTS), file=sys.stderr)
        return 0
    if not a.findings:
        p.error("give the findings JSON, or --schema to see its shape")
    try:
        with open(a.findings, encoding="utf-8") as f:
            data = json.load(f)
        out = os.path.abspath(a.out)
        base = os.path.abspath(a.base or os.path.dirname(os.path.abspath(a.findings)))
        md, page, merged, counts = build(data, base, out if a.link_images else None)
    except (OSError, ValueError, BadInput) as e:
        print(f"report: {e}", file=sys.stderr)
        return 2
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "report.md"), "w", encoding="utf-8", newline="\n") as f:
        f.write(md)
    with open(os.path.join(out, "report.html"), "w", encoding="utf-8", newline="\n") as f:
        f.write(page)
    print(f"report: {len(merged)} stuck points; goals: {counts['done']} done, {counts['friction']} with friction, "
          f"{counts['gave-up']} given up")
    print(os.path.join(out, "report.html"))
    print(os.path.join(out, "report.md"))
    return 1 if counts["gave-up"] else 0


if __name__ == "__main__":
    sys.exit(main())
