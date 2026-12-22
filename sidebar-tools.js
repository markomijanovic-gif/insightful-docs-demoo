/*
 * Stripe-style chrome on wide screens: "Find anything" (the custom search, search.js) and
 * "Ask AI" (Mintlify's assistant) at the top of the sidebar, and a one-row top bar.
 * The navbar keeps its own search and assistant buttons on small screens.
 */
(function () {
  if (window.__insSideTools) return;
  window.__insSideTools = true;

  var SEARCH_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
  var SPARK_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>';

  function askAI() {
    var native = document.getElementById('assistant-entry') ||
      document.querySelector('[data-layout-item="assistant-entry"]');
    if (native) { native.click(); return; }
    var ours = document.getElementById('ins-ask-btn');
    if (ours) ours.click();
  }

  function ensure() {
    var nav = document.getElementById('navigation-items');
    if (!nav || !nav.parentElement) return;
    var box = document.getElementById('ins-side-tools');
    var host = nav.parentElement;
    var first = document.getElementById('ins-version-filter') || nav;
    if (box && box.parentElement === host && host.firstElementChild === box) return;
    if (!box) {
      box = document.createElement('div');
      box.id = 'ins-side-tools';
      box.innerHTML =
        '<button type="button" class="ins-find" aria-label="Search the docs">' + SEARCH_ICON +
        '<span>Find anything</span><kbd>/</kbd></button>' +
        '<button type="button" class="ins-ask" aria-label="Ask AI">' + SPARK_ICON + 'Ask AI</button>';
      box.querySelector('.ins-find').addEventListener('click', function () {
        if (window.insOpenSearch) window.insOpenSearch();
      });
      box.querySelector('.ins-ask').addEventListener('click', askAI);
    }
    host.insertBefore(box, host.firstElementChild === first ? first : host.firstElementChild);
  }

  // One-row top bar like Stripe: "API" next to the logo, and the tabs moved to the right,
  // before Support / Sign in. The original tabs row is hidden in CSS on wide screens.
  function navbar() {
    var logo = document.querySelector('#navbar a:has(> img.nav-logo)');
    if (logo && !logo.querySelector('.ins-api-label')) {
      var label = document.createElement('span');
      label.className = 'ins-api-label';
      label.textContent = 'API';
      logo.appendChild(label);
    }
    var tabs = document.querySelector('#navbar .nav-tabs');
    var links = document.querySelector('#navbar nav ul');
    if (!tabs || !links) return;
    var slot = document.getElementById('ins-top-tabs');
    if (!slot || !slot.isConnected) {
      slot = document.createElement('li');
      slot.id = 'ins-top-tabs';
      links.insertBefore(slot, links.firstElementChild);
    }
    // Mirror the tabs so Mintlify can keep re-rendering its own copy (active state, product switch).
    var html = Array.prototype.map.call(tabs.querySelectorAll('a.nav-tabs-item'), function (a) {
      var active = a.getAttribute('data-active') === 'true' ? ' is-active' : '';
      return '<a class="ins-top-tab' + active + '" href="' + a.getAttribute('href') + '">' + a.textContent.trim() + '</a>';
    }).join('');
    if (slot.innerHTML !== html) { slot.innerHTML = html; fitNav(true); }
  }
  // The sidebar is pinned with position: fixed on wide screens (style.css), so it stays visible
  // even when the footer scrolls in. Its left edge and width are measured here for the CSS.
  function pinSidebar() {
    var sb = document.getElementById('sidebar');
    if (!sb || !sb.parentElement) return;
    var row = sb.parentElement;
    var cs = getComputedStyle(row);
    var left = row.getBoundingClientRect().left + parseFloat(cs.paddingLeft || 0);
    var root = document.documentElement.style;
    root.setProperty('--ins-sb-left', Math.round(left) + 'px');
    root.setProperty('--ins-sb-w', Math.round(sb.getBoundingClientRect().width) + 'px');
    root.setProperty('--ins-sb-top', Math.round((document.getElementById('navbar') || sb).getBoundingClientRect().height) + 'px');
    document.documentElement.classList.add('ins-sb-pinned');
  }
  window.addEventListener('resize', pinSidebar);

  // Fit the one-row top bar to the space it really has. The width changes with the window and
  // also when Mintlify's Assistant panel opens beside the page, which a media query cannot see.
  var ALL = ['ins-nav-c1', 'ins-nav-c2', 'ins-nav-c3', 'ins-nav-c4'];
  // Tried in order; the first that fits wins. Once the tabs move to their own row (c4),
  // Support / Sign in / the CTA come back if they fit.
  var LEVELS = [[], ['c1'], ['c1', 'c2'], ['c1', 'c2', 'c3'], ['c4'], ['c4', 'c1'], ['c4', 'c1', 'c2']];
  function overlaps() {
    var left = document.querySelector('#navbar div:has(> a > img.nav-logo)');
    var right = document.querySelector('#navbar nav ul');
    if (!left || !right) return false;
    var l = left.getBoundingClientRect(), r = right.getBoundingClientRect();
    var bar = document.querySelector('#navbar div:has(> nav ul)').parentElement.getBoundingClientRect();
    return l.right + 24 > r.left || r.right > bar.right + 1;
  }
  var lastWidth = -1;
  function fitNav(force) {
    var nav = document.getElementById('navbar');
    if (!nav || window.innerWidth < 1024) return;
    var w = Math.round(nav.getBoundingClientRect().width);
    if (!force && w === lastWidth) return;
    lastWidth = w;
    var cl = document.documentElement.classList;
    for (var i = 0; i < LEVELS.length; i++) {
      ALL.forEach(function (c) { cl.remove(c); });
      LEVELS[i].forEach(function (c) { cl.add('ins-nav-' + c); });
      if (!overlaps()) break;
    }
    pinSidebar();
  }
  if (window.ResizeObserver) {
    var watched = null;
    var ro = new ResizeObserver(function () { fitNav(false); });
    setInterval(function () {
      var nav = document.getElementById('navbar');
      if (nav && nav !== watched) { if (watched) ro.unobserve(watched); ro.observe(nav); watched = nav; fitNav(true); }
    }, 500);
  }
  window.addEventListener('resize', function () { fitNav(false); });

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a.ins-top-tab');
    if (!a) return;
    // Route through Mintlify's own tab link so navigation stays client-side.
    var src = document.querySelector('#navbar .nav-tabs a[href="' + a.getAttribute('href') + '"]');
    if (src) { e.preventDefault(); src.click(); }
  });

  var timer = null;
  new MutationObserver(function () { clearTimeout(timer); timer = setTimeout(ensure, 100); })
    .observe(document.body, { childList: true, subtree: true });
  var ntimer = null;
  new MutationObserver(function () { clearTimeout(ntimer); ntimer = setTimeout(function () { navbar(); pinSidebar(); }, 50); })
    .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  window.addEventListener('mintlify:navigate', ensure);
  ensure();
  navbar();
  fitNav(true);
})();
