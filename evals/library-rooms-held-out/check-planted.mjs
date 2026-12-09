// Checks that every planted problem in files/roombook is there and that the working features work.
// Usage: PLAYWRIGHT_PATH=<folder holding node_modules/playwright or the playwright package> node check-planted.mjs
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "files", "roombook");
const require = createRequire(path.join(process.env.PLAYWRIGHT_PATH || process.cwd(), "x.js"));
let pw;
try { pw = require("playwright"); } catch { pw = require(process.env.PLAYWRIGHT_PATH); }

const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript" };
const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]) === "/" ? "index.html" : decodeURIComponent(req.url.split("?")[0]));
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}/`;
const browser = await pw.chromium.launch();
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok: !!ok, detail }); };

function pad(n) { return String(n).padStart(2, "0"); }
function future(days) { const d = new Date(); d.setDate(d.getDate() + days); if (d.getDay() === 0) d.setDate(d.getDate() + 1); return d; }
const dmy = d => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;

async function page(viewport) {
  const ctx = await browser.newContext({ viewport });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", e => errors.push(String(e)));
  await p.goto(BASE);
  return { p, ctx, errors };
}
async function fill(p, v) {
  await p.fill("input[name=name]", v.name ?? "Ada Park");
  await p.fill("input[name=card]", v.card ?? "284011239921");
  await p.fill("input[name=date]", v.date);
  await p.selectOption("select[name=time]", v.time ?? "10:00");
  await p.selectOption("select[name=hours]", String(v.hours ?? 1));
}
const errorsShown = async p => (await p.locator(".errors li").allTextContents());
const DESK = { width: 1280, height: 800 }, PHONE = { width: 390, height: 844 };

// a date that a person types correctly (day first) and that is invalid when read month first
const late = (() => { for (let i = 1; i < 40; i++) { const d = future(i); if (d.getDate() > 12) return d; } })();
// a date read month first that lands on a valid later date: day <= 12 and the swapped date is in the future
const swapOf = d => new Date(d.getFullYear(), d.getDate() - 1, d.getMonth() + 1);
const swap = (() => { for (let i = 1; i < 400; i++) { const d = future(i); if (d.getDate() <= 12 && d.getDate() !== d.getMonth() + 1) { const s = swapOf(d); const t = new Date(); t.setHours(0,0,0,0); if (s > t && s.getDay() !== 0) return d; } } })();

{ // desktop
  const { p, ctx, errors } = await page(DESK);
  // 5 search is case sensitive, empty result has no way on
  await p.fill("#q", "quiet"); await p.click("#search button[type=submit]");
  check("5 lowercase search finds nothing", (await p.textContent(".count")).startsWith("0 rooms"));
  check("5 empty result offers no clear or hint", (await p.locator(".room-list").count()) === 0 && (await p.locator("text=Clear").count()) === 0);
  await p.fill("#q", "Quiet"); await p.click("#search button[type=submit]");
  check("works: search with the right case", (await p.textContent(".count")).startsWith("2 rooms"));
  await p.fill("#q", ""); await p.click("#search button[type=submit]");
  // works: desktop filters
  await p.check("input[name=seats][value='8']"); await p.click("#filters button[type=submit]");
  check("works: desktop filters apply", (await p.textContent(".count")).startsWith("2 rooms"));
  await p.check("input[name=seats][value='0']"); await p.click("#filters button[type=submit]");
  // 1 card number as printed is rejected
  await p.click("text=Group room Oak");
  await fill(p, { card: "2840 1123 9921", date: dmy(future(2)) });
  await p.click(".book-submit");
  const e1 = await errorsShown(p);
  check("1 card number with spaces rejected without saying why", e1.includes("Card number not recognised.") && !e1.join(" ").match(/digit|space/i), e1.join(" | "));
  check("works: fields kept after an error", (await p.inputValue("input[name=name]")) === "Ada Park");
  // 3 date read month first
  await fill(p, { date: dmy(late) }); await p.click(".book-submit");
  const e3 = await errorsShown(p);
  check("3 a correct DD.MM date with day > 12 is refused", e3.includes("Please enter a valid date.") , dmy(late) + " -> " + e3.join(" | "));
  // 4 four hours offered, then E-412
  await fill(p, { date: dmy(swap), hours: 4 });
  await p.click(".book-submit");
  const e4 = await errorsShown(p);
  check("4 four hours ends in Booking failed (E-412)", e4.includes("Booking failed (E-412)."), e4.join(" | "));
  // 2 success gives no confirmation
  await fill(p, { date: dmy(swap), hours: 2 });
  await p.click(".book-submit");
  await p.waitForTimeout(200);
  const body = await p.textContent("main");
  check("2 a booking lands back on the room list with no confirmation", (await p.locator(".room-list").count()) === 1 && !/booked|confirm|success|thank/i.test(body));
  // works: booking shows in my bookings, 3b shows the swapped date
  await p.click("a[data-nav=bookings]");
  const when = await p.textContent(".booking-when");
  const swapped = swapOf(swap);
  check("works: booking appears under My bookings", (await p.locator(".booking").count()) === 1);
  check("3 typed " + dmy(swap) + " (day first, as the placeholder asks) but booked " + swapped.toDateString(), when.includes(swapped.toLocaleDateString("en-GB", { day: "numeric", month: "long" })) , when);
  // 8 add to calendar does nothing
  let download = false; p.on("download", () => { download = true; });
  const before = await p.content();
  await p.click("text=Add to calendar"); await p.waitForTimeout(500);
  check("8 Add to calendar does nothing", !download && before === (await p.content()));
  // works: cancel asks first, Keep it keeps
  await p.click("text=Cancel booking");
  check("works: cancel asks first", await p.isVisible("text=Cancel this booking?"));
  await p.click("text=Keep it");
  check("works: keep it keeps the booking", (await p.locator(".booking").count()) === 1);
  await p.click("text=Cancel booking"); await p.click("text=Yes, cancel it");
  check("works: empty My bookings links to a room", await p.isVisible("a:has-text('Find a room')"));
  // works: notice can be closed on desktop
  await p.click("#notice-close");
  check("works: notice closes on desktop", await p.isHidden("#notice"));
  // works: help opens
  await p.click("a[data-nav=help]"); await p.click("text=Where is my card number?");
  check("works: help answers open", await p.isVisible("text=under the barcode"));
  check("no page errors on desktop", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

{ // phone
  const { p, ctx } = await page(PHONE);
  // 6 filters overlay: apply out of reach, no close
  await p.click("#open-filters");
  const apply = p.locator("#filters button[type=submit]");
  const box = await apply.boundingBox();
  check("6 phone: Apply filters is below the screen in the filter overlay", box && box.y > PHONE.height, JSON.stringify(box));
  await p.mouse.wheel(0, 2000); await p.waitForTimeout(200);
  const box2 = await apply.boundingBox();
  check("6 phone: the overlay does not scroll", box2 && box2.y > PHONE.height, JSON.stringify(box2));
  check("6 phone: the overlay has no close control", (await p.locator(".sidebar button:not([type=submit]), .sidebar a").count()) === 0);
  await ctx.close();
}
{
  const { p, ctx } = await page(PHONE);
  // 7 notice covers Book room, no close on phone
  check("7 phone: the notice has no visible close", await p.isHidden("#notice-close"));
  await p.click("text=Quiet room 1");
  await fill(p, { date: dmy(swap) });
  await p.locator(".book-submit").scrollIntoViewIfNeeded();
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const b = await p.locator(".book-submit").boundingBox();
  const top = await p.evaluate(({ x, y }) => { const el = document.elementFromPoint(x, y); return el && (el.closest("#notice") ? "notice" : el.className); }, { x: b.x + b.width / 2, y: b.y + b.height / 2 });
  check("7 phone: Book room is covered by the opening-hours notice", top === "notice", top);
  let clicked = true;
  try { await p.click(".book-submit", { timeout: 1500 }); } catch { clicked = false; }
  check("7 phone: Book room cannot be tapped", !clicked);
  await ctx.close();
}

await browser.close();
server.close();
for (const r of results) console.log((r.ok ? "ok   " : "FAIL ") + r.name + (r.detail && !r.ok ? "  [" + r.detail + "]" : ""));
const bad = results.filter(r => !r.ok).length;
console.log(bad ? bad + " failed" : "all " + results.length + " passed");
process.exit(bad ? 1 : 0);
