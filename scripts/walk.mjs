#!/usr/bin/env node
// first-users walk: use a web app the way a person does, one step (or a few) per call, in a
// headless browser that stays open between calls. Each call prints what is on screen now and
// what the person would have run into. It never reads the app's source and has no headed mode.
// Exit 0 = actions done, 1 = an action could not be done (the reason is printed), 2 = harness error.

import { createRequire } from "node:module";
import { parseArgs } from "node:util";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseAction, parseViewport, matchControl, isLocalUrl, redactUrl, formatView } from "./walk-lib.mjs";
import { probe, initScript } from "./walk-page.mjs";

const HELP = `Usage: node walk.mjs --session <dir> [options] [action ...]

Runs the actions in a headless browser kept open for this session, then prints the screen as
a person meets it (text, reachable controls, what is cut off, covered or below the fold),
what they would have felt (a click that changed nothing, errors, failed requests), and the
path of a screenshot. Run it again with the next action: the page, typed input and storage
are still there.

Actions (each one argument; quote it):
  goto:<url or /path>        open a page (http/https only; serve folders with serve.py)
  click:<name>               click the control a person would call <name> (its visible words)
  click:<role>=<name>        ... of that kind: button, link, checkbox, radio, tab, select, textbox
  click:<name> #2            the second of several with the same words
  type:<field>=<text>        click the field with that label and type, replacing what is there
  select:<field>=<option>    choose an option of a drop-down by its visible label
  press:<Key>                Enter, Tab, Escape, ArrowDown ...
  scroll:<down|up|top|bottom|pixels>
  back                       the browser's back button
  wait:<ms>                  at most 10000
With no action it just prints the current screen.

Options:
  --session <dir>            required; holds the running browser's address, storage state, the
                             current URL, screenshots (shots/) and a step log (log.jsonl).
                             One session is one person at one screen size
  --viewport <name|WxH>      phone (390x844, touch) or desktop (1440x900) or e.g. 768x1024;
                             fixed when the session starts (default desktop)
  --actions <file.json>      a JSON array of actions (strings as above, or objects such as
                             {"type":{"into":"Your name","text":"a = b"}}) run before any given inline
  --allow-remote             let the session open pages that are not on this machine. Only for
                             an app the user owns or may test
  --allow-submit             on a page that is not on this machine, allow clicks on submit buttons and
                             Enter in a form (they may create accounts, send, pay or delete)
  --dismiss-dialogs          answer confirm()/prompt() with Cancel instead of OK
  --text-limit <chars>       how much on-screen text to print (default 1500)
  --settle <ms>              longest wait for the page to go quiet after an action (default 3000)
  --idle <seconds>           the browser closes itself after this long unused (default 900)
  --playwright <dir>         an existing Playwright: a project, its node_modules, or the package
                             (also PLAYWRIGHT_PATH; else resolved from the current project)
  --channel <name>           use an installed browser, chrome or msedge, still headless
  --json                     print the raw result as JSON instead of the text view
  --status                   say whether this session's browser is running
  --close                    close this session's browser (storage and URL are kept for a later resume)
  -h, --help                 this text

This script never installs anything. If you have no Playwright:
  npm i -D playwright && npx playwright install chromium     (run by you, not by this script)
`;

const HERE = fileURLToPath(import.meta.url);

function die(msg, code = 2) {
  process.stderr.write(`walk: ${msg}\n`);
  process.exit(code);
}

export function loadPlaywright(dir) {
  const tried = [];
  const attempt = (req, spec) => {
    try {
      const mod = req(spec);
      if (mod && mod.chromium) return mod;
      tried.push(`${spec} (no chromium export)`);
    } catch (e) {
      tried.push(spec);
    }
    return null;
  };
  for (const base of [dir, process.env.PLAYWRIGHT_PATH].filter(Boolean)) {
    const abs = path.resolve(base);
    const req = createRequire(path.join(abs, "_first_users_.js"));
    for (const spec of [abs, path.join(abs, "playwright"), path.join(abs, "playwright-core"),
      path.join(abs, "node_modules", "playwright"), path.join(abs, "node_modules", "playwright-core")]) {
      const mod = attempt(req, spec);
      if (mod) return mod;
    }
  }
  for (const from of [path.join(process.cwd(), "_first_users_.js"), import.meta.url]) {
    const req = createRequire(from);
    for (const name of ["playwright", "playwright-core"]) {
      const mod = attempt(req, name);
      if (mod) return mod;
    }
  }
  throw new Error(
    "could not load Playwright. Point to an existing install with --playwright <dir> or PLAYWRIGHT_PATH, " +
      "or run from a project that has it. Tried: " + tried.join(", "));
}

