import concurrent.futures
import json
import os
import subprocess
import functools
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request

# No console window per child process on Windows when the tests run from a parent without one.
NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
run = functools.partial(subprocess.run, creationflags=NO_WINDOW)
Popen = functools.partial(subprocess.Popen, creationflags=NO_WINDOW)

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPTS = os.path.dirname(HERE)
sys.path.insert(0, SCRIPTS)

import serve  # noqa: E402

SERVE = os.path.join(SCRIPTS, "serve.py")


class ServeInProcess(unittest.TestCase):
    spa = False

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        with open(os.path.join(self.tmp.name, "index.html"), "w", encoding="utf-8") as f:
            f.write("<h1>hi</h1>")
        with open(os.path.join(self.tmp.name, "app.mjs"), "w", encoding="utf-8") as f:
            f.write("export const x = 1;")
        self.server = serve.make_server(self.tmp.name, spa=self.spa)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.tmp.cleanup()

    def get(self, path):
        return urllib.request.urlopen(serve.url_of(self.server, path), timeout=10)

    def test_free_port_and_local_bind(self):
        host, port = self.server.server_address[:2]
        self.assertEqual(host, "127.0.0.1")
        self.assertGreater(port, 0)

    def test_serves_file_without_caching(self):
        r = self.get("index.html")
        self.assertEqual(r.read(), b"<h1>hi</h1>")
        self.assertEqual(r.headers["Cache-Control"], "no-store")

    def test_module_mime_type(self):
        self.assertEqual(self.get("app.mjs").headers["Content-Type"], "text/javascript")

    def test_missing_file_is_404(self):
        for path in ("nope.png", "settings/profile"):
            with self.assertRaises(urllib.error.HTTPError) as cm:
                self.get(path)
            self.assertEqual(cm.exception.code, 404)
            cm.exception.close()

    def test_parallel_burst(self):
        with concurrent.futures.ThreadPoolExecutor(32) as ex:
            codes = list(ex.map(lambda _: self.get("index.html").status, range(200)))
        self.assertEqual(codes, [200] * 200)

    def test_stop_path_is_closed_without_a_code(self):
        req = urllib.request.Request(serve.url_of(self.server, serve.STOP_PATH), data=b"", method="POST")
        with self.assertRaises(urllib.error.HTTPError) as cm:
            urllib.request.urlopen(req, timeout=10)
        self.assertIn(cm.exception.code, (403, 405))
        cm.exception.close()


class ServeSpa(ServeInProcess):
    spa = True

    def test_missing_file_is_404(self):
        with self.assertRaises(urllib.error.HTTPError) as cm:
            self.get("nope.png")  # a missing asset stays missing
        self.assertEqual(cm.exception.code, 404)
        cm.exception.close()

    def test_client_route_gets_index(self):
        self.assertEqual(self.get("settings/profile").read(), b"<h1>hi</h1>")


class ServeCli(unittest.TestCase):
    def test_help(self):
        r = run([sys.executable, SERVE, "--help"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0)
        self.assertIn("--stop", r.stdout)

    def test_bad_root_exits_2(self):
        r = run([sys.executable, SERVE, os.path.join(HERE, "no-such-dir")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 2)

    def test_stop_without_a_server_exits_1(self):
        with tempfile.TemporaryDirectory() as tmp:
            r = run([sys.executable, SERVE, "--stop", os.path.join(tmp, "none.json")], capture_output=True, text=True)
            self.assertEqual(r.returncode, 1)

    def test_prints_url_and_stops_by_itself(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Popen([sys.executable, SERVE, tmp, "--max-seconds", "2", "--path", "index.html"],
                                 stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
            url = p.stdout.readline().strip()
            self.assertRegex(url, r"^http://127\.0\.0\.1:\d+/index\.html$")
            code = p.wait(timeout=20)
            p.stdout.close()
            p.stderr.close()
            self.assertEqual(code, 0)

    def test_stop_ends_exactly_the_recorded_server(self):
        with tempfile.TemporaryDirectory() as tmp:
            pid_file = os.path.join(tmp, "run", "server.json")
            p = Popen([sys.executable, SERVE, tmp, "--pid-file", pid_file, "--max-seconds", "120"],
                                 stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
            url = p.stdout.readline().strip()
            with open(pid_file, encoding="utf-8") as f:
                info = json.load(f)
            self.assertEqual(info["pid"], p.pid)
            self.assertEqual(info["url"], url)
            # A wrong code must not stop it.
            wrong = os.path.join(tmp, "wrong.json")
            with open(wrong, "w", encoding="utf-8") as f:
                json.dump(dict(info, stop_code="0" * 32), f)
            r = run([sys.executable, SERVE, "--stop", wrong], capture_output=True, text=True)
            self.assertEqual(r.returncode, 1)
            self.assertIsNone(p.poll())
            r = run([sys.executable, SERVE, "--stop", pid_file], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertIn("port is free", r.stdout)
            self.assertEqual(p.wait(timeout=20), 0)
            p.stdout.close()
            p.stderr.close()


if __name__ == "__main__":
    unittest.main()
