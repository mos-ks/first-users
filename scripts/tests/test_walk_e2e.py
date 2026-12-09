"""End to end: serve.py serves the bundled demo app, walk.mjs uses it in headless Chromium.

Checks the things the skill depends on (a dead button is reported as "click changed
nothing", cut-off and covered controls are refused on a phone, the session survives between
calls) and that every problem planted in the demo app (evals/walk-the-demo-app/PLANTED.md)
really occurs, while the rest of the app works.

Skipped when Node or Playwright is absent. Point it at an existing Playwright with
PLAYWRIGHT_PATH (a project, node_modules, or the package folder). Nothing is installed.
"""
import json
import os
import shutil
import subprocess
import datetime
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
APP = os.path.join(os.path.dirname(SCRIPTS), "evals", "walk-the-demo-app", "files", "toolshed")
WALK = os.path.join(SCRIPTS, "walk.mjs")


def playwright_available():
    if not shutil.which("node") or not os.path.isdir(APP):
        return False
    code = (
        "const {pathToFileURL} = await import('node:url');"
        "const m = await import(pathToFileURL(process.env.FU_WALK).href);"
        "m.loadPlaywright(process.env.PLAYWRIGHT_PATH); console.log('yes');"
    )
    try:
        r = run(["node", "--input-type=module", "-e", code], capture_output=True, text=True,
                           timeout=60, env=dict(os.environ, FU_WALK=WALK))
    except (OSError, subprocess.TimeoutExpired):
        return False
    return "yes" in r.stdout