const readJson = (file, fallback) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    return fallback;
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function call(info, route, body, timeoutMs = 120000) {
  return new Promise((resolve, reject) => {
    const data = Buffer.from(JSON.stringify(body || {}));
    const req = http.request({
      host: "127.0.0.1", port: info.port, path: route, method: "POST", timeout: timeoutMs,
      headers: { "content-type": "application/json", "content-length": data.length, "x-walk-key": info.key },
    }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        if (res.statusCode !== 200) return reject(new Error(`browser process answered ${res.statusCode}: ${text.slice(0, 300)}`));
        try {
          resolve(JSON.parse(text));
        } catch (e) {
          reject(new Error("browser process sent an unreadable answer"));
        }
      });
    });
    req.on("timeout", () => req.destroy(new Error("timed out waiting for the browser process")));
    req.on("error", reject);
    req.end(data);
  });
}

// ======================================================================================
// The background process: owns the browser and the page for one session.
// ======================================================================================
async function daemon(o) {
  const dir = o.session;
  const stateFile = path.join(dir, "state.json");
  const storageFile = path.join(dir, "storage.json");
  const shots = path.join(dir, "shots");
  fs.mkdirSync(shots, { recursive: true });
  const state = readJson(stateFile, {});
  const vp = parseViewport(state.viewport || o.viewport || "desktop");
  const pw = loadPlaywright(o.playwright);
  let browser;
  try {
    browser = await pw.chromium.launch({ headless: true, ...(o.channel ? { channel: o.channel } : {}) });
  } catch (e) {
    throw new Error("could not launch headless Chromium (" + String(e.message).split("\n")[0] +
      "). Install it yourself with `npx playwright install chromium`, or pass --channel chrome / msedge.");
  }
  const phoneUa = vp.isMobile && pw.devices && pw.devices["Pixel 7"] ? pw.devices["Pixel 7"].userAgent : undefined;
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    isMobile: vp.isMobile, hasTouch: vp.hasTouch,
    ...(phoneUa ? { userAgent: phoneUa } : {}),
    ...(fs.existsSync(storageFile) ? { storageState: storageFile } : {}),
  });
  await context.addInitScript(initScript);

  let page = null;
  let requests = 0;
  let surprises = 0; // dialogs, new tabs, downloads
  let feel = [];
  const notes = [];
  const say = (kind, text) => {
    if (feel.length < 40 && !feel.some((f) => f.kind === kind && f.text === text)) feel.push({ kind, text });
  };
  let dismiss = false;
  let crashed = false;
  const attach = (p) => {
    p.on("request", (r) => { if (!r.url().startsWith("data:")) requests++; });
    p.on("console", (m) => { if (m.type() === "error") say("console error", m.text().slice(0, 200)); });
    p.on("pageerror", (e) => say("script error", String(e.message).slice(0, 200)));
    p.on("requestfailed", (r) => {
      const why = (r.failure() && r.failure().errorText) || "failed";
      if (!/ERR_ABORTED/.test(why)) say("failed request", `${r.method()} ${redactUrl(r.url())} (${why})`);
    });
    p.on("response", (r) => { if (r.status() >= 400) say("failed request", `${r.request().method()} ${redactUrl(r.url())} answered ${r.status()}`); });
    p.on("dialog", async (d) => {
      surprises++;
      say("native dialog", `${d.type()} "${d.message().slice(0, 160)}" (answered ${dismiss ? "Cancel" : "OK"} for you)`);
      try {
        if (dismiss) await d.dismiss(); else await d.accept();
      } catch (e) { /* already handled */ }
    });
    p.on("download", (d) => { surprises++; say("download", `a file download started: ${d.suggestedFilename()}`); });
    p.on("crash", () => { if (p === page) crashed = true; });
  };
  context.on("page", (p) => {
    if (p === page) return;
    attach(p);
    if (page) {
      surprises++;
      say("new tab", "the app opened a new tab; the walk continues there");
    }
    page = p;
  });
  page = await context.newPage();
  if (state.url) {
    notes.push("the browser was started again for this session: storage was restored and the last URL reopened, " +
      "but anything that lived only in the page (open dialogs, half-filled forms, wizard steps) is gone");
    try {
      await page.goto(state.url, { waitUntil: "load", timeout: 30000 });
    } catch (e) {
      notes.push("could not reopen " + redactUrl(state.url));
    }
  }

  const snap = (textLimit) => page.evaluate(probe, { textLimit });
  const safeSnap = async (textLimit) => {
    for (let i = 0; i < 4; i++) {
      try {
        return await snap(textLimit);
      } catch (e) {
        await sleep(250); // mid-navigation
      }
    }
    return snap(textLimit);
  };
  const counter = async () => {
    try {
      return await page.evaluate(() => (window.__fu ? window.__fu.m : -1));
    } catch (e) {
      return -2;
    }
  };
  const settle = async (maxMs) => {
    try {
      await page.waitForLoadState("load", { timeout: 5000 });
    } catch (e) { /* keep going */ }
    const end = Date.now() + maxMs;
    let last = `${await counter()}/${requests}`;
    let quietSince = Date.now();
    while (Date.now() < end) {
      await sleep(100);
      const now = `${await counter()}/${requests}`;
      if (now !== last) {
        last = now;
        quietSince = Date.now();
      } else if (Date.now() - quietSince >= 350) break;
    }
  };

  class Stop extends Error {}

  // Bring a control into reach the way a person would, or say why they could not.
  const reach = async (index, label, textLimit) => {
    let view = await safeSnap(textLimit);
    let c = view.controls[index];
    if (c.where === "cutoff" || c.where === "edge") {
      const by = c.where === "edge" ? "the edge of the screen" : c.clippedBy + ", which does not scroll";
      say("cut off", `${c.role} "${c.name}" is ${c.frac}% visible, clipped by ${by}; a person cannot reach it`);
      throw new Stop(`NOT DONE: ${label} is cut off (${c.frac}% visible) and cannot be scrolled into view`);
    }
    if (c.where !== "screen") {
      const handle = await page.evaluateHandle((i) => window.__fu.els[i], index);
      await handle.evaluate((el) => el.scrollIntoView({ block: "center", inline: "center" }));
      await handle.dispose();
      await sleep(200);
      view = await safeSnap(textLimit);
      c = view.controls[index];
      if (!c || c.where !== "screen") throw new Stop(`NOT DONE: could not bring ${label} into view by scrolling`);
    }
    if (c.coveredBy) {
      say("covered", `${c.role} "${c.name}" sits under ${c.coveredBy}; a tap there lands on the thing on top`);
      throw new Stop(`NOT DONE: ${label} is covered by ${c.coveredBy}`);
    }
    if (c.state.disabled) throw new Stop(`NOT DONE: ${label} is disabled`);
    return { view, c };
  };

  const find = (view, target, kind, text) => {
    const m = matchControl(view.controls, target, kind);
    if (m.error) throw new Stop(`NOT DONE: ${m.error}${m.candidates && m.candidates.length ? ". On this screen: " + m.candidates.join("; ") : ""}`);
    return m.index;
  };

  const pointAt = async (c) => {
    if (vp.hasTouch) await page.touchscreen.tap(c.point.x, c.point.y);
    else await page.mouse.click(c.point.x, c.point.y);
  };

  const guardRemote = (o2, what) => {
    if (!isLocalUrl(page.url()) && !o2.allowSubmit) {
      throw new Stop(`NOT DONE: ${what} submits a form on a site that is not on this machine. ` +
        "It may create an account, send something, pay or delete. Ask the user, then pass --allow-submit");
    }
  };

  async function act(a, o2) {
    const lim = o2.textLimit;
    if (a.verb === "goto") {
      let url = a.value;
      if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) {
        const base = page.url() !== "about:blank" ? page.url() : state.startUrl;
        if (!base) throw new Stop("NOT DONE: a /path needs a page to be relative to; goto a full http URL first");
        url = new URL(url, base).href;
      }
      if (!/^https?:/i.test(url)) throw new Stop("NOT DONE: only http and https pages. Serve a folder with serve.py; file:// pages cannot load their own data");
      if (!isLocalUrl(url) && !o2.allowRemote) {
        throw new Stop("NOT DONE: that page is not on this machine. Walk only apps the user owns or may test, then pass --allow-remote");
      }
      const res = await page.goto(url, { waitUntil: "load", timeout: 30000 });
      if (res && res.status() >= 400) say("failed request", `the page itself answered ${res.status()}`);
      if (!state.startUrl) state.startUrl = url;
      await settle(o2.settle);
      return "opened";
    }
    if (a.verb === "back") {
      const before = page.url();
      await page.goBack({ waitUntil: "load", timeout: 15000 }).catch(() => null);
      await settle(o2.settle);
      return page.url() === before ? "nowhere to go back to" : "went back";
    }
    if (a.verb === "wait") {
      await sleep(a.value);
      return "waited";
    }
    if (a.verb === "scroll") {
      const before = await page.evaluate(() => window.scrollY);
      await page.evaluate((v) => {
        if (v === "top") window.scrollTo(0, 0);
        else if (v === "bottom") window.scrollTo(0, document.documentElement.scrollHeight);
        else window.scrollBy(0, v === "down" ? innerHeight * 0.8 : v === "up" ? -innerHeight * 0.8 : Number(v));
      }, a.value);
      await sleep(250);
      const after = await page.evaluate(() => window.scrollY);
      return after === before ? "the page did not move (nothing more that way)" : `scrolled ${Math.round(after - before)}px`;
    }
    if (a.verb === "press") {
      if (a.value === "Enter" && (await safeSnap(lim)).focusInForm) guardRemote(o2, "Enter in a form");
      await page.keyboard.press(a.value);
      await settle(o2.settle);
      return "pressed";
    }
    const kind = a.verb === "type" ? "editable" : a.verb === "select" ? "select" : "any";
    const first = await safeSnap(lim);
    const index = find(first, a.target, kind);
    const label = `${first.controls[index].role} "${first.controls[index].name}"`;
    const { c } = await reach(index, label, lim);

    if (a.verb === "select") {
      const handle = await page.evaluateHandle((i) => window.__fu.els[i], index);
      let done = [];
      try {
        done = await handle.selectOption({ label: a.value }, { timeout: 3000 });
      } catch (e) {
        throw new Stop(`NOT DONE: ${label} has no option "${a.value}". It offers: ${(c.state.options || []).join(" | ")}`);
      } finally {
        await handle.dispose();
      }
      await settle(o2.settle);
      return done.length ? `chose "${a.value}"` : "nothing chosen";
    }

    if (a.verb === "type") {
      await pointAt(c);
      const handle = await page.evaluateHandle((i) => window.__fu.els[i], index);
      await handle.evaluate((el) => {
        el.focus();
        if (typeof el.select === "function") el.select();
        else if (el.isContentEditable) document.getSelection().selectAllChildren(el);
      });
      if (a.value) await page.keyboard.type(a.value);
      else await page.keyboard.press("Delete");
      await settle(Math.min(o2.settle, 1500));
      const got = await handle.evaluate((el) => ("value" in el ? String(el.value) : el.innerText)).catch(() => null);
      await handle.dispose().catch(() => {});
      if (got !== null && got.replace(/\s+/g, " ").trim() !== a.value.replace(/\s+/g, " ").trim()) {
        const secret = c.tag === "input" && /^•*$/.test(c.state.value || "") && (c.state.value || "").length > 0;
        say("typing changed", `${label} does not hold what was typed${secret ? "" : `: it shows "${got.slice(0, 60)}"`}`);
        return "typed, but the field shows something else";
      }
      return "typed";
    }

    // click
    if (c.submits) guardRemote(o2, `${label}`);
    const quiet0 = await counter();
    await sleep(200);
    const before = await safeSnap(lim);
    const noisy = before.mutations !== quiet0;
    const req0 = requests;
    const sur0 = surprises;
    const url0 = page.url();
    await pointAt(before.controls[index] || c);
    await settle(o2.settle);
    const after = await safeSnap(lim);
    const changed = page.url() !== url0 || requests !== req0 || surprises !== sur0 || after.sig !== before.sig ||
      after.mutations !== before.mutations || after.title !== before.title;
    const passive = c.editable || c.tag === "select";
    if (!changed && c.samePage) return "nothing changed (this link points at the page you are already on)";
    if (!changed && !passive) {
      say("click changed nothing", `${label}: no navigation, no change on the page, no request. To a person this button is dead`);
      return "NOTHING CHANGED";
    }
    if (noisy && page.url() === url0 && requests === req0 && after.sig === before.sig) {
      return "clicked (this page changes by itself, so it is unclear whether the click did anything; compare the screen)";
    }
    return page.url() !== url0 ? "clicked, the address changed" : "clicked, the screen changed";
  }

  let chain = Promise.resolve();
  const run = (body) => {
    const job = chain.then(async () => {
      const o2 = {
        textLimit: Number(body.textLimit) || 1500, settle: Number(body.settle) || 3000,
        allowRemote: !!body.allowRemote, allowSubmit: !!body.allowSubmit,
      };
      dismiss = !!body.dismissDialogs;
      if (crashed || page.isClosed()) {
        crashed = false;
        say("page crashed", "the browser tab died and was reopened at the last address; anything only in the page is gone");
        await page.close().catch(() => {});
        page = await context.newPage();
        if (state.url) await page.goto(state.url, { waitUntil: "load", timeout: 30000 }).catch(() => {});
      }
      const done = [];
      let failed = false;
      for (const raw of body.actions || []) {
        let a;
        let text = typeof raw === "string" ? raw : JSON.stringify(raw);
        try {
          a = parseAction(raw);
          if (a.verb === "type") text = `type into "${a.target.name}"`;
          const outcome = await act(a, o2);
          done.push({ text, outcome });
        } catch (e) {
          failed = true;
          done.push({ text, outcome: e instanceof Stop ? e.message : "NOT DONE: " + String(e.message).split("\n")[0] });
          const left = (body.actions || []).length - done.length;
          if (left > 0) done.push({ text: `(${left} more)`, outcome: "skipped, because the step before did not happen" });
          break;
        }
      }
      state.step = (state.step || 0) + 1;
      state.viewport = vp.name;
      let view = null;
      let screenshot = "";
      if (page.url() !== "about:blank") {
        view = await safeSnap(o2.textLimit);
        screenshot = path.join(shots, String(state.step).padStart(3, "0") + ".png");
        await page.screenshot({ path: screenshot });
        state.url = page.url();
        await context.storageState({ path: storageFile }).catch(() => {});
      }
      fs.writeFileSync(stateFile, JSON.stringify(state, null, 1));
      const result = {
        ok: !failed, step: state.step, headless: true,
        viewport: { name: vp.name, width: vp.width, height: vp.height },
        notes: notes.splice(0), actions: done, feel, view, screenshot,
      };
      feel = [];
      fs.appendFileSync(path.join(dir, "log.jsonl"), JSON.stringify({
        step: result.step, at: new Date().toISOString(), actions: done, feel: result.feel,
        url: view ? redactUrl(view.url) : "", screenshot,
      }) + "\n");
      return result;
    });
    chain = job.catch(() => {});
    return job;
  };

  const key = randomBytes(16).toString("hex");
  const idleMs = (Number(o.idle) || 900) * 1000;
  let idleTimer = null;
  const shutdown = async () => {
    try {
      await context.storageState({ path: storageFile });
    } catch (e) { /* closing anyway */ }
    await browser.close().catch(() => {});
    try {
      const cur = readJson(path.join(dir, "daemon.json"), null);
      if (cur && cur.pid === process.pid) fs.unlinkSync(path.join(dir, "daemon.json"));
    } catch (e) { /* gone already */ }
    process.exit(0);
  };
  const touch = () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(shutdown, idleMs);
  };
  const server = http.createServer((req, res) => {
    const send = (code, obj) => {
      res.writeHead(code, { "content-type": "application/json" });
      res.end(JSON.stringify(obj));
    };
    if (req.headers["x-walk-key"] !== key) return send(403, { error: "wrong key" });
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", async () => {
      touch();
      let body = {};
      try {
        body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
      } catch (e) {
        return send(400, { error: "bad JSON" });
      }
      if (req.url === "/ping") return send(200, { ok: true, pid: process.pid, viewport: vp.name });
      if (req.url === "/close") {
        send(200, { ok: true, pid: process.pid });
        return setTimeout(shutdown, 50);
      }
      if (req.url === "/run") {
        try {
          return send(200, await run(body));
        } catch (e) {
          return send(500, { error: String(e.message).split("\n")[0] });
        }
      }
      send(404, { error: "unknown" });
    });
  });
  server.listen(0, "127.0.0.1", () => {
    fs.writeFileSync(path.join(dir, "daemon.json"), JSON.stringify({ pid: process.pid, port: server.address().port, key, viewport: vp.name }));
    touch();
  });
  for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, shutdown);
}

