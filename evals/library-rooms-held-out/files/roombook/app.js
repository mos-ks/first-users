(function () {
  'use strict';

  var ROOMS = window.ROOMS;
  var TIMES = window.TIMES;
  var DURATIONS = window.DURATIONS;
  var FEATURES = window.FEATURES;
  var view = document.getElementById('view');

  var store = {
    get: function (key, fallback) {
      try {
        var raw = localStorage.getItem('roombook.' + key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) {
        return fallback;
      }
    },
    set: function (key, value) {
      localStorage.setItem('roombook.' + key, JSON.stringify(value));
    }
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function findRoom(id) {
    return ROOMS.filter(function (r) { return r.id === id; })[0] || null;
  }

  function floorName(n) {
    return n === 0 ? 'Ground floor' : 'Floor ' + n;
  }

  function parseRoute() {
    var hash = location.hash.replace(/^#/, '') || '/';
    return hash.split('/').filter(Boolean);
  }

  // ---------- filters ----------

  var filters = { q: '', floor: 'all', seats: 0, features: [] };

  function matches(room) {
    if (filters.q && room.name.indexOf(filters.q) === -1) return false;
    if (filters.floor !== 'all' && String(room.floor) !== filters.floor) return false;
    if (room.seats < filters.seats) return false;
    for (var i = 0; i < filters.features.length; i++) {
      if (room.features.indexOf(filters.features[i]) === -1) return false;
    }
    return true;
  }

  function filterPanel() {
    var floors = [['all', 'Any floor'], ['0', 'Ground floor'], ['1', 'Floor 1'], ['2', 'Floor 2'], ['3', 'Floor 3']];
    var seats = [[0, 'Any size'], [2, '2 or more'], [4, '4 or more'], [8, '8 or more']];
    return '<form class="filters" id="filters" aria-label="Filters">' +
      '<h2 class="filters-title">Filter rooms</h2>' +
      '<fieldset><legend>Floor</legend>' + floors.map(function (f) {
        return '<label class="opt"><input type="radio" name="floor" value="' + f[0] + '"' + (filters.floor === f[0] ? ' checked' : '') + '> ' + f[1] + '</label>';
      }).join('') + '</fieldset>' +
      '<fieldset><legend>Seats</legend>' + seats.map(function (s) {
        return '<label class="opt"><input type="radio" name="seats" value="' + s[0] + '"' + (filters.seats === s[0] ? ' checked' : '') + '> ' + s[1] + '</label>';
      }).join('') + '</fieldset>' +
      '<fieldset><legend>Has</legend>' + FEATURES.map(function (f) {
        return '<label class="opt"><input type="checkbox" name="feature" value="' + esc(f) + '"' + (filters.features.indexOf(f) !== -1 ? ' checked' : '') + '> ' + esc(f) + '</label>';
      }).join('') + '</fieldset>' +
      '<button type="submit" class="btn primary">Apply filters</button>' +
      '</form>';
  }

  function roomCard(room) {
    return '<li class="room">' +
      '<a class="room-link" href="#/room/' + room.id + '">' +
      '<span class="room-name">' + esc(room.name) + '</span>' +
      '<span class="room-meta">' + floorName(room.floor) + ' &middot; ' + room.seats + (room.seats === 1 ? ' seat' : ' seats') + '</span>' +
      '<span class="room-feats">' + room.features.map(esc).join(', ') + '</span>' +
      '</a></li>';
  }

  function renderRooms() {
    var list = ROOMS.filter(matches);
    var active = (filters.floor !== 'all' ? 1 : 0) + (filters.seats ? 1 : 0) + filters.features.length;
    view.innerHTML =
      '<section class="intro"><h1>Book a study room</h1>' +
      '<p>Rooms are free for library members. Pick a room, choose a day and time, and bring your library card.</p></section>' +
      '<div class="rooms-layout">' +
      '<div class="sidebar">' + filterPanel() + '</div>' +
      '<section class="rooms-main">' +
      '<form class="search" id="search" role="search">' +
      '<label for="q" class="sr-only">Search rooms</label>' +
      '<input id="q" name="q" type="search" placeholder="Search rooms, e.g. quiet room" value="' + esc(filters.q) + '">' +
      '<button type="submit" class="btn">Search</button>' +
      '<button type="button" class="btn filters-toggle" id="open-filters">Filters' + (active ? ' (' + active + ')' : '') + '</button>' +
      '</form>' +
      '<p class="count">' + list.length + (list.length === 1 ? ' room' : ' rooms') + ' found.</p>' +
      (list.length ? '<ul class="room-list">' + list.map(roomCard).join('') + '</ul>' : '') +
      '</section></div>';

    document.getElementById('search').addEventListener('submit', function (e) {
      e.preventDefault();
      filters.q = document.getElementById('q').value.trim();
      renderRooms();
    });
    var panel = document.getElementById('filters');
    panel.addEventListener('submit', function (e) {
      e.preventDefault();
      var data = new FormData(panel);
      filters.floor = data.get('floor') || 'all';
      filters.seats = Number(data.get('seats') || 0);
      filters.features = data.getAll('feature');
      document.body.classList.remove('filters-open');
      renderRooms();
    });
    document.getElementById('open-filters').addEventListener('click', function () {
      document.body.classList.add('filters-open');
    });
  }

  // ---------- booking ----------

  function parseDate(text) {
    var m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text.trim());
    if (!m) return null;
    var month = Number(m[1]);
    var day = Number(m[2]);
    var year = Number(m[3]);
    var d = new Date(year, month - 1, day);
    if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
    return d;
  }

  function validate(v) {
    var errors = [];
    if (!v.name) errors.push('Enter your name.');
    if (!/^\d{12}$/.test(v.card)) errors.push('Card number not recognised.');
    var date = parseDate(v.date);
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    if (!date) errors.push('Please enter a valid date.');
    else if (date < today) errors.push('That date has passed.');
    else if (date.getDay() === 0) errors.push('The library is closed on Sundays.');
    if (!v.time) errors.push('Choose a start time.');
    return { errors: errors, date: date };
  }

  function bookingForm(room, v, errors) {
    return '<form class="book" id="book" novalidate>' +
      '<h2>Book this room</h2>' +
      (errors.length ? '<div class="errors" role="alert"><p>Please check the booking:</p><ul>' + errors.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul></div>' : '') +
      '<label class="field"><span>Your name</span><input name="name" autocomplete="name" value="' + esc(v.name) + '"></label>' +
      '<label class="field"><span>Library card number</span><input name="card" inputmode="numeric" placeholder="e.g. 2840 1123 9921" value="' + esc(v.card) + '"></label>' +
      '<label class="field"><span>Date</span><input name="date" placeholder="DD.MM.YYYY" value="' + esc(v.date) + '"></label>' +
      '<label class="field"><span>Start time</span><select name="time"><option value="">Choose a time</option>' +
      TIMES.map(function (t) { return '<option' + (v.time === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>How long</span><select name="hours">' +
      DURATIONS.map(function (h) { return '<option value="' + h + '"' + (String(v.hours) === String(h) ? ' selected' : '') + '>' + h + (h === 1 ? ' hour' : ' hours') + '</option>'; }).join('') + '</select></label>' +
      '<button type="submit" class="btn primary book-submit">Book room</button>' +
      '</form>';
  }

  function renderRoom(id, v, errors) {
    var room = findRoom(id);
    if (!room) {
      view.innerHTML = '<section class="empty"><h1>Room not found</h1><p><a href="#/">See all rooms</a></p></section>';
      return;
    }
    v = v || { name: '', card: '', date: '', time: '', hours: '1' };
    errors = errors || [];
    view.innerHTML =
      '<p class="back"><a href="#/">&larr; All rooms</a></p>' +
      '<div class="room-page">' +
      '<section class="room-about"><h1>' + esc(room.name) + '</h1>' +
      '<p class="room-meta">' + floorName(room.floor) + ' &middot; ' + room.seats + (room.seats === 1 ? ' seat' : ' seats') + '</p>' +
      '<p>' + esc(room.about) + '</p>' +
      '<ul class="feats">' + room.features.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul></section>' +
      bookingForm(room, v, errors) +
      '</div>';

    var form = document.getElementById('book');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var data = new FormData(form);
      var values = {
        name: String(data.get('name') || '').trim(),
        card: String(data.get('card') || '').trim(),
        date: String(data.get('date') || '').trim(),
        time: String(data.get('time') || ''),
        hours: String(data.get('hours') || '1')
      };
      var result = validate(values);
      if (result.errors.length) {
        renderRoom(id, values, result.errors);
        return;
      }
      if (Number(values.hours) > 3) {
        renderRoom(id, values, ['Booking failed (E-412).']);
        return;
      }
      var bookings = store.get('bookings', []);
      bookings.push({
        id: String(Date.now()),
        room: room.id,
        name: values.name,
        date: isoDay(result.date),
        time: values.time,
        hours: Number(values.hours)
      });
      store.set('bookings', bookings);
      location.hash = '#/';
    });
  }

  function isoDay(d) {
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  // ---------- my bookings ----------

  function niceDate(iso) {
    var p = iso.split('-');
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
  }

  function endTime(start, hours) {
    var h = Number(start.slice(0, 2)) + hours;
    return (h < 10 ? '0' : '') + h + ':00';
  }

  function renderBookings(confirmId) {
    var bookings = store.get('bookings', []);
    if (!bookings.length) {
      view.innerHTML = '<section class="empty"><h1>My bookings</h1><p>You have no room bookings yet.</p><p><a class="btn primary" href="#/">Find a room</a></p></section>';
      return;
    }
    view.innerHTML = '<h1>My bookings</h1><ul class="bookings">' + bookings.map(function (b) {
      var room = findRoom(b.room);
      var asking = confirmId === b.id;
      return '<li class="booking" data-id="' + b.id + '">' +
        '<div><p class="booking-room">' + esc(room ? room.name : 'Room') + '</p>' +
        '<p class="booking-when">' + niceDate(b.date) + ', ' + b.time + ' to ' + endTime(b.time, b.hours) + '</p></div>' +
        '<div class="booking-actions">' +
        (asking
          ? '<span class="ask">Cancel this booking?</span><button type="button" class="btn danger" data-act="yes">Yes, cancel it</button><button type="button" class="btn" data-act="no">Keep it</button>'
          : '<button type="button" class="btn" data-act="calendar">Add to calendar</button><button type="button" class="btn" data-act="cancel">Cancel booking</button>') +
        '</div></li>';
    }).join('') + '</ul>';

    view.querySelectorAll('.booking').forEach(function (row) {
      row.addEventListener('click', function (e) {
        var act = e.target.getAttribute('data-act');
        var id = row.getAttribute('data-id');
        if (act === 'cancel') renderBookings(id);
        if (act === 'no') renderBookings();
        if (act === 'yes') {
          store.set('bookings', store.get('bookings', []).filter(function (b) { return b.id !== id; }));
          renderBookings();
        }
        if (act === 'calendar') {
          try {
            var b = store.get('bookings', []).filter(function (x) { return x.id === id; })[0];
            downloadIcs(b, findRoom(b.room));
          } catch (err) {
            /* ignore */
          }
        }
      });
    });
  }

  function downloadIcs(booking, room) {
    var ics = calendarFile(booking, room);
    var a = document.createElement('a');
    a.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics);
    a.download = 'room-booking.ics';
    a.click();
  }

  // ---------- help ----------

  function renderHelp() {
    var qa = [
      ['Who can book a room?', 'Anyone with a Westbrook Library card. Rooms are free.'],
      ['How far ahead can I book?', 'Up to four weeks ahead. The library is closed on Sundays.'],
      ['What if I am late?', 'We keep the room for 15 minutes. After that it may be given to someone else.'],
      ['Can I bring food?', 'Drinks with a lid are fine. Please eat in the cafe on the ground floor.'],
      ['Where is my card number?', 'On the back of your library card, under the barcode.'],
      ['How do I cancel?', 'Open My bookings and choose Cancel booking.'],
      ['How long can I book a room?', 'Group rooms and the seminar room can be booked for up to three hours a day per card.']
    ];
    view.innerHTML = '<h1>Help</h1><div class="faq">' + qa.map(function (x) {
      return '<details><summary>' + esc(x[0]) + '</summary><p>' + esc(x[1]) + '</p></details>';
    }).join('') + '</div>';
  }

  // ---------- router ----------

  function route() {
    document.body.classList.remove('filters-open');
    var seg = parseRoute();
    var nav = seg[0] === 'bookings' ? 'bookings' : seg[0] === 'help' ? 'help' : 'rooms';
    document.querySelectorAll('[data-nav]').forEach(function (a) {
      a.classList.toggle('active', a.getAttribute('data-nav') === nav);
    });
    if (seg[0] === 'room' && seg[1]) renderRoom(seg[1]);
    else if (seg[0] === 'bookings') renderBookings();
    else if (seg[0] === 'help') renderHelp();
    else renderRooms();
    window.scrollTo(0, 0);
  }

  document.getElementById('notice-close').addEventListener('click', function () {
    document.getElementById('notice').hidden = true;
  });

  window.addEventListener('hashchange', route);
  route();
})();
