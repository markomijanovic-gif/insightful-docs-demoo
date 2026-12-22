/*
 * Custom search window. Opens from the search bar, Ctrl+K / Cmd+K or "/".
 * Searches endpoints, models, fields, guides and errors from search-index.js
 * (built by scripts/build-search-index.py), with type filters, a "Search in" scope,
 * keyboard navigation and a shareable link (?find=...&type=...&scope=...).
 */
(function () {
  if (window.__insSearch) return;
  window.__insSearch = true;

  var TYPES = [
    { id: 'all', label: 'All' },
    { id: 'endpoint', label: 'Endpoints' },
    { id: 'model', label: 'Models' },
    { id: 'guide', label: 'Guides' },
    { id: 'error', label: 'Errors' }
  ];
  var SCOPES = [
    { id: 'all', label: 'All docs' },
    { id: 'manager', label: 'Manager API' },
    { id: 'employee', label: 'Employee API' },
    { id: 'public', label: 'Public API' },
    { id: 'rlhf', label: 'RLHF' }
  ];
  var TRY = ['productivity', 'hourlyRate', '429', 'time entries', 'burnout', 'webhooks', 'approve'];
  var POPULAR = [
    '/api-reference/manager/objects/employee',
    '/quickstart',
    '/api-reference/employees/list-employees',
    '/concepts/errors',
    '/rlhf/companies'
  ];
  var BADGE = { model: 'MODEL', field: 'FIELD', guide: 'GUIDE', error: 'ERROR' };

  var state = { q: '', type: 'all', scope: 'all', active: 0, results: [] };
  var el = null;

  function index() { return window.__INS_SEARCH_INDEX || []; }

  function norm(s) { return String(s || '').toLowerCase(); }
  function squash(s) { return norm(s).replace(/[^a-z0-9\u00c0-\u024f]+/g, ''); }

  function score(item, tokens) {
    var title = norm(item.title);
    var path = norm(item.path);
    var crumb = norm((item.crumb || []).join(' '));
    var text = norm(item.text);
    var sTitle = squash(item.title);
    var total = 0;
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      var st = squash(t);
      var s = 0;
      if (title === t || sTitle === st) s = 40;
      else if (title.indexOf(t) === 0 || (st && sTitle.indexOf(st) === 0)) s = 25;
      else if (title.indexOf(t) >= 0 || (st && sTitle.indexOf(st) >= 0)) s = 15;
      else if (path.indexOf(t) >= 0) s = 10;
      else if (crumb.indexOf(t) >= 0) s = 5;
      else if (text.indexOf(t) >= 0) s = 2;
      if (!s) return 0;
      total += s;
    }
    var bonus = { endpoint: 3, model: 3, guide: 2, error: 2, field: 0 }[item.type] || 0;
    return total + bonus;
  }

  function matchesType(item) {
    if (state.type === 'all') return true;
    if (state.type === 'model') return item.type === 'model' || item.type === 'field';
    return item.type === state.type;
  }

  function matchesScope(item) {
    return state.scope === 'all' || item.scope === state.scope;
  }

  function search() {
    var q = state.q.trim();
    var list = index().filter(function (i) { return matchesType(i) && matchesScope(i); });
    if (!q) {
      var popular = [];
      POPULAR.forEach(function (u) {
        var hit = list.filter(function (i) { return i.url === u; })[0];
        if (hit) popular.push(hit);
      });
      if (popular.length < 5) {
        list.forEach(function (i) {
          if (popular.length < 5 && i.type !== 'field' && popular.indexOf(i) < 0) popular.push(i);
        });
      }
      return popular;
    }
    var tokens = norm(q).split(/\s+/).filter(Boolean);
    return list
      .map(function (i) { return { item: i, s: score(i, tokens) }; })
      .filter(function (x) { return x.s > 0; })
      .sort(function (a, b) { return b.s - a.s || a.item.title.length - b.item.title.length; })
      .slice(0, 40)
      .map(function (x) { return x.item; });
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function highlight(text) {
    var tokens = norm(state.q).split(/\s+/).filter(Boolean);
    var out = esc(text);
    tokens.forEach(function (t) {
      if (t.length < 2) return;
      var re = new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig');
      out = out.replace(re, '<mark>$1</mark>');
    });
    return out;
  }

  function badge(item) {
    if (item.type === 'endpoint') {
      var m = item.method.toLowerCase();
      return '<span class="ins-s-badge ins-s-' + m + '">' + (m === 'delete' ? 'DEL' : item.method) + '</span>';
    }
    return '<span class="ins-s-badge ins-s-kind">' + BADGE[item.type] + '</span>';
  }

  function build() {
    el = document.createElement('div');
    el.id = 'ins-search';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Search the docs');
    el.innerHTML =
      '<div class="ins-s-backdrop"></div>' +
      '<div class="ins-s-panel">' +
      '  <div class="ins-s-head">' +
      '    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '    <input type="text" autocomplete="off" spellcheck="false" placeholder="Search endpoints, fields, guides and errors" aria-label="Search" />' +
      '    <kbd class="ins-s-esc">Esc</kbd>' +
      '  </div>' +
      '  <div class="ins-s-bar">' +
      '    <div class="ins-s-types" role="tablist"></div>' +
      '    <div class="ins-s-scope"><span>Search in</span><div class="ins-s-scopes"></div></div>' +
      '  </div>' +
      '  <div class="ins-s-body" role="listbox"></div>' +
      '  <div class="ins-s-foot">' +
      '    <span><kbd>↑</kbd><kbd>↓</kbd> move</span>' +
      '    <span><kbd>↵</kbd> open</span>' +
      '    <span><kbd>Tab</kbd> switch filter</span>' +
      '    <span><kbd>Alt</kbd><kbd>S</kbd> scope</span>' +
      '    <span><kbd>Esc</kbd> close</span>' +
      '    <button type="button" class="ins-s-copy">Copy link to this search</button>' +
      '  </div>' +
      '</div>';
    document.body.appendChild(el);

    var types = el.querySelector('.ins-s-types');
    TYPES.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.dataset.type = t.id;
      b.textContent = t.label;
      b.addEventListener('click', function () { state.type = t.id; state.active = 0; render(); focusInput(); });
      types.appendChild(b);
    });
    var scopes = el.querySelector('.ins-s-scopes');
    SCOPES.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.dataset.scope = s.id;
      b.textContent = s.label;
      b.addEventListener('click', function () { state.scope = s.id; state.active = 0; render(); focusInput(); });
      scopes.appendChild(b);
    });

    var input = el.querySelector('input');
    input.addEventListener('input', function () { state.q = input.value; state.active = 0; render(); });
    el.querySelector('.ins-s-backdrop').addEventListener('click', close);
    el.querySelector('.ins-s-esc').addEventListener('click', close);
    el.querySelector('.ins-s-copy').addEventListener('click', copyLink);
    el.addEventListener('keydown', onKey);
  }

  function focusInput() { var i = el && el.querySelector('input'); if (i) i.focus(); }

  function render() {
    el.querySelectorAll('.ins-s-types button').forEach(function (b) {
      b.setAttribute('aria-selected', String(b.dataset.type === state.type));
    });
    el.querySelectorAll('.ins-s-scopes button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.scope === state.scope));
    });
    var input = el.querySelector('input');
    if (input.value !== state.q) input.value = state.q;

    state.results = search();
    if (state.active >= state.results.length) state.active = Math.max(0, state.results.length - 1);
    var body = el.querySelector('.ins-s-body');
    var html = '';
    if (!state.q.trim()) {
      html += '<div class="ins-s-label">Try</div><div class="ins-s-try">';
      TRY.forEach(function (t) {
        var mono = /[A-Z]|^\d+$/.test(t);
        html += '<button type="button" class="ins-s-chip' + (mono ? ' ins-s-mono' : '') + '" data-q="' + esc(t) + '">' + esc(t) + '</button>';
      });
      html += '</div><div class="ins-s-label">Popular</div>';
    }
    if (!state.results.length) {
      html += '<div class="ins-s-empty">No results for “' + esc(state.q) + '”. Try another word or search all docs.</div>';
    }
    state.results.forEach(function (item, i) {
      var crumb = (item.crumb || []).map(esc).join('<i>›</i>');
      var extra = item.type === 'endpoint' ? '<code>' + esc(item.path) + '</code>' :
        item.type === 'field' && item.detail ? '<code>' + esc(item.detail) + '</code>' : '';
      html += '<a class="ins-s-item" role="option" href="' + esc(item.url) + '" data-i="' + i + '"' +
        (i === state.active ? ' aria-selected="true"' : '') + '>' + badge(item) +
        '<span class="ins-s-main"><span class="ins-s-title">' + highlight(item.title) + extra + '</span>' +
        '<span class="ins-s-crumb">' + crumb + '</span></span></a>';
    });
    body.innerHTML = html;
    body.querySelectorAll('.ins-s-chip').forEach(function (c) {
      c.addEventListener('click', function () { state.q = c.dataset.q; state.active = 0; render(); focusInput(); });
    });
    body.querySelectorAll('.ins-s-item').forEach(function (a) {
      a.addEventListener('mousemove', function () {
        var i = +a.dataset.i;
        if (i !== state.active) { state.active = i; mark(); }
      });
      a.addEventListener('click', function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        go(state.results[+a.dataset.i]);
      });
    });
  }

  function mark() {
    el.querySelectorAll('.ins-s-item').forEach(function (a) {
      if (+a.dataset.i === state.active) {
        a.setAttribute('aria-selected', 'true');
        a.scrollIntoView({ block: 'nearest' });
      } else a.removeAttribute('aria-selected');
    });
  }

  function cycle(list, current, step) {
    var ids = list.map(function (x) { return x.id; });
    return ids[(ids.indexOf(current) + step + ids.length) % ids.length];
  }

  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      var n = state.results.length;
      if (!n) return;
      state.active = (state.active + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
      mark();
      return;
    }
    if (e.key === 'Enter') {
      var item = state.results[state.active];
      if (item) { e.preventDefault(); go(item); }
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      state.type = cycle(TYPES, state.type, e.shiftKey ? -1 : 1);
      state.active = 0;
      render();
      return;
    }
    if (e.altKey && e.code === 'KeyS') {
      e.preventDefault();
      state.scope = cycle(SCOPES, state.scope, 1);
      state.active = 0;
      render();
    }
  }

  function go(item) {
    close();
    var url = new URL(item.url, location.origin);
    if (url.pathname === location.pathname && url.hash) {
      location.hash = url.hash;
      var t = document.getElementById(url.hash.slice(1));
      if (t) t.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    location.assign(url.href);
  }

  function linkFor() {
    var u = new URL(location.href);
    u.hash = '';
    u.searchParams.set('find', state.q);
    if (state.type !== 'all') u.searchParams.set('type', state.type); else u.searchParams.delete('type');
    if (state.scope !== 'all') u.searchParams.set('scope', state.scope); else u.searchParams.delete('scope');
    // Mintlify opens its own search for ?search=, so the link uses ?find= instead.
    u.searchParams.delete('search');
    return u.href;
  }

  function copyLink() {
    var btn = el.querySelector('.ins-s-copy');
    var done = function () {
      btn.textContent = 'Link copied';
      setTimeout(function () { btn.textContent = 'Copy link to this search'; }, 1600);
    };
    var href = linkFor();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(href).then(done, function () { prompt('Copy this link', href); });
    } else prompt('Copy this link', href);
    focusInput();
  }

  function open(opts) {
    if (!el) build();
    if (opts) {
      if (typeof opts.q === 'string') state.q = opts.q;
      if (opts.type) state.type = opts.type;
      if (opts.scope) state.scope = opts.scope;
    }
    state.active = 0;
    el.classList.add('ins-s-open');
    document.documentElement.classList.add('ins-s-lock');
    render();
    setTimeout(function () { var i = el.querySelector('input'); i.focus(); i.select(); }, 0);
  }

  function close() {
    if (!el) return;
    el.classList.remove('ins-s-open');
    document.documentElement.classList.remove('ins-s-lock');
  }

  function isOpen() { return el && el.classList.contains('ins-s-open'); }

  function typing(e) {
    var t = e.target;
    return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  }

  // Take over the shortcuts and the search bar before Mintlify's own search sees them.
  window.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      isOpen() ? close() : open();
    } else if (e.key === '/' && !isOpen() && !typing(e)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      open();
    }
  }, true);

  function fromSearchBar(e) {
    var t = e.target.closest && e.target.closest('#search-bar-entry, #search-bar-entry-mobile');
    if (!t) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === 'click') open();
  }
  ['pointerdown', 'mousedown', 'click'].forEach(function (type) {
    document.addEventListener(type, fromSearchBar, true);
  });

  // Open from a shared link such as ?find=hourlyRate&type=model&scope=manager.
  try {
    var p = new URLSearchParams(location.search);
    if (p.has('find')) {
      var start = function () {
        open({ q: p.get('find') || '', type: p.get('type') || 'all', scope: p.get('scope') || 'all' });
      };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
      else setTimeout(start, 300);
    }
  } catch (e) {}

  window.insOpenSearch = open;
})();