// ======================================================================================
// The command the agent runs.
// ======================================================================================
async function alive(dir) {
  const info = readJson(path.join(dir, "daemon.json"), null);
  if (!info) return null;
  try {
    const pong = await call(info, "/ping", {}, 3000);
    return pong && pong.ok ? info : null;
  } catch (e) {
    return null;
  }
}

async function ensure(dir, v) {
  let info = await alive(dir);
  if (info) return info;
  try {
    fs.unlinkSync(path.join(dir, "daemon.json"));
  } catch (e) { /* none */ }
  const logFile = path.join(dir, "daemon.log");
  const log = fs.openSync(logFile, "a");
  const args = [HERE, "--daemon", "--session", dir, "--idle", String(v.idle || 900)];
  if (v.viewport) args.push("--viewport", v.viewport);
  if (v.playwright) args.push("--playwright", v.playwright);
  if (v.channel) args.push("--channel", v.channel);
  const child = spawn(process.execPath, args, { detached: true, windowsHide: true, stdio: ["ignore", log, log] });
  let exited = null;
  child.on("exit", (code) => { exited = code; });
  child.unref();
  fs.closeSync(log);
  const end = Date.now() + 45000;
  while (Date.now() < end) {
    await sleep(150);
    info = await alive(dir);
    if (info) return info;
    if (exited !== null) break;
  }
  let tail = "";
  try {
    tail = fs.readFileSync(logFile, "utf8").trim().split("\n").slice(-3).join(" | ");
  } catch (e) { /* no log */ }
  die(tail ? tail.replace(/^walk: /, "") : "the browser process did not start; see " + logFile);
}

