// first-users: the parts of walk.mjs that need no browser, so they can be unit tested.

export const PRESETS = {
  phone: { width: 390, height: 844, isMobile: true, hasTouch: true },
  desktop: { width: 1440, height: 900, isMobile: false, hasTouch: false },
};

export const ROLES = new Set([
  "button", "link", "textbox", "searchbox", "checkbox", "radio", "select", "combobox", "tab", "switch",
  "menuitem", "option", "slider", "disclosure", "clickable",
]);

export function parseViewport(s) {
  const key = String(s || "").trim().toLowerCase();
  if (PRESETS[key]) return { name: key, ...PRESETS[key] };
  const m = /^(\d{2,5})x(\d{2,5})$/.exec(key);
  if (!m) throw new Error(`bad viewport "${s}": use phone, desktop or WxH such as 768x1024`);
  const width = Number(m[1]);
  const mobile = width < 600;
  return { name: key, width, height: Number(m[2]), isMobile: mobile, hasTouch: mobile };
}

function parseTarget(s) {
  let rest = String(s).trim();
  let nth = 0;
  const n = /\s*#(\d+)$/.exec(rest);
  if (n) {
    nth = Number(n[1]);
    rest = rest.slice(0, n.index);
  }
  let role = "";
  const eq = rest.indexOf("=");
  if (eq > 0 && ROLES.has(rest.slice(0, eq).trim().toLowerCase())) {
    role = rest.slice(0, eq).trim().toLowerCase();
    rest = rest.slice(eq + 1);
  }
  const name = rest.trim().replace(/^"(.*)"$/, "$1");
  if (!name) throw new Error(`"${s}" names no control: give the words a person sees on it`);
  return { role, name, nth };
}

// One action per string. Forms:
//   goto:<url or /path>   back   wait:<ms>   press:<Key>   scroll:<down|up|top|bottom|pixels>
//   click:<name>          click:<role>=<name>              click:<name> #2
//   type:<field>=<text>   select:<field>=<option>
// or an object: {"click":"Continue"} {"type":{"into":"Your name","text":"Ann"}} ...
export function parseAction(input) {
  if (input && typeof input === "object") {
    const verb = Object.keys(input)[0];
    const v = input[verb];
    if (verb === "type" || verb === "select") {
      if (!v || typeof v !== "object") throw new Error(`${verb} needs {"into": field, "${verb === "type" ? "text" : "option"}": value}`);
      const target = typeof v.into === "object" ? { role: v.into.role || "", name: v.into.name, nth: v.into.nth || 0 } : parseTarget(v.into);
      return { verb, target, value: String(verb === "type" ? v.text ?? "" : v.option ?? "") };
    }
    if (verb === "click") {
      const target = v && typeof v === "object" ? { role: v.role || "", name: String(v.name || ""), nth: v.nth || 0 } : parseTarget(v);
      if (!target.name) throw new Error("click needs a name");
      return { verb, target };
    }
    return parseAction(v === true || v === null || v === undefined ? verb : `${verb}:${v}`);
  }
  const s = String(input).trim();
  const colon = s.indexOf(":");
  const verb = (colon === -1 ? s : s.slice(0, colon)).toLowerCase();
  const arg = colon === -1 ? "" : s.slice(colon + 1);
  switch (verb) {
    case "back":
      return { verb };
    case "goto":
      if (!arg.trim()) throw new Error("goto needs a URL or a /path");
      return { verb, value: arg.trim() };
    case "wait": {
      const ms = Number(arg);
      if (!(ms >= 0)) throw new Error(`wait needs milliseconds, got "${arg}"`);
      return { verb, value: Math.min(ms, 10000) };
    }
    case "press":
      if (!arg.trim()) throw new Error("press needs a key such as Enter, Tab or Escape");
      return { verb, value: arg.trim() };
    case "scroll": {
      const a = arg.trim().toLowerCase() || "down";
      if (!["down", "up", "top", "bottom"].includes(a) && !/^-?\d+$/.test(a)) {
        throw new Error(`scroll takes down, up, top, bottom or a pixel count, got "${arg}"`);
      }
      return { verb, value: a };
    }
    case "click":
      return { verb, target: parseTarget(arg) };
    case "type":
    case "select": {
      const parts = arg.split("=");
      if (parts.length < 2) throw new Error(`${verb} needs <field>=<${verb === "type" ? "text" : "option"}>`);
      let head = parts.shift();
      if (ROLES.has(head.trim().toLowerCase()) && parts.length >= 2) head += "=" + parts.shift();
      return { verb, target: parseTarget(head), value: parts.join("=") };
    }
    default:
      throw new Error(`unknown action "${s}": use goto, click, type, press, select, scroll, back or wait`);
  }
}

const fold = (s) => String(s || "").replace(/\s+/g, " ").trim().toLowerCase();

