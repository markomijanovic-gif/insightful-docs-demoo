/*
 * Version filter for the API reference sidebar.
 * The version is part of each endpoint path (/v1/..., /v2/...). Resource groups that belong to a
 * newer version carry a tag in docs.json (for example "tag": "v2"); untagged resource groups are v1. The control above the sidebar shows all versions,
 * only v1 or only v2, and the choice is kept in localStorage.
 */
(function () {
  if (window.__insVersionFilter) return;
  window.__insVersionFilter = true;

  var KEY = 'ins-api-version';
  // Buttons are built from the versions found in the sidebar, so a new version (v3 ...) shows up
  // by itself once its groups carry a "v3" tag. Versions listed here get a longer label.
  var LABELS = { v2: 'v2 beta' };
  function optionsFor(list) {
    var seen = {};
    list.forEach(function (g) { seen[g.version] = true; });
    var vs = Object.keys(seen).sort(function (a, b) { return parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10); });
    return [{ value: 'all', label: 'All' }].concat(vs.map(function (v) { return { value: v, label: LABELS[v] || v }; }));
  }

  function current() {
    try { return localStorage.getItem(KEY) || 'all'; } catch (e) { return 'all'; }
  }

  // A version tag is a small badge whose whole text is "v1", "v2" and so on.
  function tagIn(el) {
    var nodes = el.querySelectorAll('span, div');
    for (var i = 0; i < nodes.length; i++) {
      if (!nodes[i].children.length && /^v\d+$/i.test(nodes[i].textContent.trim())) {
        return nodes[i].textContent.trim().toLowerCase();
      }
    }
    return null;
  }

  // Resource groups that sit next to a group tagged with a version (for example "Insights v2").
  // The tag is on the group header, so it is there even when the group is collapsed.
  function groups(nav) {
    var tagged = [];
    nav.querySelectorAll('li[data-title]').forEach(function (li) {
      var head = li.querySelector(':scope > button, :scope > div, :scope > a');
      if (head && tagIn(head)) tagged.push(li);
    });
    var out = [];
    var seen = new Set();
    tagged.forEach(function (li) {
      Array.prototype.forEach.call(li.parentElement.children, function (sib) {
        if (!sib.matches('li[data-title]') || seen.has(sib)) return;
        seen.add(sib);
        var head = sib.querySelector(':scope > button, :scope > div, :scope > a');
        out.push({ li: sib, version: (head && tagIn(head)) || 'v1' });
      });
    });
    return out;
  }

  function apply(nav) {
    var want = current();
    var list = groups(nav);
    if (want !== 'all' && !list.some(function (g) { return g.version === want; })) want = 'all';
    list.forEach(function (g) {
      g.li.classList.toggle('ins-ver-hidden', want !== 'all' && g.version !== want);
    });
    var bar = document.getElementById('ins-version-filter');
    if (bar) bar.querySelectorAll('button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.value === want));
    });
  }

  function ensure() {
    var nav = document.getElementById('navigation-items');
    if (!nav) return;
    var list = groups(nav);
    var bar = document.getElementById('ins-version-filter');
    if (!list.length) {
      if (bar) bar.remove();
      nav.querySelectorAll('.ins-ver-hidden').forEach(function (el) { el.classList.remove('ins-ver-hidden'); });
      return;
    }
    var options = optionsFor(list);
    var sig = options.map(function (o) { return o.value; }).join(',');
    if (!bar || bar.parentElement !== nav.parentElement || bar.dataset.sig !== sig) {
      if (bar) bar.remove();
      bar = document.createElement('div');
      bar.id = 'ins-version-filter';
      bar.dataset.sig = sig;
      bar.setAttribute('role', 'group');
      bar.setAttribute('aria-label', 'Filter endpoints by API version');
      var label = document.createElement('span');
      label.textContent = 'Version';
      bar.appendChild(label);
      options.forEach(function (o) {
        var b = document.createElement('button');
        b.type = 'button';
        b.dataset.value = o.value;
        b.textContent = o.label;
        b.addEventListener('click', function () {
          try { localStorage.setItem(KEY, o.value); } catch (e) {}
          apply(nav);
        });
        bar.appendChild(b);
      });
      nav.parentElement.insertBefore(bar, nav);
    }
    apply(nav);
  }

  var timer = null;
  new MutationObserver(function () { clearTimeout(timer); timer = setTimeout(ensure, 120); })
    .observe(document.body, { childList: true, subtree: true });
  window.addEventListener('mintlify:navigate', ensure);
  ensure();
})();
