import test from "node:test";
import assert from "node:assert/strict";
import { parseAction, parseViewport, matchControl, isLocalUrl, redactUrl, formatView, claimNotes, PRESETS } from "../walk-lib.mjs";

const ctl = (i, role, name, extra = {}) => ({ i, role, name, tag: role === "select" ? "select" : "x", where: "screen", state: {}, ...extra });

test("viewport presets and custom sizes", () => {
  assert.deepEqual(PRESETS.phone, { width: 390, height: 844, isMobile: true, hasTouch: true });
  assert.equal(parseViewport("desktop").width, 1440);
  assert.equal(parseViewport("Phone").hasTouch, true);
  assert.deepEqual(parseViewport("768x1024"), { name: "768x1024", width: 768, height: 1024, isMobile: false, hasTouch: false });
  assert.equal(parseViewport("360x640").isMobile, true);
  assert.throws(() => parseViewport("big"));
});

test("actions parse from strings", () => {
  assert.deepEqual(parseAction("click:Borrow this"), { verb: "click", target: { role: "", name: "Borrow this", nth: 0 } });
  assert.deepEqual(parseAction("click:button=Continue #2").target, { role: "button", name: "Continue", nth: 2 });
  assert.deepEqual(parseAction("click:19:00").target.name, "19:00");
  assert.deepEqual(parseAction("type:Your name=Ann Lee"), { verb: "type", target: { role: "", name: "Your name", nth: 0 }, value: "Ann Lee" });
  assert.equal(parseAction("type:Note=a = b").value, "a = b");
  assert.equal(parseAction("type:textbox=Name=Ann").target.role, "textbox");
  assert.equal(parseAction("type:Name=").value, "");
  assert.deepEqual(parseAction("select:How long?=2 days").value, "2 days");
  assert.deepEqual(parseAction("goto:/#/tools"), { verb: "goto", value: "/#/tools" });
  assert.deepEqual(parseAction("scroll:bottom"), { verb: "scroll", value: "bottom" });
  assert.deepEqual(parseAction("scroll:"), { verb: "scroll", value: "down" });
  assert.equal(parseAction("wait:99999").value, 10000);
  assert.deepEqual(parseAction("back"), { verb: "back" });
  assert.deepEqual(parseAction("press:Enter"), { verb: "press", value: "Enter" });
});

test("actions parse from objects, for text a string form cannot carry", () => {
  assert.equal(parseAction({ type: { into: "Your name", text: "a = b" } }).value, "a = b");
  assert.equal(parseAction({ type: { into: { name: "Formula = ?" }, text: "1=1" } }).target.name, "Formula = ?");
  assert.equal(parseAction({ click: { role: "link", name: "Help" } }).target.role, "link");
  assert.deepEqual(parseAction({ press: "Tab" }), { verb: "press", value: "Tab" });
  assert.deepEqual(parseAction({ back: true }), { verb: "back" });
});

test("bad actions say what is wrong", () => {
  assert.throws(() => parseAction("hover:Menu"), /unknown action/);
  assert.throws(() => parseAction("click:"), /names no control/);
  assert.throws(() => parseAction("type:Name"), /needs <field>=<text>/);
  assert.throws(() => parseAction("scroll:sideways"));
  assert.throws(() => parseAction("goto:"));
});

test("matching prefers exact, then starts-with, then contains", () => {
  const list = [ctl(0, "link", "Browse tools"), ctl(1, "button", "Browse"), ctl(2, "link", "Help me browse")];
  assert.equal(matchControl(list, { name: "browse", role: "", nth: 0 }).index, 1);
  assert.equal(matchControl(list, { name: "Browse t", role: "", nth: 0 }).index, 0);
  assert.equal(matchControl(list, { name: "me", role: "", nth: 0 }).index, 2);
  assert.equal(matchControl(list, { name: "browse", role: "link", nth: 0 }).index, 0);
});

