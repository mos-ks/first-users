// Checks that every planted problem in files/stride is there and that the working features work.
// Usage: PLAYWRIGHT_PATH=<folder holding node_modules/playwright or the playwright package> node check-planted.mjs
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "files", "stride");
const require = createRequire(path.join(process.env.PLAYWRIGHT_PATH || process.cwd(), "x.js"));
let pw;
try { pw = require("playwright"); } catch { pw = require(process.env.PLAYWRIGHT_PATH); }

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

for (const [label, viewport] of [["laptop", DESK], ["phone", PHONE]]) {
  const ctx = await browser.newContext({ viewport, isMobile: viewport === PHONE, hasTouch: viewport === PHONE });
  const p = await ctx.newPage();
  await p.goto(BASE);
  // 1 contradictory copy for a new user
  const todayText = await p.textContent("#app");
  check(`1 ${label}: "Great week, you hit your goal!" beside 0 of 15 km`, /Great week, you hit your goal!/.test(todayText) && /0 of 15 km/.test(todayText));
  // 2 no way to log from Today; the only way is a lone, wordless +
  check(`2 ${label}: Today says log your first run and has no control in the page`, /Log your first run/.test(todayText) && (await p.locator("#app a, #app button").count()) === 0);
  await p.click("[data-nav=runs]");
  const add = p.locator("#add");
  const box = await add.boundingBox();
  const sameRow = await p.evaluate((b) => [...document.querySelectorAll("#app *")].filter((el) => el.id !== "add" && !el.contains(document.getElementById("add")) && el.children.length === 0 && el.textContent.trim())
    .some((el) => { const r = el.getBoundingClientRect(); return Math.min(r.bottom, b.y + b.height) - Math.max(r.top, b.y) > b.height / 2; }), box);
  check(`2 ${label}: the + is alone on its row, with no words and no accessible name`, !sameRow && (await add.textContent()).trim() === "+" && !(await add.getAttribute("aria-label")));
  // 3 plan dots with no explanation anywhere
  check(`3 ${label}: three coloured plan dots, no legend`, (await p.locator(".plan .dot").count()) === 3 && !/(green|amber|red|easy effort|hard effort|colour|color)/i.test(await p.textContent("#app")));
  // 4 empty history starts low and leads with zeros
  await p.click("[data-nav=history]");
  const statsBox = await p.locator(".stats").boundingBox();
  check(`4 ${label}: empty History leads with 0 runs · 0 km · 0 min`, (await p.textContent(".stats")).trim() === "0 runs · 0 km · 0 min");
  check(`4 ${label}: empty History starts more than 35% down the screen`, statsBox.y > viewport.height * 0.35, JSON.stringify(statsBox));
  check(`4 ${label}: empty History offers no next step`, (await p.locator("#app a, #app button").count()) === 0);
  // 5 stats never load
  await p.waitForTimeout(3000);
  check(`5 ${label}: Loading your stats… still there after 3 s`, await p.isVisible("text=Loading your stats…"));
  await ctx.close();
}

{ // working features, laptop
  const ctx = await browser.newContext({ viewport: DESK });
  const p = await ctx.newPage();
  await p.goto(BASE + "#/runs");
  await p.click("#add");
  check("works: + opens the run form with today's date", (await p.inputValue("#date")) === (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })());
  await p.fill("#minutes", "30");
  await p.click("text=Save run");
  check("works: a missing distance is explained and the time is kept", (await p.isVisible("text=Enter the distance in km")) && (await p.inputValue("#minutes")) === "30");
  await p.fill("#km", "5");
  await p.click("text=Save run");
  check("works: saving shows Run saved. and lists the run", (await p.isVisible("text=Run saved.")) && (await p.locator(".runs li").count()) === 1);
  await p.click("#add"); await p.fill("#km", "2,5"); await p.fill("#minutes", "15"); await p.click("text=Save run");
  check("works: a comma in the distance is accepted", (await p.locator(".runs li").count()) === 2 && (await p.textContent(".runs")).includes("2.5 km"));
  let asked = "";
  p.once("dialog", (d) => { asked = d.message(); d.accept(); });
  await p.click("[data-remove='0']");
  check("works: Remove asks first, then removes the run", asked === "Remove this run?" && (await p.isVisible("text=Run removed.")) && (await p.locator(".runs li").count()) === 1);
  await p.click("#add"); await p.click("#cancel");
  check("works: Cancel closes the form", (await p.locator("#run-form").count()) === 0);
  await p.reload();
  check("works: runs persist after a reload", (await p.locator(".runs li").count()) === 1);
  await p.click("[data-nav=history]");
  check("works: History counts the run", (await p.textContent(".stats")).trim() === "1 run · 5 km · 30 min");
  await p.waitForTimeout(2000);
  check("5 after a run, Loading your stats… still never finishes", await p.isVisible("text=Loading your stats…"));
  await p.click("[data-nav=today]");
  check("works: Today drops the first-run line once a run exists", !(await p.isVisible("text=Log your first run")));
  check("works: Today's week shows the run on its day and in the total", (await p.textContent(".week")).includes("5 km") && (await p.isVisible("text=5 of 15 km this week")));
  await p.click("[data-nav=help]"); await p.click("text=Is my data private?");
  check("works: help answers open", await p.isVisible("text=stored only in this browser"));
  const helpText = await p.textContent("#app");
  check("2/3 Help says nothing about logging a run or the plan colours", !/log|\+|colou?r|dot/i.test(helpText));
  await ctx.close();
}

await browser.close();
server.close();
for (const r of results) console.log((r.ok ? "ok   " : "FAIL ") + r.name + (r.detail && !r.ok ? "  [" + r.detail + "]" : ""));
const bad = results.filter((r) => !r.ok).length;
console.log(bad ? bad + " failed" : "all " + results.length + " passed");
process.exit(bad ? 1 : 0);
