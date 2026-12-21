/*
 * Version filter for the API reference sidebar.
 * The version is part of each endpoint path (/v1/..., /v2/...). Endpoints and object pages that
 * belong to v2 carry a "v2" tag (x-mint metadata in the OpenAPI file, or `tag` in frontmatter);
 * everything else under a resource group is v1. The control above the sidebar shows all versions,
 * only v1 or only v2, and the choice is kept in localStorage.
 */
(function () {
  if (window.__insVersionFilter) return;
  window.__insVersionFilter = true;

  var KEY = 'ins-api-version';
  var OPTIONS = [
    { value: 'all', label: 'All' },
    { value: 'v1', label: 'v1' },
    { value: 'v2', label: 'v2 beta' }
  ];

  function current() {
    try { return localStorage.getItem(KEY) || 'all'; } catch (e) { return 'all'; }
  }

  function versionOf(a) {
    var spans = a.querySelectorAll('span, div');
    for (var i = 0; i < spans.length; i++) {
      if (!spans[i].children.length && /^v\d+$/i.test(spans[i].textContent.trim())) {
        return spans[i].textContent.trim().toLowerCase();
      }
    }
    return 'v1';
  }

  // Leaf pages that sit inside a resource group (a group that holds at least one endpoint).
  function leaves(nav) {
    var out = [];
    nav.querySelectorAll('li[data-title]').forEach(function (group) {
      if (!group.querySelector('.method-nav-pill')) return;
      group.querySelectorAll('li').forEach(function (li) {
        if (li.hasAttribute('data-title')) return;
        var a = li.querySelector(':scope > a');
        if (a) out.push({ li: li, version: versionOf(a) });
      });
    });
    return out;
  }

  function apply(nav) {
    var want = current();
    leaves(nav).forEach(function (x) {
      x.li.classList.toggle('ins-ver-hidden', want !== 'all' && x.version !== want);
    });
    nav.querySelectorAll('li[data-title]').forEach(function (group) {
      if (!group.querySelector('.method-nav-pill')) return;
      var items = group.querySelectorAll('li:not([data-title])');
      var shown = 0;
      items.forEach(function (li) { if (!li.classList.contains('ins-ver-hidden')) shown++; });
      group.classList.toggle('ins-ver-hidden', items.length > 0 && shown === 0);
    });
    var bar = document.getElementById('ins-version-filter');
    if (bar) bar.querySelectorAll('button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.value === want));
    });
  }

  function ensure() {
    var nav = document.getElementById('navigation-items');
    if (!nav) return;
    var list = leaves(nav);
    var hasV2 = list.some(function (x) { return x.version !== 'v1'; });
    var bar = document.getElementById('ins-version-filter');
    if (!list.length || !hasV2) {
      if (bar) bar.remove();
      nav.querySelectorAll('.ins-ver-hidden').forEach(function (el) { el.classList.remove('ins-ver-hidden'); });
      return;
    }
    if (!bar || bar.parentElement !== nav.parentElement) {
      if (bar) bar.remove();
      bar = document.createElement('div');
      bar.id = 'ins-version-filter';
      bar.setAttribute('role', 'group');
      bar.setAttribute('aria-label', 'Filter endpoints by API version');
      var label = document.createElement('span');
      label.textContent = 'Version';
      bar.appendChild(label);
      OPTIONS.forEach(function (o) {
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