@unittest.skipUnless(playwright_available(), "node + an existing Playwright install not found (set PLAYWRIGHT_PATH)")
class WalkDemoApp(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.pid_file = os.path.join(cls.tmp.name, "server.json")
        cls.server = Popen(
            [sys.executable, os.path.join(SCRIPTS, "serve.py"), APP, "--pid-file", cls.pid_file, "--max-seconds", "900"],
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True,
        )
        cls.url = cls.server.stdout.readline().strip()
        cls.sessions = []

    @classmethod
    def tearDownClass(cls):
        for s in cls.sessions:
            run(["node", WALK, "--session", s, "--close"], capture_output=True, text=True, timeout=60)
        r = run([sys.executable, os.path.join(SCRIPTS, "serve.py"), "--stop", cls.pid_file],
                           capture_output=True, text=True)
        cls.server.wait(timeout=20)
        cls.server.stdout.close()
        cls.tmp.cleanup()
        assert r.returncode == 0, r.stdout + r.stderr

    def session(self, viewport):
        d = os.path.join(self.tmp.name, f"s{len(self.sessions)}")
        self.sessions.append(d)
        return d

    def walk(self, session, *actions, viewport=None):
        cmd = ["node", WALK, "--session", session, "--json"]
        if viewport:
            cmd += ["--viewport", viewport]
        r = run(cmd + list(actions), capture_output=True, text=True, encoding="utf-8", timeout=180)
        self.assertIn(r.returncode, (0, 1), r.stderr)
        return r.returncode, json.loads(r.stdout)

    def start(self, viewport, path=""):
        s = self.session(viewport)
        code, res = self.walk(s, "goto:" + self.url + path, viewport=viewport)
        self.assertEqual(code, 0)
        return s, res

    @staticmethod
    def names(res, where=None):
        return [c["name"] for c in res["view"]["controls"] if where is None or c["where"] == where]

    @staticmethod
    def control(res, name):
        return next(c for c in res["view"]["controls"] if c["name"] == name)

    def book(self, s, day="Tomorrow", slot="10:00"):
        return self.walk(s, "click:Borrow this", "click:" + day, "click:" + slot, "click:Continue",
                         "type:Your name=Robin", "type:Mobile number=07700 900123", "click:Continue")

    # ---- the walker itself -----------------------------------------------------------

    def test_session_keeps_page_and_storage_between_calls(self):
        s, _ = self.start("desktop", "#/tool/1")
        self.walk(s, "click:Borrow this", "click:Tomorrow", "click:12:00", "click:Continue")
        code, res = self.walk(s, "type:Your name=Robin")  # a new process; the wizard must still be on step 2
        self.assertEqual(code, 0)
        self.assertEqual(self.control(res, "Your name")["state"]["value"], "Robin")
        self.assertEqual(res["step"], 3)
        self.walk(s, "type:Mobile number=07700 900123", "click:Continue", "click:Confirm booking")
        with open(os.path.join(s, "state.json"), encoding="utf-8") as f:
            self.assertIn("#/booked/", json.load(f)["url"])
        r = run(["node", WALK, "--session", s, "--close"], capture_output=True, text=True, timeout=60)
        self.assertIn("browser closed", r.stdout)
        code, res = self.walk(s, "goto:/#/loans")  # browser restarted: localStorage must be back
        self.assertIn("Cordless drill", " ".join(res["view"]["text"]))
        self.assertTrue(any("started again" in n for n in res["notes"]))
        self.assertTrue(os.path.isfile(res["screenshot"]))

    def test_one_session_is_one_screen_size(self):
        s, _ = self.start("phone")
        r = run(["node", WALK, "--session", s, "--viewport", "desktop"], capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 2)
        self.assertIn("different person", r.stderr)

    def test_refuses_remote_and_file_urls(self):
        s, _ = self.start("desktop")
        code, res = self.walk(s, "goto:https://example.com/")
        self.assertEqual(code, 1)
        self.assertIn("not on this machine", res["actions"][0]["outcome"])
        code, res = self.walk(s, "goto:file:///tmp/x.html")
        self.assertIn("only http", res["actions"][0]["outcome"])

    def test_unknown_name_lists_what_is_there(self):
        s, _ = self.start("desktop")
        code, res = self.walk(s, "click:Checkout", "click:Help")
        self.assertEqual(code, 1)
        self.assertIn("nothing on this screen is called", res["actions"][0]["outcome"])
        self.assertIn("skipped", res["actions"][1]["outcome"])

    # ---- the rest of the demo app works ----------------------------------------------

    def test_search_booking_and_listing_work(self):
        s, _ = self.start("desktop")
        code, res = self.walk(s, "type:Search for a tool=ladder", "press:Enter")
        self.assertIn("1 tool", res["view"]["text"])
        code, res = self.walk(s, "click:Extension ladder")
        self.assertIn("#/tool/2", res["view"]["url"])
        code, res = self.walk(s, "click:Borrow this", "click:Continue")
        self.assertIn("Pick a day and a time to continue.", res["view"]["text"])
        code, res = self.walk(s, "click:Tomorrow", "click:17:00", "click:Continue", "type:Your name=Robin",
                              "type:Mobile number=123", "click:Continue")
        self.assertIn("That mobile number looks too short.", res["view"]["text"])
        self.assertEqual(self.control(res, "Your name")["state"]["value"], "Robin")  # this form keeps input
        code, res = self.walk(s, "type:Mobile number=07700 900123", "click:Continue", "click:Confirm booking")
        self.assertEqual(code, 0)
        self.assertIn("#/booked/", res["view"]["url"])
        self.assertTrue(any("You are booked" in t for t in res["view"]["text"]))
        code, res = self.walk(s, "goto:/#/tool/6", "click:Save for later")
        self.assertEqual(self.control(res, "Saved for later")["state"]["pressed"], True)  # works once you have booked
        code, res = self.walk(
            s, "goto:/#/lend", "type:Tool name=Stud finder", "select:Category=Power tools",
            "type:Description=Finds studs and pipes behind plasterboard.", "select:Deposit band=Band B",
            "type:Pickup address=5 Mill Court", "click:List my tool")
        self.assertTrue(any("Your tool is listed" in t for t in res["view"]["text"]))
        code, res = self.walk(s, "goto:/#/tool/10")
        self.assertTrue(self.control(res, "Borrow this")["state"]["disabled"])
        code, res = self.walk(s, "goto:/#/tools", "type:Search=zzz")
        self.assertIn("Clear search", self.names(res))
        self.assertEqual(res["feel"], [])

    # ---- the ten planted problems ------------------------------------------------------

    def test_p01_save_for_later_does_nothing_for_a_newcomer(self):
        for viewport in ("desktop", "phone"):
            s, _ = self.start(viewport, "#/tool/2")
            code, res = self.walk(s, "click:Save for later")
            self.assertEqual(res["actions"][0]["outcome"], "NOTHING CHANGED")
            self.assertEqual(res["feel"][0]["kind"], "click changed nothing")

    def test_p02_lend_form_is_wiped_by_a_validation_error(self):
        s, _ = self.start("desktop", "#/lend")
        code, res = self.walk(s, "type:Tool name=Stud finder", "type:Description=Finds studs and pipes in walls.",
                              "type:Pickup address=5 Mill Court", "click:List my tool")
        self.assertTrue(any("Choose a category." in t for t in res["view"]["text"]))
        for field in ("Tool name", "Description", "Pickup address"):
            self.assertEqual(self.control(res, field)["state"]["value"], "")

    def test_p03_same_day_booking_ends_in_an_error_with_no_way_on(self):
        s, _ = self.start("desktop", "#/tool/2")
        self.book(s, day="Today")
        code, res = self.walk(s, "click:Confirm booking")
        self.assertIn("Sorry, something went wrong with this booking. (E-SLOT)", res["view"]["text"])
        self.assertEqual([c for c in res["view"]["controls"] if c["role"] == "button"], [])

    def test_p04_p05_done_deletes_the_booking_and_the_empty_screen_offers_nothing(self):
        s, _ = self.start("desktop", "#/loans")
        code, res = self.walk(s)
        self.assertIn("All clear. Enjoy your day.", res["view"]["text"])
        nav = {"Shedshare", "Browse tools", "My loans", "Lend a tool", "Help"}
        self.assertEqual(set(self.names(res)), nav)  # P5: nothing on the screen itself to go on with
        self.walk(s, "goto:/#/tool/2")
        self.book(s)
        self.walk(s, "click:Confirm booking")
        code, res = self.walk(s, "click:See my loans")
        self.assertEqual([c["name"] for c in res["view"]["controls"] if c["role"] == "button"], ["Done"])
        code, res = self.walk(s, "click:Done")
        self.assertIn("All clear. Enjoy your day.", res["view"]["text"])  # P4: gone, no question, no undo
        self.assertNotIn("Extension ladder", " ".join(res["view"]["text"]))
        self.assertEqual(set(self.names(res)), nav)

    def test_p06_sending_a_question_gives_no_feedback(self):
        s, _ = self.start("desktop", "#/tool/2")
        code, before = self.walk(s)
        code, res = self.walk(s, "type:Your question=Is it heavy?", "click:Send")
        self.assertEqual(self.control(res, "Your question")["state"]["value"], "")
        self.assertEqual(res["view"]["text"], before["view"]["text"])  # not one new word on screen

    def test_p07_evening_slots_are_cut_off_on_a_phone_only(self):
        # The day row offers today and the next 6 days; the last one sits past the edge of a phone.
        last_day = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][(datetime.date.today() + datetime.timedelta(days=6)).weekday()]
        s, _ = self.start("phone", "#/tool/2")
        code, res = self.walk(s, "click:Borrow this", "click:Tomorrow")
        self.assertEqual(self.names(res, "cutoff"), ["17:00–19:00", "19:00–21:00"])
        self.assertIn(last_day, " ".join(self.names(res, "inside")))  # the day row does scroll, so it is not flagged
        self.assertTrue(res["view"]["clippedText"])
        code, res = self.walk(s, "click:19:00")
        self.assertEqual(code, 1)
        self.assertEqual(res["feel"][0]["kind"], "cut off")
        code, res = self.walk(s, "click:" + last_day)  # reachable by swiping, so the walker scrolls to it
        self.assertEqual(code, 0)
        d, _ = self.start("desktop", "#/tool/2")
        code, res = self.walk(d, "click:Borrow this", "click:19:00")
        self.assertEqual(code, 0)
        self.assertEqual(self.names(res, "cutoff"), [])

    def test_p08_confirm_is_under_the_tab_bar_on_a_phone_only(self):
        s, _ = self.start("phone", "#/tool/2")
        code, res = self.book(s)
        self.assertIn("Sections", self.control(res, "Confirm booking")["coveredBy"])
        self.assertIn("Sections", self.control(res, "Back")["coveredBy"])
        code, res = self.walk(s, "click:Confirm booking")
        self.assertEqual(code, 1)
        self.assertEqual(res["feel"][0]["kind"], "covered")
        self.assertIn("#/borrow/2", res["view"]["url"])
        d, _ = self.start("desktop", "#/tool/2")
        code, res = self.book(d)
        self.assertEqual(self.control(res, "Confirm booking")["coveredBy"], "")

    def test_p09_no_way_to_lend_a_tool_on_a_phone(self):
        s, _ = self.start("phone")
        for path in ("/", "/#/tools", "/#/loans", "/#/help", "/#/tool/1"):
            code, res = self.walk(s, "goto:" + path, "scroll:bottom")
            links = [c["name"] for c in res["view"]["controls"] if c["role"] == "link"]
            self.assertFalse([n for n in links if "lend" in n.lower()], path)
        d, res = self.start("desktop")
        self.assertIn("Lend a tool", self.names(res))

    def test_p10_deposit_band_is_never_explained(self):
        s, res = self.start("desktop", "#/lend")
        band = self.control(res, "Deposit band")
        self.assertEqual(band["state"]["options"], ["Choose a band", "Band A", "Band B", "Band C"])
        self.assertEqual([t for t in res["view"]["text"] if "band" in t.lower()], ["Deposit band"])
        code, res = self.walk(s, "goto:/#/help", "click:Does borrowing cost anything?")
        self.assertNotIn("band", " ".join(res["view"]["text"]).lower())


if __name__ == "__main__":
    unittest.main()
