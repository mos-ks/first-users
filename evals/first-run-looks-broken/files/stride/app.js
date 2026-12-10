// Stride: a small running log. Hash routes, localStorage, no build step.
const app = document.getElementById("app");
const D = window.STRIDE;
const runs = () => JSON.parse(localStorage.getItem("stride.runs") || "[]");
const saveRuns = (list) => localStorage.setItem("stride.runs", JSON.stringify(list));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
let flash = "";

function weekDays() {
  const now = new Date();
  return DAYS.map((_, i) => localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) + i)));
}
const kmOn = (day) => runs().filter((r) => r.date === day).reduce((n, r) => n + r.km, 0);
const weekKm = () => weekDays().reduce((n, d) => n + kmOn(d), 0);

function today() {
  const km = weekKm();
  app.innerHTML = `<h1>Today</h1>
    <div class="card"><p><strong>Great week, you hit your goal!</strong></p>
      <p>${km} of ${D.weeklyGoalKm} km this week</p>
      <div class="week">${weekDays().map((day, i) => `<span>${DAYS[i]}<br>${kmOn(day)} km</span>`).join("")}</div></div>
    ${runs().length ? "" : "<p>Log your first run to get started.</p>"}`;
}

function runsScreen(form = null, errors = []) {
  const list = runs();
  app.innerHTML = `<h1>Runs</h1>
    <div class="row-actions"><button class="icon-add" id="add">+</button></div>
    ${flash ? `<p class="notice">${flash}</p>` : ""}
    ${form ? formHtml(form, errors) : ""}
    <h2>This week's plan</h2>
    <ul class="plan">${D.plan.map((p) => `<li><span>${esc(p.name)}</span><span class="dot ${p.effort === "green" ? "" : p.effort}"></span></li>`).join("")}</ul>
    <h2>My runs</h2>
    ${list.length ? `<ul class="runs">${list.map((r, i) => `<li>${esc(r.date)}: ${r.km} km in ${r.minutes} min <button type="button" data-remove="${i}">Remove</button></li>`).join("")}</ul>` : "<p>No runs yet.</p>"}`;
  flash = "";
  for (const b of document.querySelectorAll("[data-remove]")) {
    b.onclick = () => {
      if (!confirm("Remove this run?")) return;
      saveRuns(runs().filter((_, i) => i !== Number(b.dataset.remove)));
      flash = "Run removed.";
      runsScreen();
    };
  }
  document.getElementById("add").onclick = () => runsScreen({ km: "", minutes: "", date: localDate() });
  if (form) {
    document.getElementById("run-form").onsubmit = (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      f.km = String(f.km).replace(",", ".");
      const errs = [];
      if (!(Number(f.km) > 0)) errs.push("Enter the distance in km, for example 5.");
      if (!(Number(f.minutes) > 0)) errs.push("Enter how many minutes it took.");
      if (errs.length) return runsScreen(f, errs);
      saveRuns([{ km: Number(f.km), minutes: Number(f.minutes), date: f.date }, ...runs()]);
      flash = "Run saved.";
      runsScreen();
    };
    document.getElementById("cancel").onclick = () => runsScreen();
  }
}

function formHtml(f, errors) {
  return `<form id="run-form" class="card">
    ${errors.length ? `<ul class="errors">${errors.map((e) => `<li>${e}</li>`).join("")}</ul>` : ""}
    <label for="km">Distance (km)</label><input id="km" name="km" inputmode="decimal" value="${esc(f.km)}">
    <label for="minutes">Time (minutes)</label><input id="minutes" name="minutes" inputmode="numeric" value="${esc(f.minutes)}">
    <label for="date">Date</label><input id="date" name="date" type="date" value="${esc(f.date)}">
    <div class="form-actions"><button type="submit">Save run</button><button type="button" id="cancel">Cancel</button></div>
  </form>`;
}

async function history() {
  const list = runs();
  const km = list.reduce((n, r) => n + r.km, 0);
  const minutes = list.reduce((n, r) => n + r.minutes, 0);
  app.innerHTML = `<div class="history">
    <p class="stats">${list.length} ${list.length === 1 ? "run" : "runs"} · ${km} km · ${minutes} min</p>
    <div id="trends" aria-busy="true"><p>Loading your stats…</p><div class="skeleton"></div><div class="skeleton"></div></div>
  </div>`;
  // Trends come from the stats service, which also knows about runs from the watch.
  const res = await fetch("api/stats.json");
  const trends = await res.json();
  document.getElementById("trends").outerHTML = `<p>Best week: ${trends.bestWeekKm} km</p>`;
}

function help() {
  app.innerHTML = `<h1>Help</h1>${D.help.map((h) => `<details><summary>${esc(h.q)}</summary><p>${esc(h.a)}</p></details>`).join("")}`;
}

function route() {
  const name = (location.hash.match(/^#\/(\w+)/) || [])[1] || "today";
  for (const a of document.querySelectorAll("[data-nav]")) a.classList.toggle("current", a.dataset.nav === name);
  ({ today, runs: runsScreen, history, help }[name] || today)();
}
window.addEventListener("hashchange", route);
route();
