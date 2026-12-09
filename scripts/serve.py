#!/usr/bin/env python3
"""Serve a built folder over a fresh local HTTP server on a free port, for a headless walk.

  python serve.py dist --pid-file run/server.json      # prints the URL as its first line
  python serve.py --stop run/server.json               # stops that server, and only that one

Why not `file://`: pages opened from disk cannot fetch() their own JSON or modules in
headless Chromium, so the app shows error states a real visitor would never see.
Why not a server that is already running on some port: it may be serving an old build.

The server binds 127.0.0.1 on a port the OS picks, sends `Cache-Control: no-store`,
falls back to index.html for unknown paths with --spa, and stops by itself after
--max-seconds. `--stop` asks the server to shut down over HTTP with a one-time code from
the pid file, so nothing is ever killed by name, and a reused PID cannot be hit.

Exit 0 on a clean stop, 1 when --stop found nothing to stop, 2 on bad usage.
"""
import argparse
import functools
import http.server
import json
import os
import secrets
import signal
import sys
import threading
import time
import urllib.error
import urllib.request

EXTRA_TYPES = {
    ".mjs": "text/javascript",
    ".js": "text/javascript",
    ".wasm": "application/wasm",
    ".webmanifest": "application/manifest+json",
    ".svg": "image/svg+xml",
    ".json": "application/json",
}

STOP_PATH = "/__first_users_stop__"


class Handler(http.server.SimpleHTTPRequestHandler):
    verbose = False
    spa = False
    stop_code = ""
    stop_event = None

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        if self.path == STOP_PATH and self.stop_event is not None:
            sent = self.headers.get("X-Stop-Code", "")
            if self.stop_code and secrets.compare_digest(sent, self.stop_code):
                self.send_response(200)
                self.send_header("Content-Length", "0")
                self.end_headers()
                self.stop_event.set()
                return
            self.send_error(403)
            return
        self.send_error(405)

    def send_head(self):
        if self.spa:
            path = self.translate_path(self.path)
            last = os.path.basename(path.rstrip("/\\"))
            if not os.path.exists(path) and "." not in last:
                self.path = "/index.html"
        return super().send_head()

    def log_message(self, fmt, *args):  # quiet unless --verbose
        if self.verbose:
            sys.stderr.write("serve: " + (fmt % args) + "\n")


Handler.extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, **EXTRA_TYPES}


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 128
    allow_reuse_address = False  # never share a port with a stale server


def make_server(root, host="127.0.0.1", port=0, verbose=False, spa=False, stop_code="", stop_event=None):
    """Build (but do not start) a server for `root`. port=0 lets the OS pick a free port."""
    root = os.path.abspath(root)
    if not os.path.isdir(root):
        raise FileNotFoundError(f"not a directory: {root}")
    attrs = {"verbose": verbose, "spa": spa, "stop_code": stop_code, "stop_event": stop_event}
    handler = functools.partial(type("H", (Handler,), attrs), directory=root)
    return Server((host, port), handler)


def url_of(server, path=""):
    host, port = server.server_address[:2]
    return f"http://{host}:{port}/{path.lstrip('/')}"


def stop(pid_file, timeout=10.0):
    """Ask the server recorded in pid_file to stop. Returns 0 stopped, 1 nothing to stop."""
    try:
        with open(pid_file, encoding="utf-8") as f:
            info = json.load(f)
        port, code = int(info["port"]), str(info["stop_code"])
    except (OSError, ValueError, KeyError) as e:
        print(f"serve: cannot read {pid_file}: {e}", file=sys.stderr)
        return 1
    req = urllib.request.Request(
        f"http://127.0.0.1:{port}{STOP_PATH}", data=b"", method="POST", headers={"X-Stop-Code": code}
    )
    try:
        urllib.request.urlopen(req, timeout=timeout).close()
    except urllib.error.HTTPError as e:
        e.close()
        print(f"serve: port {port} is not the server from {pid_file} (HTTP {e.code}); left alone")
        return 1
    except (urllib.error.URLError, OSError):
        print(f"serve: nothing listening on port {port} (already stopped)")
        return 1
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{port}/", timeout=1).close()
        except urllib.error.HTTPError as e:
            e.close()
        except (urllib.error.URLError, OSError):
            print(f"serve: stopped pid {info.get('pid')} port {port} (port is free)")
            return 0
        time.sleep(0.2)
    print(f"serve: asked pid {info.get('pid')} to stop but port {port} still answers", file=sys.stderr)
    return 1


def main(argv=None):
    p = argparse.ArgumentParser(
        description="Serve a folder over HTTP on a free local port (prints the URL first), or stop one.",
        epilog="Example: python serve.py dist --pid-file run/server.json   then   python serve.py --stop run/server.json",
    )
    p.add_argument("root", nargs="?", default=".", help="folder to serve (default: current)")
    p.add_argument("--host", default="127.0.0.1", help="bind address (default 127.0.0.1, this machine only)")
    p.add_argument("--port", type=int, default=0, help="port (default 0 = any free port)")
    p.add_argument("--path", default="", help="page path to append to the printed URL, e.g. index.html")
    p.add_argument("--spa", action="store_true", help="serve index.html for unknown paths without a file extension")
    p.add_argument("--pid-file", help="write pid, port, url and a stop code here (JSON) so --stop can end this server")
    p.add_argument("--max-seconds", type=float, default=3600,
                   help="stop by itself after this many seconds (default 3600; 0 = until stopped)")
    p.add_argument("--stop", metavar="PID_FILE", help="stop the server recorded in this pid file, then exit")
    p.add_argument("--verbose", action="store_true", help="log each request to stderr")
    a = p.parse_args(argv)

    if a.stop:
        return stop(a.stop)

    stop_event = threading.Event()
    stop_code = secrets.token_hex(16)
    try:
        server = make_server(a.root, a.host, a.port, a.verbose, a.spa, stop_code, stop_event)
    except (OSError, FileNotFoundError) as e:
        print(f"serve: {e}", file=sys.stderr)
        return 2

    url = url_of(server, a.path)
    if a.pid_file:
        os.makedirs(os.path.dirname(os.path.abspath(a.pid_file)), exist_ok=True)
        with open(a.pid_file, "w", encoding="utf-8") as f:
            json.dump({"pid": os.getpid(), "port": server.server_address[1], "url": url,
                       "root": os.path.abspath(a.root), "stop_code": stop_code}, f)

    def _stop(*_):
        stop_event.set()

    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            signal.signal(sig, _stop)
        except (ValueError, OSError):
            pass

    t = threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.2}, daemon=True)
    t.start()
    print(url, flush=True)
    limit = f"stops after {a.max_seconds:g}s" if a.max_seconds > 0 else "runs until stopped"
    print(f"serve: {os.path.abspath(a.root)} pid={os.getpid()} ({limit})", file=sys.stderr, flush=True)
    deadline = time.monotonic() + a.max_seconds if a.max_seconds > 0 else None
    try:
        # Short waits keep Ctrl+C responsive on Windows, where a long blocking wait is not.
        while not stop_event.wait(0.25):
            if deadline is not None and time.monotonic() >= deadline:
                break
    except KeyboardInterrupt:
        pass
    server.shutdown()
    server.server_close()
    print("serve: stopped", file=sys.stderr, flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