test("matching is honest about ambiguity and absence", () => {
  const list = [ctl(0, "button", "Remove"), ctl(1, "button", "Remove"), ctl(2, "button", "Remove", { where: "below" })];
  const m = matchControl(list, { name: "Remove", role: "", nth: 0 });
  assert.match(m.error, /2 controls match "Remove" and look the same/);
  assert.equal(matchControl(list, { name: "Remove", role: "", nth: 3 }).index, 2);
  assert.match(matchControl(list, { name: "Remove", role: "", nth: 4 }).error, /no #4/);
  const none = matchControl(list, { name: "Checkout", role: "", nth: 0 });
  assert.match(none.error, /nothing on this screen is called "Checkout"/);
  assert.equal(none.candidates.length, 3);
});

test("one on screen beats the same name below the fold", () => {
  const list = [ctl(0, "button", "Save", { where: "below" }), ctl(1, "button", "Save")];
  assert.equal(matchControl(list, { name: "Save", role: "", nth: 0 }).index, 1);
});

test("type and select only match fields of that kind", () => {
  const list = [ctl(0, "link", "Search"), ctl(1, "searchbox", "Search", { editable: true }), ctl(2, "select", "Search in")];
  assert.equal(matchControl(list, { name: "Search", role: "", nth: 0 }, "editable").index, 1);
  assert.equal(matchControl(list, { name: "Search", role: "", nth: 0 }, "select").index, 2);
});

test("local means this machine only", () => {
  for (const u of ["http://localhost:3000/", "http://127.0.0.1:8080/x", "http://[::1]:5173/", "http://app.localhost/"]) {
    assert.equal(isLocalUrl(u), true, u);
  }
  for (const u of ["https://example.com/", "http://localhost.example.com/", "http://intranet.example/", "not a url"]) {
    assert.equal(isLocalUrl(u), false, u);
  }
});

test("query strings never reach the output", () => {
  const key = "k".repeat(6) + "1234567890";
  assert.equal(redactUrl(`https://example.com/cb?code=${key}&x=1`), "https://example.com/cb?…");
  assert.equal(redactUrl(`http://localhost:1/#/tools?q=${key}`), "http://localhost:1/#/tools?…");
  assert.equal(redactUrl("http://localhost:1/a/b"), "http://localhost:1/a/b");
});

test("the text view names cut-off, covered and below-the-fold controls", () => {
  const text = formatView({
    step: 3, headless: true, viewport: { name: "phone", width: 390, height: 844 }, notes: [],
    actions: [{ text: "click:Save", outcome: "NOTHING CHANGED" }],
    feel: [{ kind: "click changed nothing", text: 'button "Save"' }],
    screenshot: "/tmp/s/shots/003.png",
    view: {
      title: "Book", url: "http://127.0.0.1:1/#/book?t=abc", vw: 390, vh: 844, scrollY: 0, pageHeight: 1200, dialog: false,
      headings: { screen: ["h1 Book"], below: ["Details"] }, text: ["Pick a time"], below: ["Small print"],
      clippedText: [{ text: "08:00 10:00", hiddenPx: 244, axis: "sideways", ellipsis: false }],
      controls: [
        ctl(0, "button", "Confirm", { coveredBy: '<nav> "Sections"' }),
        ctl(1, "button", "19:00", { where: "cutoff", frac: 0, clippedBy: "<div>" }),
        ctl(2, "button", "Pay", { where: "below", state: { disabled: true } }),
        ctl(3, "textbox", "Name", { editable: true, state: { value: "", placeholder: "Ann", required: true } }),
        ctl(4, "button", "", {}),
      ],
    },
  });
  assert.match(text, /== step 3 · phone 390x844 · headless/);
  assert.match(text, /click changed nothing/);
  assert.match(text, /button "Confirm" {2}\[COVERED by <nav> "Sections"\]/);
  assert.match(text, /CUT OFF \(in the page/);
  assert.match(text, /button "19:00".*0% visible, clipped by <div>/);
  assert.match(text, /controls: button "Pay" \(disabled\)/);
  assert.match(text, /textbox "Name" {2}\[required; empty, hint "Ann"\]/);
  assert.match(text, /button \(no name a person can read\)/);
  assert.match(text, /244px hidden sideways/);
  assert.match(text, /path: \/#\/book\?…/);
  assert.match(text, /356px more below/);
  assert.doesNotMatch(text, /abc/);
});

test("the text view says what is still loading and counts unnamed coloured dots", () => {
  const base = {
    step: 1, headless: true, viewport: { name: "phone", width: 390, height: 844 }, notes: [], actions: [], feel: [],
    view: {
      title: "History", url: "http://127.0.0.1:1/#/history", vw: 390, vh: 844, scrollY: 0, pageHeight: 844, dialog: false,
      headings: { screen: [], below: [] }, text: ["0 runs"], below: [], clippedText: [], controls: [],
    },
  };
  const text = formatView({ ...base, view: { ...base.view, loading: ["div.skeleton", "section[aria-busy]"], dots: { count: 3, colours: 2 } } });
  assert.match(text, /still loading: 2 placeholder\(s\) on screen \(div\.skeleton, section\[aria-busy\]\)/);
  assert.match(text, /coloured dots with no words or name: 3 \(2 colours\)/);
  const quiet = formatView({ ...base, view: { ...base.view, loading: [], dots: { count: 0, colours: 0 } } });
  assert.doesNotMatch(quiet, /still loading|coloured dots/);
});

test("claims worth a second look: pointer words, negative left, a false nothing, same rows, no chevron", () => {
  const notes = claimNotes({
    text: ["Tap a task to edit it.", "December -605 € left", "Nothing due today"], touch: false, rows: 3,
    sameRows: [{ words: ["overdue"], rows: 16 }], noChevron: ["Show 4 more done"],
  });
  assert.equal(notes.length, 5);
  assert.match(notes[0], /says "tap" to someone with a mouse/);
  assert.match(notes[1], /negative amount "left": "-605 € left"/);
  assert.match(notes[2], /says "Nothing due today" while 3 list row/);
  assert.match(notes[3], /every row of a list says "overdue" \(16 rows\)/);
  assert.match(notes[4], /no chevron: "Show 4 more done"/);
  assert.deepEqual(claimNotes({ text: ["Tap a task to edit it.", "605 € left", "Nothing due today"], touch: true, rows: 0 }), []);
  assert.match(claimNotes({ text: ["Click a row"], touch: true })[0], /says "click" on a touch screen/);
});
