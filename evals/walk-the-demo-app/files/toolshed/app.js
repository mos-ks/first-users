(function () {
  'use strict';

  var CATEGORIES = window.SHED_CATEGORIES;
  var SLOTS = window.SHED_SLOTS;
  var view = document.getElementById('view');

  // ---------- storage ----------

  var store = {
    get: function (key, fallback) {
      try {
        var raw = localStorage.getItem('shedshare.' + key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) {
        return fallback;
      }
    },
    set: function (key, value) {
      localStorage.setItem('shedshare.' + key, JSON.stringify(value));
    }
  };

  function allTools() {
    return window.SHED_TOOLS.concat(store.get('myTools', []));
  }

  function findTool(id) {
    return allTools().filter(function (t) { return String(t.id) === String(id); })[0] || null;
  }

  function catName(id) {
    var c = CATEGORIES.filter(function (x) { return x.id === id; })[0];
    return c ? c.name : 'Other';
  }

  // ---------- small helpers ----------

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  var ART = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M14.5 5.5a4 4 0 0 0-5.2 5.2L3.5 16.5a1.8 1.8 0 0 0 0 2.5l1.5 1.5a1.8 1.8 0 0 0 2.5 0l5.8-5.8a4 4 0 0 0 5.2-5.2l-2.6 2.6-2.4-.6-.6-2.4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  var TICK = '<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function dayOptions() {
    var out = [];
    var now = new Date();
    for (var i = 0; i < 7; i++) {
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      var label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow'
        : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
      out.push({ index: i, label: label });
    }
    return out;
  }

  function parseRoute() {
    var hash = location.hash.replace(/^#/, '') || '/';
    var parts = hash.split('?');
    var query = {};
    (parts[1] || '').split('&').forEach(function (pair) {
      if (!pair) return;
      var kv = pair.split('=');
      query[decodeURIComponent(kv[0])] = decodeURIComponent((kv[1] || '').replace(/\+/g, ' '));
    });
    return { segments: parts[0].split('/').filter(Boolean), query: query };
  }

  // ---------- view state that lives only while the page is open ----------

  var ui = {
    browse: { q: '', cat: '', onlyAvailable: false },
    askError: '',
    lendErrors: [],
    flash: ''
  };

  var draft = null; // the booking being made

  function newDraft(toolId) {
    var profile = store.get('profile', null);
    return {
      toolId: toolId, step: 1, day: null, slot: null, length: '1 day',
      name: profile ? profile.name : '', phone: profile ? profile.phone : '', note: '',
      error: '', failed: false
    };
  }

  // ---------- pieces ----------

  function toolCard(t) {
    var status = t.onLoanUntil
      ? '<span class="tag out">On loan until ' + esc(t.onLoanUntil) + '</span>'
      : '<span class="tag ok">Available</span>';
    return '<a class="tool-card" href="#/tool/' + t.id + '">' +
      '<div class="art cat-' + esc(t.cat) + '">' + ART + '</div>' +
      '<div class="body"><h3>' + esc(t.name) + '</h3><p>' + esc(t.blurb) + '</p>' + status + '</div></a>';
  }

  // ---------- screens ----------

  function homeScreen() {
    var popular = allTools().filter(function (t) { return t.popular; });
    return {
      title: 'Shedshare',
      nav: 'home',
      html:
        '<section class="hero">' +
          '<h1>Borrow it from a neighbour</h1>' +
          '<p>Drills, ladders, steamers and more, lent by people on your street. Free to borrow, a short walk away.</p>' +
          '<form data-form="home-search" role="search">' +
            '<input type="search" name="q" aria-label="Search for a tool" placeholder="What do you need? Try ladder">' +
            '<button class="btn" type="submit">Search</button>' +
          '</form>' +
          '<a class="browse-all" href="#/tools">Browse all tools</a>' +
        '</section>' +
        '<h2>Popular this week</h2>' +
        '<div class="grid">' + popular.map(toolCard).join('') + '</div>' +
        '<h2>How it works</h2>' +
        '<ol class="steps">' +
          '<li><strong>Find a tool</strong>Search or browse what your neighbours lend.</li>' +
          '<li><strong>Pick a pickup time</strong>Choose a day and a two-hour window that suits you.</li>' +
          '<li><strong>Bring it back clean</strong>Return it on time, in the state you got it.</li>' +
        '</ol>' +
        '<p class="quiet" style="margin-top:20px">Got tools gathering dust? List them on the Lend a tool page and help a neighbour out.</p>'
    };
  }

  var appliedQuery = null;

  function matchingTools() {
    var b = ui.browse;
    var q = b.q.trim().toLowerCase();
    return allTools().filter(function (t) {
      if (b.cat && t.cat !== b.cat) return false;
      if (b.onlyAvailable && t.onLoanUntil) return false;
      if (!q) return true;
      return (t.name + ' ' + t.blurb + ' ' + catName(t.cat)).toLowerCase().indexOf(q) !== -1;
    });
  }

  function resultsHtml() {
    var list = matchingTools();
    if (!list.length) {
      return '<div class="card empty"><p><strong>No tools match that yet.</strong></p>' +
        '<p class="quiet">Try a shorter word, or clear the search to see everything.</p>' +
        '<button class="btn" data-action="clear-search">Clear search</button></div>';
    }
    return '<p class="quiet" aria-live="polite">' + list.length + (list.length === 1 ? ' tool' : ' tools') + '</p>' +
      '<div class="grid">' + list.map(toolCard).join('') + '</div>';
  }

  function browseScreen(route) {
    if (route.query.q !== undefined && appliedQuery !== location.hash) {
      ui.browse.q = route.query.q; // a search from the home page, applied once
      appliedQuery = location.hash;
    }
    var b = ui.browse;
    var chips = [{ id: '', name: 'All' }].concat(CATEGORIES).map(function (c) {
      return '<button class="chip" data-action="pick-cat" data-cat="' + c.id + '" aria-pressed="' + (b.cat === c.id) + '">' + esc(c.name) + '</button>';
    }).join('');
    return {
      title: 'Browse tools · Shedshare',
      nav: 'tools',
      html:
        '<h1>Browse tools</h1>' +
        '<div class="filters">' +
          '<div><label for="browse-q">Search</label>' +
          '<input id="browse-q" type="search" data-bind="browse-q" value="' + esc(b.q) + '" placeholder="drill, ladder, steamer"></div>' +
          '<div class="chips" role="group" aria-label="Category">' + chips + '</div>' +
          '<label class="check"><input type="checkbox" data-bind="only-available"' + (b.onlyAvailable ? ' checked' : '') + '> Only show tools I can borrow now</label>' +
        '</div>' +
        '<div id="results">' + resultsHtml() + '</div>'
    };
  }

  function toolScreen(route) {
    var t = findTool(route.segments[1]);
    if (!t) return notFound();
    var saved = store.get('saved', []).indexOf(t.id) !== -1;
    var borrow = t.onLoanUntil
      ? '<button class="btn primary" disabled>Borrow this</button><p class="hint">On loan right now. Back on ' + esc(t.onLoanUntil) + '.</p>'
      : '<a class="btn primary" href="#/borrow/' + t.id + '">Borrow this</a>';
    var flash = ui.flash ? '<p class="notice" role="status">' + esc(ui.flash) + '</p>' : '';
    ui.flash = '';
    return {
      title: t.name + ' · Shedshare',
      nav: 'tools',
      html:
        '<a class="back" href="#/tools">Back to all tools</a>' + flash +
        '<article class="tool">' +
          '<div class="art cat-' + esc(t.cat) + '">' + ART + '</div>' +
          '<div>' +
            '<h1>' + esc(t.name) + '</h1>' +
            '<p class="quiet">' + esc(catName(t.cat)) + ' · lent by ' + esc(t.owner) + ' on ' + esc(t.street.replace(/^\d+\s+/, '')) + '</p>' +
            '<p>' + esc(t.description) + '</p>' +
            '<h2>Good to know</h2>' +
            '<ul><li>Deposit: ' + esc(t.deposit) + '</li><li>Pickup: ' + esc(t.pickup) + '</li></ul>' +
            '<div class="actions">' + borrow +
              '<button class="btn" data-action="save-tool" data-id="' + t.id + '" aria-pressed="' + saved + '">' + (saved ? 'Saved for later' : 'Save for later') + '</button>' +
            '</div>' +
          '</div>' +
        '</article>' +
        '<section class="ask">' +
          '<h2>Ask ' + esc(t.owner) + ' a question</h2>' +
          '<form data-form="ask" data-id="' + t.id + '">' +
            '<label for="ask-text">Your question</label>' +
            '<textarea id="ask-text" name="text" placeholder="Does it come with spare blades?"></textarea>' +
            (ui.askError ? '<p class="field-error" role="alert">' + esc(ui.askError) + '</p>' : '') +
            '<button class="btn" type="submit">Send</button>' +
          '</form>' +
        '</section>'
    };
  }

  function borrowScreen(route) {
    var t = findTool(route.segments[1]);
    if (!t || t.onLoanUntil) return notFound();
    if (!draft || String(draft.toolId) !== String(t.id)) draft = newDraft(t.id);
    var d = draft;
    var days = dayOptions();
    var stepper = '<ol class="stepper">' + ['Pickup time', 'Your details', 'Check and confirm'].map(function (name, i) {
      return '<li' + (d.step === i + 1 ? ' aria-current="step"' : '') + '>' + (i + 1) + '. ' + name + '</li>';
    }).join('') + '</ol>';
    var error = d.error ? '<p class="field-error" role="alert">' + esc(d.error) + '</p>' : '';
    var body;

    if (d.step === 1) {
      body =
        '<h2>Which day?</h2>' +
        '<div class="days" role="group" aria-label="Day">' + days.map(function (day) {
          return '<button class="chip" data-action="pick-day" data-day="' + day.index + '" aria-pressed="' + (d.day === day.index) + '">' + esc(day.label) + '</button>';
        }).join('') + '</div>' +
        '<h2>What time can you pick it up?</h2>' +
        '<div class="slots" role="group" aria-label="Pickup time">' + SLOTS.map(function (s, i) {
          return '<button class="chip" data-action="pick-slot" data-slot="' + i + '" aria-pressed="' + (d.slot === i) + '">' + s + '</button>';
        }).join('') + '</div>' +
        '<div class="field narrow"><label for="length">How long do you need it?</label>' +
        '<select id="length" data-bind="length">' + ['1 day', '2 days', '3 days'].map(function (l) {
          return '<option' + (d.length === l ? ' selected' : '') + '>' + l + '</option>';
        }).join('') + '</select></div>' +
        error +
        '<div class="actions"><button class="btn primary" data-action="step-next">Continue</button></div>';
    } else if (d.step === 2) {
      body =
        '<div class="narrow">' +
        '<div class="field"><label for="b-name">Your name</label>' +
        '<input id="b-name" type="text" data-bind="name" autocomplete="name" value="' + esc(d.name) + '"></div>' +
        '<div class="field"><label for="b-phone">Mobile number</label>' +
        '<input id="b-phone" type="tel" data-bind="phone" autocomplete="tel" value="' + esc(d.phone) + '">' +
        '<p class="hint">Only ' + esc(t.owner) + ' sees this, in case plans change.</p></div>' +
        '<div class="field"><label for="b-note">Note for ' + esc(t.owner) + ' (optional)</label>' +
        '<textarea id="b-note" data-bind="note">' + esc(d.note) + '</textarea></div>' +
        error +
        '<div class="actions"><button class="btn" data-action="step-back">Back</button>' +
        '<button class="btn primary" data-action="step-next">Continue</button></div>' +
        '</div>';
    } else {
      var summary =
        '<dl class="summary card">' +
          '<dt>Tool</dt><dd>' + esc(t.name) + '</dd>' +
          '<dt>Pickup</dt><dd>' + esc(days[d.day].label) + ', ' + SLOTS[d.slot] + '</dd>' +
          '<dt>For</dt><dd>' + esc(d.length) + '</dd>' +
          '<dt>From</dt><dd>' + esc(t.owner) + ', ' + esc(t.street) + '</dd>' +
          '<dt>Deposit</dt><dd>' + esc(t.deposit) + '</dd>' +
          '<dt>Your name</dt><dd>' + esc(d.name) + '</dd>' +
          '<dt>Mobile</dt><dd>' + esc(d.phone) + '</dd>' +
        '</dl>';
      body = d.failed
        ? summary + '<p class="notice error" role="alert">Sorry, something went wrong with this booking. (E-SLOT)</p>'
        : summary +
          '<div class="confirm-bar"><button class="btn" data-action="step-back">Back</button>' +
          '<button class="btn primary" data-action="confirm-booking">Confirm booking</button></div>';
    }

    return {
      title: 'Borrow ' + t.name + ' · Shedshare',
      nav: 'tools',
      html: '<a class="back" href="#/tool/' + t.id + '">Back to ' + esc(t.name) + '</a>' +
        '<h1>Borrow the ' + esc(t.name.toLowerCase()) + '</h1>' + stepper + body
    };
  }

  function bookedScreen(route) {
    var loan = store.get('loans', []).filter(function (l) { return String(l.id) === String(route.segments[1]); })[0];
    if (!loan) return notFound();
    return {
      title: 'You are booked · Shedshare',
      nav: 'loans',
      html:
        '<p class="notice" role="status">You are booked. ' + esc(loan.owner) + ' has been told to expect you.</p>' +
        '<h1>' + esc(loan.toolName) + '</h1>' +
        '<dl class="summary card">' +
          '<dt>Pickup</dt><dd>' + esc(loan.when) + '</dd>' +
          '<dt>For</dt><dd>' + esc(loan.length) + '</dd>' +
          '<dt>Where</dt><dd>' + esc(loan.owner) + ', ' + esc(loan.street) + '. ' + esc(loan.pickup) + '</dd>' +
          '<dt>Deposit</dt><dd>' + esc(loan.deposit) + '</dd>' +
        '</dl>' +
        '<div class="actions"><a class="btn primary" href="#/loans">See my loans</a>' +
        '<a class="btn" href="#/tools">Browse more tools</a></div>'
    };
  }

  function loansScreen() {
    var loans = store.get('loans', []);
    var saved = store.get('saved', []).map(findTool).filter(Boolean);
    var html = '<h1>My loans</h1>';
    if (loans.length) {
      html += loans.map(function (l) {
        return '<div class="card loan"><div><h3>' + esc(l.toolName) + '</h3>' +
          '<p>' + esc(l.when) + ' · ' + esc(l.length) + '</p>' +
          '<p>Pick up from ' + esc(l.owner) + ', ' + esc(l.street) + '</p></div>' +
          '<button class="btn small" data-action="finish-loan" data-id="' + l.id + '">' + TICK + ' Done</button></div>';
      }).join('');
    } else if (!saved.length) {
      html += '<p class="quiet">All clear. Enjoy your day.</p>';
    }
    if (saved.length) {
      html += '<h2>Saved for later</h2>' + saved.map(function (t) {
        return '<div class="card loan"><div><h3><a href="#/tool/' + t.id + '">' + esc(t.name) + '</a></h3>' +
          '<p>' + esc(t.blurb) + '</p></div>' +
          '<button class="btn small" data-action="unsave-tool" data-id="' + t.id + '">Remove</button></div>';
      }).join('');
    }
    return { title: 'My loans · Shedshare', nav: 'loans', html: html };
  }

  function lendScreen() {
    var errors = ui.lendErrors;
    ui.lendErrors = [];
    var cats = '<option value="">Choose a category</option>' + CATEGORIES.map(function (c) {
      return '<option value="' + c.id + '">' + esc(c.name) + '</option>';
    }).join('');
    return {
      title: 'Lend a tool · Shedshare',
      nav: 'lend',
      html:
        '<h1>Lend a tool</h1>' +
        '<p class="quiet">Tell your neighbours what you have. It takes about a minute.</p>' +
        (errors.length ? '<div class="notice error" role="alert">' + errors.map(esc).join('<br>') + '</div>' : '') +
        '<form class="narrow" data-form="lend" novalidate>' +
          '<div class="field"><label for="l-name">Tool name</label><input id="l-name" name="name" type="text"></div>' +
          '<div class="field"><label for="l-cat">Category</label><select id="l-cat" name="cat">' + cats + '</select></div>' +
          '<div class="field"><label for="l-desc">Description</label><textarea id="l-desc" name="description"></textarea>' +
          '<p class="hint">At least 20 characters. What is it good for, and what comes with it?</p></div>' +
          '<div class="field"><label for="l-band">Deposit band</label><select id="l-band" name="band">' +
            '<option value="">Choose a band</option><option>Band A</option><option>Band B</option><option>Band C</option></select></div>' +
          '<div class="field"><label for="l-street">Pickup address</label><input id="l-street" name="street" type="text" placeholder="12 Alder Row"></div>' +
          '<button class="btn primary" type="submit">List my tool</button>' +
        '</form>'
    };
  }

  function helpScreen() {
    function qa(q, a) { return '<details><summary>' + q + '</summary><p>' + a + '</p></details>'; }
    return {
      title: 'Help · Shedshare',
      nav: 'help',
      html:
        '<h1>Help</h1>' +
        qa('Does borrowing cost anything?', 'No. Tools are lent for free. Some owners ask for a deposit, which you hand over at pickup and get back when you return the tool.') +
        qa('How do I change or cancel a booking?', 'Open My loans. Your upcoming pickups are listed there.') +
        qa('What if I am late bringing something back?', 'Message the owner as soon as you know. Most people are relaxed about an hour or two, less so about a weekend.') +
        qa('What if something breaks?', 'Tell the owner straight away. Normal wear is expected. If it was dropped or misused, offer to put it right.') +
        qa('How do I lend my own tools?', 'Open Lend a tool from the menu at the top and fill in the short form.') +
        '<p class="quiet" style="margin-top:20px">Still stuck? Leave a note in the box at the community hall and one of the volunteers will get back to you.</p>'
    };
  }

  function notFound() {
    return {
      title: 'Not found · Shedshare',
      nav: '',
      html: '<h1>We could not find that page</h1><p>It may have been removed.</p><a class="btn primary" href="#/tools">Browse tools</a>'
    };
  }

  // ---------- rendering ----------

  var lastHash = null;

  function render() {
    var route = parseRoute();
    var first = route.segments[0] || '';
    var screen =
      first === '' ? homeScreen() :
      first === 'tools' ? browseScreen(route) :
      first === 'tool' ? toolScreen(route) :
      first === 'borrow' ? borrowScreen(route) :
      first === 'booked' ? bookedScreen(route) :
      first === 'loans' ? loansScreen() :
      first === 'lend' ? lendScreen() :
      first === 'help' ? helpScreen() : notFound();

    view.innerHTML = screen.html;
    document.title = screen.title;
    Array.prototype.forEach.call(document.querySelectorAll('[data-nav]'), function (a) {
      if (a.getAttribute('data-nav') === screen.nav) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    if (lastHash !== location.hash) {
      window.scrollTo(0, 0);
      lastHash = location.hash;
    }
  }

  function go(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  }

  // ---------- actions ----------

  function toggleSaved(id, on) {
    var profile = store.get('profile', null);
    if (!profile) return; // saved lists belong to a member
    var saved = store.get('saved', []);
    var at = saved.indexOf(id);
    if (on && at === -1) saved.push(id);
    if (!on && at !== -1) saved.splice(at, 1);
    store.set('saved', saved);
    render();
  }

  function slotIsOpen(d) {
    return d.day > 0; // owners need a day's notice
  }

  function nextStep() {
    var d = draft;
    if (d.step === 1) {
      if (d.day === null || d.slot === null) {
        d.error = 'Pick a day and a time to continue.';
      } else {
        d.error = '';
        d.step = 2;
      }
    } else if (d.step === 2) {
      if (!d.name.trim()) d.error = 'Please tell ' + findTool(d.toolId).owner + ' your name.';
      else if (d.phone.replace(/\D/g, '').length < 7) d.error = 'That mobile number looks too short.';
      else {
        d.error = '';
        d.step = 3;
      }
    }
    render();
  }

  function confirmBooking() {
    var d = draft;
    var t = findTool(d.toolId);
    if (!slotIsOpen(d)) {
      d.failed = true;
      render();
      return;
    }
    var loans = store.get('loans', []);
    var loan = {
      id: Date.now(), toolId: t.id, toolName: t.name, owner: t.owner, street: t.street,
      pickup: t.pickup, deposit: t.deposit, length: d.length,
      when: dayOptions()[d.day].label + ', ' + SLOTS[d.slot]
    };
    loans.push(loan);
    store.set('loans', loans);
    store.set('profile', { name: d.name.trim(), phone: d.phone.trim() });
    draft = null;
    go('#/booked/' + loan.id);
  }

  function finishLoan(id) {
    store.set('loans', store.get('loans', []).filter(function (l) { return String(l.id) !== String(id); }));
    render();
  }

  function sendQuestion(form) {
    var text = form.elements.text.value.trim();
    if (!text) {
      ui.askError = 'Write your question first.';
      render();
      return;
    }
    ui.askError = '';
    var messages = store.get('messages', []);
    messages.push({ toolId: Number(form.getAttribute('data-id')), text: text, at: Date.now() });
    store.set('messages', messages);
    render();
  }

  function submitLend(form) {
    var f = form.elements;
    var errors = [];
    if (!f.name.value.trim()) errors.push('Give your tool a name.');
    if (!f.cat.value) errors.push('Choose a category.');
    if (f.description.value.trim().length < 20) errors.push('Describe it in at least 20 characters.');
    if (!f.band.value) errors.push('Choose a deposit band.');
    if (!f.street.value.trim()) errors.push('Add a pickup address.');
    if (errors.length) {
      ui.lendErrors = errors;
      render();
      window.scrollTo(0, 0);
      return;
    }
    var mine = store.get('myTools', []);
    var profile = store.get('profile', null);
    var tool = {
      id: 100 + mine.length + 1, name: f.name.value.trim(), cat: f.cat.value,
      owner: profile ? profile.name : 'You', street: f.street.value.trim(),
      blurb: f.description.value.trim().slice(0, 70), description: f.description.value.trim(),
      deposit: f.band.value, pickup: 'Ask when you arrive.', popular: false
    };
    mine.push(tool);
    store.set('myTools', mine);
    ui.flash = 'Your tool is listed. Neighbours can borrow it now.';
    go('#/tool/' + tool.id);
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (!el) return;
    var action = el.getAttribute('data-action');
    var id = Number(el.getAttribute('data-id'));
    if (action === 'pick-cat') { ui.browse.cat = el.getAttribute('data-cat'); render(); }
    else if (action === 'clear-search') { ui.browse = { q: '', cat: '', onlyAvailable: false }; go('#/tools'); }
    else if (action === 'save-tool') toggleSaved(id, el.getAttribute('aria-pressed') !== 'true');
    else if (action === 'unsave-tool') toggleSaved(id, false);
    else if (action === 'pick-day') { draft.day = Number(el.getAttribute('data-day')); draft.error = ''; render(); }
    else if (action === 'pick-slot') { draft.slot = Number(el.getAttribute('data-slot')); draft.error = ''; render(); }
    else if (action === 'step-next') nextStep();
    else if (action === 'step-back') { draft.step -= 1; draft.error = ''; render(); }
    else if (action === 'confirm-booking') confirmBooking();
    else if (action === 'finish-loan') finishLoan(id);
  });

  document.addEventListener('submit', function (e) {
    var form = e.target.closest('[data-form]');
    if (!form) return;
    e.preventDefault();
    var kind = form.getAttribute('data-form');
    if (kind === 'home-search') {
      ui.browse = { q: form.elements.q.value, cat: '', onlyAvailable: false };
      go('#/tools?q=' + encodeURIComponent(form.elements.q.value));
    } else if (kind === 'ask') sendQuestion(form);
    else if (kind === 'lend') submitLend(form);
  });

  function onField(e) {
    var bind = e.target.getAttribute && e.target.getAttribute('data-bind');
    if (!bind) return;
    if (bind === 'browse-q') {
      ui.browse.q = e.target.value;
      document.getElementById('results').innerHTML = resultsHtml();
    } else if (bind === 'only-available' && e.type === 'change') {
      ui.browse.onlyAvailable = e.target.checked;
      document.getElementById('results').innerHTML = resultsHtml();
    } else if (draft && (bind === 'name' || bind === 'phone' || bind === 'note' || bind === 'length')) {
      draft[bind] = e.target.value;
    }
  }

  document.addEventListener('input', onField);
  document.addEventListener('change', function (e) {
    // text fields already reported every keystroke; re-drawing the list again when the
    // search box loses focus would swallow the click that took the focus away
    if (e.target.type === 'checkbox' || e.target.tagName === 'SELECT') onField(e);
  });

  window.addEventListener('hashchange', function () {
    var route = parseRoute();
    if (route.segments[0] !== 'borrow') draft = null;
    ui.askError = '';
    render();
  });

  render();
})();
