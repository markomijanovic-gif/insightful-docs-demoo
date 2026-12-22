/*
 * Continuous scrolling through a sidebar group, like one long reference page.
 * On a page inside an API resource group (for example Teams), the next pages of the same group
 * (List teams, Create a team, ...) load below the current one as you scroll. The sidebar highlights
 * the section you are reading and the address bar follows it, so links can be shared.
 * Clicking a sidebar item that is already loaded scrolls to it instead of reloading.
 */
(function () {
  if (window.__insGroupFlow) return;
  window.__insGroupFlow = true;

  var flow = null; // state for the current page

  function q(sel, root) { return (root || document).querySelector(sel); }

  function norm(href) {
    try { return new URL(href, location.origin).pathname.replace(/\/$/, ''); } catch (e) { return href; }
  }

  function navItems() { return document.getElementById('navigation-items'); }

  function linkFor(path) {
    var nav = navItems();
    if (!nav) return null;
    var links = nav.querySelectorAll('a[href]');
    for (var i = 0; i < links.length; i++) {
      if (norm(links[i].getAttribute('href')) === path) return links[i];
    }
    return null;
  }

  // The pages of the resource group that holds the current page, in sidebar order.
  function groupPages(path) {
    var a = linkFor(path);
    if (!a) return null;
    var leaf = a.closest('li');
    var group = leaf && leaf.parentElement ? leaf.parentElement.closest('li') : null;
    if (!group || !group.querySelector(':scope > button') || !group.querySelector('.method-nav-pill')) return null;
    var out = [];
    group.querySelectorAll('li > a[href]').forEach(function (link) {
      var li = link.parentElement;
      if (li === group || li.classList.contains('ins-ver-hidden')) return;
      var label = link.querySelector('.method-nav-pill') ? link.textContent.replace(/^\s*(GET|POST|PUT|PATCH|DEL|DELETE)/, '') : link.textContent;
      out.push({ path: norm(link.getAttribute('href')), title: label.trim() });
    });
    return { title: group.getAttribute('data-title'), pages: out };
  }

  function init() {
    teardown();
    var area = document.getElementById('content-area');
    var container = document.getElementById('content-container');
    if (!area || !container) return;
    var path = norm(location.pathname);
    var g = groupPages(path);
    if (!g) return;
    var index = -1;
    g.pages.forEach(function (p, i) { if (p.path === path) index = i; });
    if (index < 0 || index === g.pages.length - 1) return;

    flow = {
      area: area,
      container: container,
      group: g.title,
      start: path,
      queue: g.pages.slice(index + 1),
      sections: [{ path: path, el: area.parentElement, title: document.title }],
      loading: false,
      current: path
    };
    document.documentElement.classList.add('ins-flow');

    var sentinel = document.createElement('div');
    sentinel.className = 'ins-flow-sentinel';
    sentinel.innerHTML = '<span class="ins-flow-loading">Loading the next page of ' + escapeHtml(g.title) + '…</span>';
    container.appendChild(sentinel);
    flow.sentinel = sentinel;

    flow.io = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) loadNext();
    }, { rootMargin: '0px 0px 1200px 0px' });
    flow.io.observe(sentinel);
  }

  function teardown() {
    if (!flow) return;
    if (flow.io) flow.io.disconnect();
    document.querySelectorAll('.ins-flow-section, .ins-flow-sentinel').forEach(function (el) { el.remove(); });
    document.querySelectorAll('#navigation-items .ins-spy').forEach(function (el) { el.classList.remove('ins-spy'); });
    document.documentElement.classList.remove('ins-flow', 'ins-spy-other');
    flow = null;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  // Ids that belong to the page frame; repeated copies would confuse Mintlify's own scripts.
  var FRAME_IDS = /^(content-area|content|header|page-title|page-context-menu.*|pagination|footer|content-side-layout|ask-assistant-code-block-button|base-ui-.*|_r_.*)$/;

  function buildSection(page, html) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    var area = doc.getElementById('content-area');
    if (!area) return null;
    var side = doc.getElementById('content-side-layout');
    ['#pagination', '#page-context-menu', '[data-layout-item="feedback"]', 'footer', 'script', 'style'].forEach(function (sel) {
      area.querySelectorAll(sel).forEach(function (el) { el.remove(); });
    });
    [area, side].forEach(function (root) {
      if (!root) return;
      root.querySelectorAll('[id]').forEach(function (el) { if (FRAME_IDS.test(el.id)) el.removeAttribute('id'); });
    });

    var section = document.createElement('section');
    section.className = 'ins-flow-section';
    section.dataset.path = page.path;
    section.setAttribute('aria-label', page.title);
    var main = document.createElement('div');
    main.className = 'ins-flow-main';
    main.innerHTML = area.innerHTML;
    section.appendChild(main);
    if (side && side.querySelector('pre')) {
      var aside = document.createElement('aside');
      aside.className = 'ins-flow-side';
      aside.innerHTML = side.innerHTML;
      section.appendChild(aside);
    }
    return { el: section, title: doc.title || page.title };
  }

  function loadNext() {
    if (!flow || flow.loading) return;
    var page = flow.queue.shift();
    if (!page) { finish(); return; }
    flow.loading = true;
    var f = flow;
    fetch(page.path, { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.text() : Promise.reject(r.status); })
      .then(function (html) {
        if (f !== flow) return;
        var built = buildSection(page, html);
        if (built) {
          f.container.insertBefore(built.el, f.sentinel);
          f.sections.push({ path: page.path, el: built.el, title: built.title });
          window.dispatchEvent(new Event('ins:flow-section'));
        }
      })
      .catch(function () {})
      .then(function () {
        if (f !== flow) return;
        f.loading = false;
        if (!f.queue.length) { finish(); return; }
        // Keep going while the end of the page is still close.
        var r = f.sentinel.getBoundingClientRect();
        if (r.top < window.innerHeight + 1200) loadNext();
      });
  }

  function finish() {
    if (!flow || !flow.sentinel) return;
    flow.sentinel.innerHTML = '<span class="ins-flow-end">End of ' + escapeHtml(flow.group) + '</span>';
    if (flow.io) flow.io.disconnect();
  }

  // Scroll spy: highlight the section in view and keep the address bar in step.
  var ticking = false;
  function onScroll() {
    if (ticking || !flow) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      if (!flow) return;
      var line = window.innerHeight * 0.3;
      var cur = flow.sections[0];
      flow.sections.forEach(function (s) {
        if (s.el.getBoundingClientRect().top <= line) cur = s;
      });
      if (cur.path !== flow.current) select(cur);
    });
  }

  function select(section) {
    flow.current = section.path;
    document.querySelectorAll('#navigation-items .ins-spy').forEach(function (el) { el.classList.remove('ins-spy'); });
    var a = linkFor(section.path);
    var other = section.path !== flow.start;
    document.documentElement.classList.toggle('ins-spy-other', other);
    if (a && other) {
      a.parentElement.classList.add('ins-spy');
      var box = a.getBoundingClientRect();
      var sidebar = document.getElementById('sidebar-content') || document.getElementById('sidebar');
      if (sidebar) {
        var sb = sidebar.getBoundingClientRect();
        if (box.top < sb.top + 40 || box.bottom > sb.bottom - 40) a.scrollIntoView({ block: 'nearest' });
      }
    }
    try { history.replaceState(history.state, '', section.path); } catch (e) {}
    if (section.title) document.title = section.title;
  }

  function scrollToSection(section) {
    var top = section === flow.sections[0] ? 0 :
      section.el.getBoundingClientRect().top + window.scrollY - 110;
    window.scrollTo({ top: top, behavior: 'smooth' });
  }

  // Sidebar clicks on loaded sections scroll instead of navigating.
  document.addEventListener('click', function (e) {
    if (!flow || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    var a = e.target.closest && e.target.closest('#navigation-items a[href]');
    if (!a) return;
    var path = norm(a.getAttribute('href'));
    var hit = flow.sections.filter(function (s) { return s.path === path; })[0];
    if (!hit) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    scrollToSection(hit);
  }, true);

  // Copy buttons inside loaded sections.
  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('.ins-flow-section button');
    if (!btn || !/copy/i.test(btn.getAttribute('aria-label') || btn.textContent || '')) return;
    var block = btn.closest('.code-block, [class*="code-block"], .ins-flow-side, div');
    var pre = block && (block.querySelector('pre') || btn.parentElement.closest('div').querySelector('pre'));
    if (pre && navigator.clipboard) navigator.clipboard.writeText(pre.innerText);
  });

  window.addEventListener('scroll', onScroll, { passive: true });

  // Start again whenever Mintlify swaps the page.
  var lastArea = null;
  var timer = null;
  function check() {
    var area = document.getElementById('content-area');
    if (area !== lastArea) {
      lastArea = area;
      clearTimeout(timer);
      timer = setTimeout(init, 250);
    } else if (!flow && area && navItems() && !check.tried) {
      check.tried = true;
      clearTimeout(timer);
      timer = setTimeout(init, 250);
    }
  }
  new MutationObserver(function () {
    if (document.getElementById('content-area') !== lastArea) check.tried = false;
    check();
  }).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('mintlify:navigate', function () { lastArea = null; check.tried = false; check(); });
  check();
})();
