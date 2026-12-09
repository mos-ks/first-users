import base64
import copy
import json
import os
import subprocess
import functools
import sys
import tempfile
import unittest

# No console window per child process on Windows when the tests run from a parent without one.
NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
run = functools.partial(subprocess.run, creationflags=NO_WINDOW)
Popen = functools.partial(subprocess.Popen, creationflags=NO_WINDOW)

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPTS = os.path.dirname(HERE)
sys.path.insert(0, SCRIPTS)

import report  # noqa: E402

REPORT = os.path.join(SCRIPTS, "report.py")
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==")

DATA = {
    "app": "Demo",
    "personas": [
        {"id": "a", "name": "Rushed parent", "viewport": "phone"},
        {"id": "b", "name": "Never seen it", "viewport": "desktop"},
        {"id": "c", "name": "Returning lender", "viewport": "phone"},
    ],
    "goals": [
        {"persona": "a", "goal": "book a slot", "verdict": "gave-up", "steps": 9},
        {"persona": "c", "goal": "book a slot for a friend", "verdict": "gave-up", "steps": 8},
        {"persona": "b", "goal": "book a slot", "verdict": "done", "steps": 6},
        {"persona": "b", "goal": "cancel it again", "verdict": "friction", "steps": 5},
    ],
    "findings": [
        {"persona": "b", "goal": "book a slot", "screen": "/", "kind": "other", "severity": "blocker",
         "what": "The logo looks slightly blurry."},
        {"persona": "b", "goal": "cancel it again", "screen": "/loans", "kind": "misleading-label", "severity": "major",
         "what": "The only button on a booking says Done but it deletes the booking."},
        {"persona": "a", "goal": "book a slot", "screen": "/borrow/2", "kind": "cut-off", "severity": "blocker",
         "what": "Confirm booking button is hidden under the bottom tab bar", "blocked": True, "screenshot": "a/009.png"},
        {"persona": "c", "goal": "book a slot for a friend", "screen": "/borrow/7/", "kind": "cut-off", "severity": "major",
         "what": "The confirm button sits under the tab bar at the bottom, cannot tap it", "blocked": True,
         "screenshot": "c/008.png"},
        {"persona": "a", "goal": "book a slot", "screen": "/borrow/2", "kind": "cut-off", "severity": "minor",
         "what": "Evening pickup times are missing from the row of times"},
    ],
    "not_tested": ["the owner's side of a booking"],
}


class Merge(unittest.TestCase):
    def setUp(self):
        self.personas, self.goals, self.findings, _ = report.load(copy.deepcopy(DATA))
        self.merged = report.merge(self.findings, self.personas, self.goals)

    def test_same_screen_kind_and_wording_merge_across_personas(self):
        self.assertEqual(len(self.merged), 4)
        top = self.merged[0]
        self.assertEqual(top["reports"], 2)
        self.assertEqual(top["personas"], ["a", "c"])
        self.assertEqual(len(top["blocked"]), 2)
        self.assertEqual(top["severity"], "blocker")  # the worse of the two
        self.assertEqual(top["screenshots"], ["a/009.png", "c/008.png"])

    def test_same_screen_and_kind_but_different_problem_stay_apart(self):
        cut = [m for m in self.merged if m["kind"] == "cut-off"]
        self.assertEqual(len(cut), 2)

    def test_rank_is_blocked_goals_first_not_the_label(self):
        self.assertEqual([m["kind"] for m in self.merged], ["cut-off", "other", "misleading-label", "cut-off"])
        self.assertEqual([m["batch"] for m in self.merged], ["1", "1", "2", "3"])
        self.assertEqual([m["rank"] for m in self.merged], [1, 2, 3, 4])

    def test_unsupported_blocker_is_flagged(self):
        logo = next(m for m in self.merged if m["kind"] == "other")
        self.assertTrue(any("nobody gave up" in n for n in logo["notes"]))
        self.assertEqual(self.merged[0]["notes"], [])

    def test_screen_ids_are_normalised(self):
        self.assertEqual(report.norm_screen("http://127.0.0.1:8000/borrow/7/?x=1"), "/borrow/:id")
        self.assertEqual(report.norm_screen("#/tool/12"), "#/tool/:id")
        self.assertEqual(report.norm_screen(""), "/")


class Redact(unittest.TestCase):
    def test_masks_emails_and_key_like_strings(self):
        fake_key = "tok" + "9aB" * 12
        mail = "someone" + "@" + "example.invalid"
        text = report.redact(f"Profile shows {mail} and the header carries Bearer {fake_key} too")
        self.assertNotIn(mail, text)
        self.assertNotIn(fake_key, text)
        self.assertIn("[email]", text)
        self.assertIn("[hidden]", text)

    def test_leaves_ordinary_words_alone(self):
        s = "The Confirm booking button is hidden under the tab bar on /borrow/2"
        self.assertEqual(report.redact(s), s)


class Cli(unittest.TestCase):
    def run_cli(self, data, *extra):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        src = os.path.join(self.tmp.name, "findings.json")
        with open(src, "w", encoding="utf-8") as f:
            json.dump(data, f)
        os.makedirs(os.path.join(self.tmp.name, "a"))
        with open(os.path.join(self.tmp.name, "a", "009.png"), "wb") as f:
            f.write(PNG)
        out = os.path.join(self.tmp.name, "out")
        r = run([sys.executable, REPORT, src, "--out", out, *extra], capture_output=True, text=True)
        return r, out

    def test_exit_1_when_a_goal_was_given_up_and_files_are_written(self):
        r, out = self.run_cli(DATA)
        self.assertEqual(r.returncode, 1, r.stderr)
        with open(os.path.join(out, "report.html"), encoding="utf-8") as f:
            page = f.read()
        self.assertIn("data:image/png;base64,", page)  # self-contained
        self.assertNotIn('src="a/009.png"', page)
        self.assertIn("screenshot not found: c/008.png", page)
        with open(os.path.join(out, "report.md"), encoding="utf-8") as f:
            md = f.read()
        self.assertIn("2 given up", md)
        self.assertIn("merged from 2 reports", md)
        self.assertLess(md.index("tab bar"), md.index("blurry"))
        self.assertIn("## Not tested", md)
        self.assertIn("the owner's side of a booking", md)

    def test_exit_0_when_every_goal_was_reached(self):
        data = copy.deepcopy(DATA)
        for g in data["goals"]:
            g["verdict"] = "friction"
        r, _ = self.run_cli(data)
        self.assertEqual(r.returncode, 0, r.stderr)

    def test_link_images_keeps_the_html_small(self):
        r, out = self.run_cli(DATA, "--link-images")
        with open(os.path.join(out, "report.html"), encoding="utf-8") as f:
            page = f.read()
        self.assertNotIn("base64", page)
        self.assertIn('src="../a/009.png"', page)

    def test_bad_input_exits_2(self):
        for breakit in (
            lambda d: d["findings"][0].update(kind="ugly"),
            lambda d: d["findings"][0].update(persona="zz"),
            lambda d: d["goals"][0].update(verdict="meh"),
            lambda d: d.update(goals=[]),
        ):
            data = copy.deepcopy(DATA)
            breakit(data)
            r, _ = self.run_cli(data)
            self.assertEqual(r.returncode, 2)
            self.assertIn("report:", r.stderr)

    def test_schema_example_is_valid_input(self):
        r = run([sys.executable, REPORT, "--schema"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0)
        report.load(json.loads(r.stdout))

    def test_help(self):
        r = run([sys.executable, REPORT, "--help"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0)
        self.assertIn("--link-images", r.stdout)


if __name__ == "__main__":
    unittest.main()
