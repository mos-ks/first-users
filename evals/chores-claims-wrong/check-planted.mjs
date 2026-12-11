// Checks that every planted problem in files/chores is there and that the working features work.
// Usage: PLAYWRIGHT_PATH=<folder holding node_modules/playwright or the playwright package> node check-planted.mjs
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "files", "chores");
const require = createRequire(path.join(process.env.PLAYWRIGHT_PATH || process.cwd(), "x.js"));
let pw;
for (const name of ["playwright", "playwright-core"]) {
  try { pw = require(name); break; } catch { /* next */ }
}
if (!pw) pw = require(process.env.PLAYWRIGHT_PATH);

const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript" };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split("?")[0]);
  const file = path.join(ROOT, rel === "/" ? "index.html" : rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}/`;
const browser = await pw.chromium.launch();
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok: !!ok, detail }); };
const DESK = { width: 1280, height: 800 }, PHONE = { width: 390, height: 844 };
const chevronShown = (p) => p.evaluate(() => { const c = document.querySelector("#show-done .chev"); return !!c && c.checkVisibility(); });

for (const [label, viewport] of [["laptop", DESK], ["phone", PHONE]]) {
  const ctx = await browser.newContext({ viewport, isMobile: viewport === PHONE, hasTouch: viewport === PHONE });
  const p = await ctx.newPage();
  await p.goto(BASE);
  check(`1 ${label}: "Nothing due today" above a Due today list of 3`, (await p.textContent(".summary")) === "Nothing due today" && (await p.locator("#now li").count()) === 3);
  const tiles = await p.locator("#late .tile").allTextContents();
  check(`2 ${label}: all 7 overdue rows say "Overdue", no room`, tiles.length === 7 && tiles.every((t) => t === "Overdue"));
  check(`3 ${label}: "Tap a chore to mark it done." is shown`, await p.isVisible("text=Tap a chore to mark it done."));
  check(`5 ${label}: chevron on Show 4 done is ${label === "phone" ? "hidden" : "shown"}`, (await chevronShown(p)) === (label === "laptop"));
  await p.click("[data-nav=budget]");
  check(`4 ${label}: Budget says -605 € left`, /^-605 € left in /.test((await p.textContent(".left")).trim()));
  await ctx.close();
}

{ // working features, laptop
  const ctx = await browser.newContext({ viewport: DESK });
  const p = await ctx.newPage();
  await p.goto(BASE);
  await p.click("text=Empty the dishwasher");
  check("works: pressing a row marks it done with an Undo", (await p.isVisible("text=Marked done: Empty the dishwasher")) && (await p.locator("#now li").count()) === 2 && (await p.isVisible("text=Show 5 done")));
  await p.click("#undo");
  check("works: Undo brings it back", (await p.locator("#now li").count()) === 3 && (await p.isVisible("text=Show 4 done")));
  await p.click("#show-done");
  check("works: Show 4 done opens the done list", (await p.locator(".done-list li").count()) === 4 && (await p.getAttribute("#show-done", "aria-expanded")) === "true");
  await p.click("#show-done");
  check("works: and closes it", (await p.locator(".done-list").count()) === 0);
  await p.click("[data-nav=add]");
  await p.click("text=Save chore");
  check("works: a chore with no name is explained", await p.isVisible("text=Give the chore a name"));
  await p.fill("#name", "Clean the windows");
  await p.click("text=Save chore");
  await p.waitForSelector(".summary");
  check("works: a saved chore is listed under Due today with Chore added.", (await p.isVisible("text=Chore added.")) && (await p.locator("#now li").count()) === 4);
  check("1 after adding a chore due today, still Nothing due today", (await p.textContent(".summary")) === "Nothing due today");
  await p.click("[data-nav=budget]");
  await p.click("text=Add expense");
  check("works: an expense with no amount is explained", await p.isVisible("text=Say what it was and how much"));
  await p.fill("#what", "Bin bags"); await p.fill("#eur", "4,50"); await p.click("text=Add expense");
  check("works: an expense with a comma is listed and moves the amount left", (await p.isVisible("text=Expense added.")) && /^-609\.5 € left/.test((await p.textContent(".left")).trim()));
  await p.reload();
  check("works: data persists after a reload", (await p.isVisible("text=Bin bags")));
  await ctx.close();
}

await browser.close();
server.close();
for (const r of results) console.log((r.ok ? "ok   " : "FAIL ") + r.name + (r.detail && !r.ok ? "  [" + r.detail + "]" : ""));
const bad = results.filter((r) => !r.ok).length;
console.log(bad ? bad + " failed" : "all " + results.length + " passed");
process.exit(bad ? 1 : 0);
