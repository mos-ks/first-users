// first-users: the function that runs inside the page and describes the screen the way a
// person meets it: what is readable now, which controls are reachable, which are cut off or
// covered, and what waits below the fold. It must stay self-contained (no outer references),
// because Playwright serialises it into the page.

export function probe(opts) {
  const textLimit = (opts && opts.textLimit) || 1500;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const INF = [-1e7, -1e7, 1e7, 1e7];
  const norm = (s) => String(s || "").replace(/\s+/g, " ").trim();
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
  const inter = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
  const area = (r) => (r[2] > r[0] && r[3] > r[1] ? (r[2] - r[0]) * (r[3] - r[1]) : 0);
  const boxOf = (el) => {
    const b = el.getBoundingClientRect();
    return [b.left, b.top, b.right, b.bottom];
  };
  const styles = new Map();
  const cs = (el) => {
    let s = styles.get(el);
    if (!s) styles.set(el, (s = getComputedStyle(el)));
    return s;
  };
  const shown = (el) => {
    if (el.checkVisibility) {
      try {
        return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      } catch (e) {
        return el.checkVisibility();
      }
    }
    const s = cs(el);
    return s.display !== "none" && s.visibility !== "hidden" && Number(s.opacity) > 0;
  };

  const describe = (el) => {
    if (!el) return "nothing";
    const host = el.closest("nav,header,footer,dialog,aside,[role=dialog],[role=navigation],[role=banner]") || el;
    const tag = host.tagName.toLowerCase();
    const label = norm(host.getAttribute("aria-label")) || cut(norm(host.innerText), 40);
    return label ? `<${tag}> "${label}"` : `<${tag}>`;
  };

  // Clip that applies to the children of p: hard = overflow hidden/clip (a person cannot
  // scroll it), soft = every overflow box including scrollable ones (what shows right now).
  const clips = new Map();
  const chainClip = (p) => {
    if (!p || p === document.documentElement || p === document.body) return { hard: INF, soft: INF, by: null };
    const memo = clips.get(p);
    if (memo) return memo;
    const s = cs(p);
    const base = s.position === "fixed" ? { hard: INF, soft: INF, by: null } : chainClip(p.parentElement);
    let hard = base.hard;
    let soft = base.soft;
    let by = base.by;
    const ox = s.overflowX;
    const oy = s.overflowY;
    if (ox !== "visible" || oy !== "visible") {
      const b = p.getBoundingClientRect();
      const x1 = b.left + p.clientLeft;
      const y1 = b.top + p.clientTop;
      const own = [x1, y1, x1 + p.clientWidth, y1 + p.clientHeight];
      const hx = ox === "hidden" || ox === "clip";
      const hy = oy === "hidden" || oy === "clip";
      const softBox = [ox !== "visible" ? own[0] : INF[0], oy !== "visible" ? own[1] : INF[1],
        ox !== "visible" ? own[2] : INF[2], oy !== "visible" ? own[3] : INF[3]];
      soft = inter(soft, softBox);
      if (hx || hy) {
        const hardBox = [hx ? own[0] : INF[0], hy ? own[1] : INF[1], hx ? own[2] : INF[2], hy ? own[3] : INF[3]];
        const next = inter(hard, hardBox);
        if (next.some((v, i) => v !== hard[i])) by = p;
        hard = next;
      }
    }
    const out = { hard, soft, by };
    clips.set(p, out);
    return out;
  };
  const clipFor = (el) => (cs(el).position === "fixed" ? { hard: INF, soft: INF, by: null } : chainClip(el.parentElement));

  const modal = [...document.querySelectorAll("dialog[open],[aria-modal='true']")].find(shown);
  const root = modal || document.body;
  const view = [0, 0, vw, vh];
  const pageScrollsSideways = document.documentElement.scrollWidth > vw + 1;

  // ---- controls ---------------------------------------------------------------------
  const SEL =
    "a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=tab]," +
    "[role=checkbox],[role=radio],[role=switch],[role=menuitem],[role=option],[role=combobox],[role=textbox]," +
    "[role=slider],[contenteditable=''],[contenteditable=true],[onclick],[tabindex]:not([tabindex^='-'])";
  const all = [...root.querySelectorAll("*")].slice(0, 8000);
  const found = [];
  for (const el of all) {
    if (el.matches(SEL)) found.push(el);
    else if (!el.closest(SEL) && cs(el).cursor === "pointer" && el.parentElement && cs(el.parentElement).cursor !== "pointer") {
      found.push(el);
    }
  }

  const roleOf = (el) => {
    const r = el.getAttribute("role");
    if (r) return r;
    const tag = el.tagName.toLowerCase();
    if (tag === "a") return "link";
    if (tag === "button") return "button";
    if (tag === "select") return "select";
    if (tag === "textarea") return "textbox";
    if (tag === "summary") return "disclosure";
    if (tag === "input") {
      const t = (el.getAttribute("type") || "text").toLowerCase();
      if (t === "checkbox" || t === "radio") return t;
      if (t === "submit" || t === "button" || t === "reset" || t === "image") return "button";
      if (t === "range") return "slider";
      if (t === "search") return "searchbox";
      return "textbox";
    }
    if (el.isContentEditable) return "textbox";
    return "clickable";
  };

  const nameOf = (el) => {
    const ids = el.getAttribute("aria-labelledby");
    if (ids) {
      const t = norm(ids.split(/\s+/).map((id) => (document.getElementById(id) || {}).innerText || "").join(" "));
      if (t) return t;
    }
    const aria = norm(el.getAttribute("aria-label"));
    if (aria) return aria;
    const tag = el.tagName.toLowerCase();
    if (tag === "input" || tag === "select" || tag === "textarea") {
      const type = (el.getAttribute("type") || "").toLowerCase();
      if (tag === "input" && (type === "submit" || type === "button" || type === "reset")) return norm(el.value) || type;
      if (el.labels && el.labels.length) {
        const t = norm([...el.labels].map((l) => {
          const c = l.cloneNode(true);
          c.querySelectorAll("input,select,textarea").forEach((x) => x.remove());
          return c.textContent;
        }).join(" "));
        if (t) return t;
      }
      const ph = norm(el.getAttribute("placeholder"));
      if (ph) return ph;
      const title = norm(el.getAttribute("title"));
      if (title) return title;
      return el.getAttribute("name") ? `(no visible label; name=${el.getAttribute("name")})` : "";
    }
    const text = norm(el.innerText);
    if (text) return text;
    const img = el.querySelector("img[alt]");
    if (img && norm(img.alt)) return norm(img.alt);
    const svgTitle = el.querySelector("svg title");
    if (svgTitle && norm(svgTitle.textContent)) return norm(svgTitle.textContent);
    return norm(el.getAttribute("title"));
  };

  const controls = [];
  const els = [];
  for (const el of found) {
    if (!shown(el)) continue;
    const r = boxOf(el);
    const A = area(r);
    if (r[2] - r[0] < 3 || r[3] - r[1] < 3) continue;
    const clip = clipFor(el);
    const hardVis = inter(r, clip.hard);
    const hf = area(hardVis) / A;
    let where = "screen";
    let clippedBy = "";
    let frac = 1;
    if (hf < 0.5) {
      const host = clip.by;
      const hb = host ? host.getBoundingClientRect() : null;
      if (!hb || hb.width < 20 || hb.height < 20) continue; // a collapsed panel, not a cut-off control
      where = "cutoff";
      clippedBy = describe(host);
      frac = hf;
    } else {
      const softVis = inter(hardVis, clip.soft);
      const cur = inter(softVis, view);
      frac = area(cur) / A;
      if (frac < 0.5) {
        if (area(softVis) / A < 0.5) where = "inside";
        else if (r[2] <= 0 || r[0] >= vw) {
          if (!pageScrollsSideways) continue; // parked off-screen (a closed drawer)
          where = "sideways";
        } else if ((r[0] < 0 || r[2] > vw) && r[1] < vh && r[3] > 0 && !pageScrollsSideways) where = "edge";
        else if (r[1] >= vh || r[3] > vh) where = "below";
        else if (r[3] <= 0 || r[1] < 0) where = "above";
        else where = "below";
      }
    }
    let coveredBy = "";
    let point = { x: (r[0] + r[2]) / 2, y: (r[1] + r[3]) / 2 };
    if (where === "screen") {
      const cur = inter(inter(hardVis, clip.soft), view);
      const w = cur[2] - cur[0];
      const h = cur[3] - cur[1];
      const pts = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]].map(([fx, fy]) => ({
        x: cur[0] + w * fx, y: cur[1] + h * fy,
      }));
      const hitOk = (p) => {
        const hit = document.elementFromPoint(p.x, p.y);
        if (!hit) return false;
        if (el.contains(hit) || hit.contains(el)) return true;
        const lab = hit.closest("label");
        return !!(lab && lab.control === el);
      };
      const oks = pts.map(hitOk);
      const good = oks.filter(Boolean).length;
      if (!oks[0] && good <= 1) {
        coveredBy = describe(document.elementFromPoint(pts[0].x, pts[0].y));
      }
      point = pts[oks.indexOf(true) === -1 ? 0 : oks.indexOf(true)];
    }
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute("type") || "").toLowerCase();
    const role = roleOf(el);
    const state = {};
    if (el.disabled || el.getAttribute("aria-disabled") === "true" || el.closest("fieldset[disabled]")) state.disabled = true;
    if (tag === "input" && (type === "checkbox" || type === "radio")) state.checked = el.checked;
    else if (el.getAttribute("aria-checked")) state.checked = el.getAttribute("aria-checked") === "true";
    if (el.getAttribute("aria-pressed")) state.pressed = el.getAttribute("aria-pressed") === "true";
    if (el.getAttribute("aria-selected") === "true") state.selected = true;
    if (el.getAttribute("aria-current") && el.getAttribute("aria-current") !== "false") state.current = true;
    if (el.getAttribute("aria-expanded")) state.expanded = el.getAttribute("aria-expanded") === "true";
    if (tag === "summary" && el.parentElement && el.parentElement.tagName === "DETAILS") state.expanded = el.parentElement.open;
    if (el.required || el.getAttribute("aria-required") === "true") state.required = true;
    if (el.getAttribute("aria-invalid") === "true") state.invalid = true;
    const editable = (tag === "input" && !["checkbox", "radio", "submit", "button", "reset", "image", "range", "file", "color"].includes(type)) ||
      tag === "textarea" || el.isContentEditable || role === "textbox" || role === "searchbox";
    if (tag === "select") {
      const sel = el.selectedOptions && el.selectedOptions[0];
      state.value = sel ? norm(sel.textContent) : "";
      state.options = [...el.options].slice(0, 12).map((o) => norm(o.textContent));
    } else if (editable) {
      const v = "value" in el ? String(el.value || "") : norm(el.innerText);
      state.value = type === "password" ? "•".repeat(Math.min(v.length, 8)) : cut(v, 60);
      const ph = norm(el.getAttribute("placeholder"));
      if (!v && ph) state.placeholder = cut(ph, 60);
    }
    if (tag === "a" && el.origin && el.origin !== location.origin && /^https?:/.test(el.href)) state.external = true;
    const samePage = tag === "a" && el.href === location.href;
    const submits = !!el.form && ((tag === "button" && (type === "" || type === "submit")) || (tag === "input" && (type === "submit" || type === "image")));
    controls.push({
      i: controls.length, role, name: cut(nameOf(el), 80), tag, state, where, frac: Math.round(frac * 100),
      clippedBy, coveredBy, point, editable, submits, samePage, small: r[2] - r[0] < 24 || r[3] - r[1] < 24,
    });
    els.push(el);
  }
  window.__fu = window.__fu || { m: 0 };
  window.__fu.els = els;

  // ---- text -------------------------------------------------------------------------
  const blocks = new Map();
  const blockOf = (el) => {
    let b = blocks.get(el);
    if (b) return b;
    b = el;
    while (b.parentElement && /^(inline|contents)/.test(cs(b).display)) b = b.parentElement;
    blocks.set(el, b);
    return b;
  };
  const SKIP = "script,style,noscript,template,button,select,option,textarea,[role=button],[role=tab]";
  const lines = { screen: [], below: [] };
  const last = { screen: null, below: null };
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let count = 0;
  for (let n = walker.nextNode(); n && count < 6000; n = walker.nextNode()) {
    const t = norm(n.textContent);
    if (!t) continue;
    const p = n.parentElement;
    if (!p || p.closest(SKIP) || !shown(p)) continue;
    count++;
    range.selectNodeContents(n);
    const b = range.getBoundingClientRect();
    if (b.width < 1 || b.height < 1) continue;
    const r = [b.left, b.top, b.right, b.bottom];
    const clip = chainClip(p);
    if (!area(inter(r, clip.hard))) continue;
    const cur = inter(inter(inter(r, clip.hard), clip.soft), view);
    const key = area(cur) ? "screen" : r[1] >= vh ? "below" : null;
    if (!key) continue;
    const block = blockOf(p);
    if (last[key] === block) lines[key][lines[key].length - 1] += " " + t;
    else lines[key].push(t);
    last[key] = block;
  }
  const limit = (arr, n) => {
    const out = [];
    let used = 0;
    for (const l of arr) {
      if (used + l.length > n) {
        out.push(cut(l, Math.max(20, n - used)));
        out.push(`(… ${arr.length - out.length} more lines not shown)`);
        break;
      }
      out.push(l);
      used += l.length;
    }
    return out;
  };

  const headings = { screen: [], below: [] };
  for (const h of root.querySelectorAll("h1,h2,h3,h4,h5,h6,[role=heading]")) {
    if (!shown(h)) continue;
    const t = norm(h.innerText);
    if (!t) continue;
    const r = boxOf(h);
    if (!area(inter(r, chainClip(h).hard))) continue;
    const level = h.getAttribute("aria-level") || (/^H\d$/.test(h.tagName) ? h.tagName[1] : "2");
    if (area(inter(r, view))) headings.screen.push(`h${level} ${cut(t, 80)}`);
    else if (r[1] >= vh) headings.below.push(cut(t, 60));
  }

  // ---- text or content cut off by its own box -----------------------------------------
  const clippedText = [];
  const reported = [];
  for (const el of all) {
    const s = cs(el);
    const hx = (s.overflowX === "hidden" || s.overflowX === "clip") && el.scrollWidth - el.clientWidth > 2;
    const hy = (s.overflowY === "hidden" || s.overflowY === "clip") && el.clientHeight > 0 && el.scrollHeight - el.clientHeight > 2;
    if (!hx && !hy) continue;
    if (!shown(el) || el.clientWidth < 20 || el.clientHeight < 8) continue;
    if (!area(inter(boxOf(el), view))) continue;
    const t = norm(el.innerText);
    if (!t || t.length > 600) continue;
    if (reported.some((r) => r.contains(el))) continue;
    reported.push(el);
    clippedText.push({
      text: cut(t, 70),
      hiddenPx: hx ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight,
      axis: hx ? "sideways" : "downwards",
      ellipsis: s.textOverflow === "ellipsis",
    });
  }

  // ---- marks a person has to read meaning into: loading placeholders, coloured dots --------
  const loading = [];
  const loadingEls = [];
  const dotColours = [];
  const LOADING = "[aria-busy=true],[class*=skeleton i],[class*=shimmer i],[class*=spinner i],[role=progressbar]:not([aria-valuenow])";
  for (const el of all) {
    if (!shown(el)) continue;
    const r = boxOf(el);
    if (!area(inter(inter(r, chainClip(el).hard), view))) continue;
    if (el.matches(LOADING)) {
      if (loadingEls.some((p) => p.contains(el))) continue;
      loadingEls.push(el);
      const cls = [...el.classList].slice(0, 1);
      loading.push(el.tagName.toLowerCase() + (cls.length ? "." + cls[0] : el.hasAttribute("aria-busy") ? "[aria-busy]" : ""));
      continue;
    }
    const w = r[2] - r[0];
    const h = r[3] - r[1];
    if (w < 4 || w > 16 || Math.abs(w - h) > 2 || el.children.length || norm(el.innerText)) continue;
    if (el.getAttribute("aria-label") || el.getAttribute("title") || el.matches(SEL)) continue;
    const s = cs(el);
    const rad = s.borderTopLeftRadius;
    const round = /%/.test(rad) ? parseFloat(rad) >= 40 : parseFloat(rad) >= w * 0.4;
    if (round && !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(s.backgroundColor)) dotColours.push(s.backgroundColor);
  }

  // ---- what the rows and disclosures claim: rows that all say the same, a disclosure ------
  // ---- with no chevron, how many list rows show (for a "nothing" that is false) ------------
  const touch = navigator.maxTouchPoints > 0 || matchMedia("(pointer: coarse)").matches;
  const CHEVRON = /[›‹⌄⌃˅˄▾▸▴◂▼▲▶►❯❮⌵]/;
  const pseudoMark = (n) => ["::before", "::after"].some((ps) => {
    const s = getComputedStyle(n, ps);
    if (!s.content || /^(none|normal)$/.test(s.content) || s.display === "none") return false;
    return !/^(""|'')$/.test(s.content) || (parseFloat(s.width) > 0 && (parseFloat(s.borderRightWidth) > 0 || s.backgroundImage !== "none"));
  });
  const noChevron = [];
  for (const el of root.querySelectorAll("[aria-expanded],summary")) {
    if (!shown(el) || !area(inter(boxOf(el), view))) continue;
    const marker = el.tagName === "SUMMARY" && cs(el).display === "list-item" && cs(el).listStyleType !== "none";
    const kids = [...el.querySelectorAll("*")];
    const chevron = marker || CHEVRON.test(el.innerText || "") || pseudoMark(el) || kids.some((k) => shown(k) && (pseudoMark(k) ||
      (k.matches("svg,img,i,[class*=chevron i],[class*=caret i],[class*=arrow i],[data-icon]") && area(boxOf(k)) >= 16)));
    if (!chevron) noChevron.push(cut(norm(el.innerText) || norm(el.getAttribute("aria-label")) || "(no name)", 40));
  }
  const rowTexts = (row) => {
    const out = new Set();
    const w = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const t = norm(n.textContent).toLowerCase();
      const ctl = n.parentElement && n.parentElement.closest(SKIP + ",a");
      // a button inside the row is left out; a button that is the whole row is the row
      const inner = ctl && row.contains(ctl) && ctl.getBoundingClientRect().width < 0.8 * row.getBoundingClientRect().width;
      if (t && !/^[\d\s.,:%+\-]+$/.test(t) && n.parentElement && !inner && !(ctl && !row.contains(ctl))) out.add(t);
    }
    return out;
  };
  let rowCount = 0;
  const sameRows = [];
  const byList = new Map();
  for (const row of root.querySelectorAll("li,tr,[role=listitem],[role=row]")) {
    if (!shown(row) || !norm(row.innerText) || !area(inter(inter(boxOf(row), chainClip(row).hard), view))) continue;
    rowCount++;
    if (!byList.has(row.parentElement)) byList.set(row.parentElement, []);
    byList.get(row.parentElement).push(row);
  }
  for (const rowsOf of byList.values()) {
    if (rowsOf.length < 2) continue;
    const sets = rowsOf.map(rowTexts);
    const common = [...sets[0]].filter((t) => sets.every((s) => s.has(t)));
    if (common.length) sameRows.push({ words: common.slice(0, 2), rows: rowsOf.length });
  }

  // ---- a cheap signature of what the person has entered ----------------------------------
  let sig = `${Math.round(window.scrollX)},${Math.round(window.scrollY)}|`;
  for (const f of document.querySelectorAll("input,select,textarea")) {
    const v = String(f.value || "");
    let h = 0;
    for (let i = 0; i < v.length; i++) h = (h * 31 + v.charCodeAt(i)) | 0;
    sig += `${f.checked ? 1 : 0}:${v.length}:${h};`;
  }
  const active = document.activeElement;

  return {
    title: document.title,
    url: location.href,
    vw, vh,
    scrollY: Math.round(window.scrollY),
    pageHeight: Math.round(document.documentElement.scrollHeight),
    dialog: !!modal,
    headings,
    text: limit(lines.screen, textLimit),
    below: limit(lines.below, Math.round(textLimit / 3)),
    controls,
    clippedText: clippedText.slice(0, 12),
    loading: loading.slice(0, 8),
    dots: { count: dotColours.length, colours: new Set(dotColours).size },
    touch,
    rows: rowCount,
    sameRows: sameRows.slice(0, 4),
    noChevron: noChevron.slice(0, 6),
    sig,
    mutations: window.__fu.m || 0,
    focusInForm: !!(active && active.form),
  };
}

// Counts DOM changes so a click that changes nothing can be told from one that does.
export function initScript() {
  if (window.__fu) return;
  const s = (window.__fu = { m: 0, els: [] });
  try {
    new MutationObserver((list) => { s.m += list.length; }).observe(document, {
      subtree: true, childList: true, attributes: true, characterData: true,
    });
  } catch (e) { /* a page without a document yet; the next navigation installs it */ }
}