// Pick the control a person would mean by these words. Exact name beats "starts with" beats
// "contains"; among equals, one that is on screen beats one that needs scrolling.
export function matchControl(controls, target, kind = "any") {
  const want = fold(target.name);
  let pool = controls.filter((c) => (kind === "editable" ? c.editable : kind === "select" ? c.tag === "select" : true));
  if (target.role) pool = pool.filter((c) => c.role === target.role || (target.role === "textbox" && c.editable));
  const tiers = [[], [], []];
  for (const c of pool) {
    const have = fold(c.name);
    if (!have) continue;
    if (have === want) tiers[0].push(c);
    else if (have.startsWith(want)) tiers[1].push(c);
    else if (have.includes(want)) tiers[2].push(c);
  }
  let best = tiers.find((t) => t.length) || [];
  if (!best.length) {
    const names = pool.filter((c) => c.name).slice(0, 12).map((c) => `${c.role} "${c.name}"`);
    return { error: `nothing on this screen is called "${target.name}"`, candidates: names };
  }
  if (target.nth) {
    if (target.nth > best.length) return { error: `only ${best.length} match "${target.name}", there is no #${target.nth}`, candidates: [] };
    return { index: best[target.nth - 1].i };
  }
  if (best.length > 1) {
    const onScreen = best.filter((c) => c.where === "screen");
    if (onScreen.length === 1) return { index: onScreen[0].i };
    if (onScreen.length > 1) best = onScreen;
    const same = new Set(best.map((c) => `${c.role}|${fold(c.name)}`)).size === 1;
    return {
      error: `${best.length} controls match "${target.name}"${same ? " and look the same" : ""}: add #1, #2 … or the role (role=name)`,
      candidates: best.slice(0, 8).map((c, n) => `#${n + 1} ${c.role} "${c.name}"${c.where === "screen" ? "" : ` (${c.where})`}`),
    };
  }
  return { index: best[0].i };
}

export function isLocalUrl(url) {
  try {
    const h = new URL(url).hostname.replace(/^\[|\]$/g, "").toLowerCase();
    return h === "localhost" || h.endsWith(".localhost") || h === "::1" || /^127\.\d+\.\d+\.\d+$/.test(h);
  } catch (e) {
    return false;
  }
}

// Query strings can carry tokens: keep the path, drop the values.
export function redactUrl(url) {
  try {
    const u = new URL(url);
    let hash = u.hash;
    const q = hash.indexOf("?");
    if (q !== -1) hash = hash.slice(0, q) + "?…";
    return u.origin + u.pathname + (u.search ? "?…" : "") + hash;
  } catch (e) {
    return String(url).split("?")[0];
  }
}

export function pathOf(url) {
  return String(url).replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]+/i, "") || "/";
}

function controlLine(c) {
  const bits = [];
  const s = c.state || {};
  if (s.disabled) bits.push("disabled");
  if (s.checked === true) bits.push("checked");
  if (s.checked === false) bits.push("not checked");
  if (s.pressed === true) bits.push("pressed");
  if (s.selected) bits.push("selected");
  if (s.current) bits.push("current");
  if (s.expanded === true) bits.push("open");
  if (s.expanded === false) bits.push("closed");
  if (s.required) bits.push("required");
  if (s.invalid) bits.push("marked invalid");
  if (s.external) bits.push("leaves this site");
  if (s.value !== undefined) bits.push(s.value ? `value "${s.value}"` : s.placeholder ? `empty, hint "${s.placeholder}"` : "empty");
  if (s.options) bits.push(`options: ${s.options.join(" | ")}`);
  if (c.small) bits.push("small target");
  if (c.where === "screen" && c.coveredBy) bits.push(`COVERED by ${c.coveredBy}`);
  if (c.where === "edge") bits.push(`CUT OFF by the screen edge, ${c.frac}% visible`);
  const name = c.name ? `"${c.name}"` : "(no name a person can read)";
  return `${c.role} ${name}${bits.length ? "  [" + bits.join("; ") + "]" : ""}`;
}