async function main() {
  let parsed;
  try {
    parsed = parseArgs({
      allowPositionals: true,
      options: {
        session: { type: "string" }, viewport: { type: "string" }, actions: { type: "string" },
        "allow-remote": { type: "boolean" }, "allow-submit": { type: "boolean" }, "dismiss-dialogs": { type: "boolean" },
        "text-limit": { type: "string" }, settle: { type: "string" }, idle: { type: "string" },
        playwright: { type: "string" }, channel: { type: "string" }, json: { type: "boolean" },
        status: { type: "boolean" }, close: { type: "boolean" }, daemon: { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    });
  } catch (e) {
    die(e.message + " (see --help)");
  }
  const v = parsed.values;
  if (v.help) {
    process.stdout.write(HELP);
    return;
  }
  if (!v.session) die("--session <dir> is required (see --help)");
  const dir = path.resolve(v.session);
  fs.mkdirSync(dir, { recursive: true });

  if (v.daemon) {
    try {
      await daemon({ session: dir, viewport: v.viewport, playwright: v.playwright, channel: v.channel, idle: v.idle });
    } catch (e) {
      die(String(e.message));
    }
    return;
  }
  if (v.status) {
    const info = await alive(dir);
    const st = readJson(path.join(dir, "state.json"), {});
    console.log(info ? `running: pid ${info.pid}, ${info.viewport}, headless` : "not running");
    if (st.url) console.log(`last page: ${redactUrl(st.url)} (step ${st.step || 0}, ${st.viewport})`);
    process.exit(info ? 0 : 1);
  }
  if (v.close) {
    const info = await alive(dir);
    if (!info) {
      console.log("no browser running for this session");
      return;
    }
    await call(info, "/close", {}, 10000).catch(() => {});
    for (let i = 0; i < 60 && (await alive(dir)); i++) await sleep(150);
    if (await alive(dir)) die(`pid ${info.pid} did not stop; end it by that PID`, 2);
    console.log(`browser closed (pid ${info.pid})`);
    return;
  }

  let actions = [];
  if (v.actions) {
    const list = readJson(path.resolve(v.actions), null);
    if (!Array.isArray(list)) die(`${v.actions} must hold a JSON array of actions`);
    actions = list;
  }
  actions = actions.concat(parsed.positionals);
  try {
    actions.forEach(parseAction);
    if (v.viewport) parseViewport(v.viewport);
  } catch (e) {
    die(e.message);
  }
  const st = readJson(path.join(dir, "state.json"), {});
  if (v.viewport && st.viewport && st.viewport !== parseViewport(v.viewport).name) {
    die(`this session is a ${st.viewport} user. A different screen size is a different person: use another --session`);
  }
  const info = await ensure(dir, v);
  let res;
  try {
    res = await call(info, "/run", {
      actions, allowRemote: v["allow-remote"], allowSubmit: v["allow-submit"], dismissDialogs: v["dismiss-dialogs"],
      textLimit: v["text-limit"], settle: v.settle,
    }, 180000);
  } catch (e) {
    die(e.message);
  }
  process.stdout.write(v.json ? JSON.stringify(res, null, 1) + "\n" : formatView(res));
  process.exit(res.ok ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === HERE) {
  main().catch((e) => die(String((e && e.message) || e)));
}
