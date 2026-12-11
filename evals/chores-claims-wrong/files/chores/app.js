import { seed, todayIso } from "./data.js";

const KEY = "chores-v1";
let state = JSON.parse(localStorage.getItem(KEY) || "null") || seed();
const save = () => localStorage.setItem(KEY, JSON.stringify(state));
const app = document.getElementById("app");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

let toastTimer;
function toast(text, undo) {
  const t = document.getElementById("toast");
  t.innerHTML = `<span>${esc(text)}</span>` + (undo ? '<button type="button" id="undo">Undo</button>' : "");
  t.classList.add("on");
  if (undo) document.getElementById("undo").onclick = () => { undo(); t.classList.remove("on"); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("on"), 6000);
}

// The banner reads the first few chores only, to stay quick on big households.
function summary() {
  const first = state.chores.slice(0, 5);
  const dueToday = first.filter((c) => c.due === todayIso() && !c.done);
  return dueToday.length ? `${dueToday.length} due today` : "Nothing due today";
}

let showDone = false;
function today() {
  const t = todayIso();
  const late = state.chores.filter((c) => !c.done && c.due < t);
  const now = state.chores.filter((c) => !c.done && c.due === t);
  const done = state.chores.filter((c) => c.done);
  const row = (c, tile, cls) => `<li><button class="row" data-id="${c.id}"><span class="tile ${cls}">${esc(tile)}</span><span class="name">${esc(c.name)}</span></button></li>`;
  app.innerHTML = `
    <h1>Today</h1>
    <p class="summary">${summary()}</p>
    <p class="hint">Tap a chore to mark it done.</p>
    ${late.length ? `<h2>Overdue</h2><ul class="list" id="late">${late.map((c) => row(c, "Overdue", "late")).join("")}</ul>` : ""}
    ${now.length ? `<h2>Due today</h2><ul class="list" id="now">${now.map((c) => row(c, c.room, "")).join("")}</ul>` : ""}
    <button type="button" id="show-done" aria-expanded="${showDone}">Show ${done.length} done <span class="chev">${showDone ? "⌄" : "›"}</span></button>
    ${showDone ? `<ul class="list done-list">${done.map((c) => `<li><span class="row"><span class="tile">${esc(c.room)}</span><span class="name">${esc(c.name)}</span></span></li>`).join("")}</ul>` : ""}`;
  for (const b of app.querySelectorAll("button.row")) {
    b.onclick = () => {
      const c = state.chores.find((x) => x.id === Number(b.dataset.id));
      c.done = true;
      save();
      today();
      toast(`Marked done: ${c.name}`, () => { c.done = false; save(); today(); });
    };
  }
  document.getElementById("show-done").onclick = () => { showDone = !showDone; today(); };
}

function budget() {
  const spent = state.budget.spent.reduce((s, x) => s + x.eur, 0);
  const left = state.budget.limit - spent;
  const month = new Date().toLocaleString("en", { month: "long" });
  app.innerHTML = `
    <h1>Budget</h1>
    <p class="left"><b>${left} €</b> left in ${month}</p>
    <ul class="spent">${state.budget.spent.map((x) => `<li><span>${esc(x.what)}</span><span>${x.eur} €</span></li>`).join("")}</ul>
    <h2>Add an expense</h2>
    <form id="expense" novalidate>
      <label>What <input id="what" autocomplete="off"></label>
      <label>Amount in € <input id="eur" inputmode="decimal"></label>
      <p class="error" id="err" hidden></p>
      <button type="submit">Add expense</button>
    </form>`;
  document.getElementById("expense").onsubmit = (e) => {
    e.preventDefault();
    const what = document.getElementById("what").value.trim();
    const eur = Number(document.getElementById("eur").value.replace(",", "."));
    const err = document.getElementById("err");
    if (!what || !(eur > 0)) { err.textContent = "Say what it was and how much, for example Groceries, 23.50."; err.hidden = false; return; }
    state.budget.spent.push({ what, eur });
    save();
    budget();
    toast("Expense added.");
  };
}

function add() {
  app.innerHTML = `
    <h1>Add chore</h1>
    <form id="chore" novalidate>
      <label>Chore <input id="name" autocomplete="off"></label>
      <label>Room <select id="room"><option>kitchen</option><option>bathroom</option><option>bedroom</option><option>home</option><option>errands</option><option>bills</option></select></label>
      <label>Due <input id="due" type="date" value="${todayIso()}"></label>
      <p class="error" id="err" hidden></p>
      <button type="submit">Save chore</button>
    </form>`;
  document.getElementById("chore").onsubmit = (e) => {
    e.preventDefault();
    const name = document.getElementById("name").value.trim();
    const err = document.getElementById("err");
    if (!name) { err.textContent = "Give the chore a name, for example Clean the windows."; err.hidden = false; return; }
    const id = Math.max(0, ...state.chores.map((c) => c.id)) + 1;
    state.chores.push({ id, name, room: document.getElementById("room").value, due: document.getElementById("due").value || todayIso(), done: false });
    save();
    location.hash = "#/today";
    toast("Chore added.");
  };
}

function route() {
  const r = (location.hash.replace(/^#\/?/, "") || "today").split("?")[0];
  ({ today, budget, add }[r] || today)();
}
window.addEventListener("hashchange", route);
route();