// Words and marks on screen that claim something a person may trip on: a touch word with a
// mouse (or a mouse word on a phone), a negative amount "left", a "nothing" over rows that
// show, rows that all say the same, a disclosure with no chevron. Leads, not findings.
const TOUCH_WORDS = /\b(tap|taps|tapped|tapping|swipe|swiping|long[- ]press|pinch)\b/i;
const MOUSE_WORDS = /\b(click|clicks|clicked|clicking|right[- ]click|double[- ]click|hover)\b/i;
const NEG_LEFT = /(?:^|[\s(])[-\u{2212}\u{2013}]\s?\p{Sc}?\s?\d[\d.,']*\s?(?:\p{Sc}|[a-z%]{1,4})?\s+(?:left|remaining|to go|available)\b/iu;
const EMPTY_CLAIM = /^(nothing\b|no (?:\S+ ){0,2}(?:yet|today|scheduled|planned|due|here|left)\b|(?:all|you're|you are) (?:clear|done|caught up)\b)/i;
export function claimNotes(v) {
  const notes = [];
  const lines = v.text || [];
  if (v.touch !== undefined) {
    const re = v.touch ? MOUSE_WORDS : TOUCH_WORDS;
    const hit = lines.find((l) => re.test(l));
    if (hit) notes.push(`says "${re.exec(hit)[0].toLowerCase()}" ${v.touch ? "on a touch screen" : "to someone with a mouse"}: "${hit.slice(0, 60)}"`);
  }
  for (const l of lines) {
    const m = NEG_LEFT.exec(l);
    if (m) notes.push(`a negative amount "left": "${m[0].trim()}"`);
  }
  if (v.rows) {
    const hit = lines.find((l) => l.length <= 48 && EMPTY_CLAIM.test(l));
    if (hit) notes.push(`says "${hit}" while ${v.rows} list row(s) show`);
  }
  for (const s of v.sameRows || []) notes.push(`every row of a list says "${s.words.join('", "')}" (${s.rows} rows): what tells them apart?`);
  for (const n of v.noChevron || []) notes.push(`opens and closes but shows no chevron: "${n}"`);
  return notes;
}

// The compact text view an agent reads instead of the page source.
export function formatView(res) {
  const out = [];
  const v = res.view;
  out.push(`== step ${res.step} · ${res.viewport.name} ${res.viewport.width}x${res.viewport.height} · ${res.headless ? "headless" : "headed"}`);
  if (res.notes && res.notes.length) for (const n of res.notes) out.push(`note: ${n}`);
  if (res.actions.length) {
    out.push("actions:");
    res.actions.forEach((a, i) => out.push(`  ${i + 1}. ${a.text} -> ${a.outcome}`));
  }
  if (res.feel.length) {
    out.push("felt (what a person would run into, not see in the source):");
    for (const f of res.feel) out.push(`  - ${f.kind}: ${f.text}`);
  }
  if (!v) return out.join("\n") + "\n";
  out.push(`screen: ${v.title || "(no title)"}${v.dialog ? "  (a dialog is open; only the dialog is listed)" : ""}`);
  const more = Math.max(0, v.pageHeight - v.scrollY - v.vh);
  out.push(`path: ${pathOf(redactUrl(v.url))}   scrolled ${v.scrollY}px, ${more}px more below`);
  if (v.headings.screen.length) out.push("headings: " + v.headings.screen.join(" · "));
  out.push("text on screen:");
  if (v.text.length) for (const l of v.text) out.push("  " + l);
  else out.push("  (none)");
  const groups = { screen: [], cutoff: [], inside: [], below: [], above: [], sideways: [] };
  for (const c of v.controls) (groups[c.where === "edge" ? "screen" : c.where] || groups.screen).push(c);
  out.push("controls on screen:");
  if (groups.screen.length) for (const c of groups.screen) out.push("  " + controlLine(c));
  else out.push("  (none)");
  if (groups.cutoff.length) {
    out.push("CUT OFF (in the page, but a person cannot see or reach them here):");
    for (const c of groups.cutoff) out.push(`  ${controlLine(c)}  [${c.frac}% visible, clipped by ${c.clippedBy}, which does not scroll]`);
  }
  if (v.clippedText.length) {
    out.push("content cut off by its own box:");
    for (const t of v.clippedText) out.push(`  "${t.text}"  [${t.hiddenPx}px hidden ${t.axis}${t.ellipsis ? ", ends in …" : ""}]`);
  }
  if (v.loading && v.loading.length) out.push(`still loading: ${v.loading.length} placeholder(s) on screen (${v.loading.join(", ")})`);
  if (v.dots && v.dots.count) out.push(`coloured dots with no words or name: ${v.dots.count} (${v.dots.colours} colour${v.dots.colours === 1 ? "" : "s"})`);
  const claims = claimNotes(v);
  if (claims.length) {
    out.push("worth a second look (what the words and marks claim):");
    for (const c of claims) out.push("  - " + c);
  }
  if (groups.inside.length) out.push("inside a scrolling area (swipe it to reach): " + groups.inside.map((c) => `${c.role} "${c.name}"`).join(", "));
  if (groups.sideways.length) out.push("off to the side (the page scrolls sideways): " + groups.sideways.map((c) => `${c.role} "${c.name}"`).join(", "));
  if (groups.above.length) out.push(`above (scrolled past): ${groups.above.length} controls`);
  if (groups.below.length || v.headings.below.length || v.below.length) {
    out.push("below the fold:");
    if (v.headings.below.length) out.push("  headings: " + v.headings.below.join(" · "));
    if (groups.below.length) out.push("  controls: " + groups.below.map((c) => `${c.role} "${c.name}"${c.state && c.state.disabled ? " (disabled)" : ""}`).join(", "));
    for (const l of v.below) out.push("  " + l);
  }
  if (res.screenshot) out.push(`screenshot: ${res.screenshot}`);
  return out.join("\n") + "\n";
}
