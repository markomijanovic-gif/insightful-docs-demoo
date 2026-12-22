/*
 * Builds the top of the sidebar on wide screens, the way the Stripe API reference does:
 * a row with the Insightful logo, an "API" label and a light/dark switch, and under it
 * "Find anything" (the custom search, search.js) and "Ask AI" (Mintlify's assistant).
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

  function isDark() { return document.documentElement.classList.contains('dark'); }

  // Switch theme through Mintlify's own theme menu so its saved preference stays in sync.
  function toggleTheme() {
    var want = isDark() ? 'light' : 'dark';
    var trigger = document.getElementById('theme-preference-menu-trigger');
    if (!trigger) return;
    document.documentElement.classList.add('ins-theme-switching');
    trigger.click();
    var tries = 0;
    (function pick() {
      var item = document.getElementById('theme-preference-menu-item-' + want);
      if (item) {
        item.click();
        setTimeout(function () { document.documentElement.classList.remove('ins-theme-switching'); syncSwitch(); }, 60);
      } else if (tries++ < 20) {
        setTimeout(pick, 25);
      } else {
        document.documentElement.classList.remove('ins-theme-switching');
      }
    })();
  }

  function syncSwitch() {
    var sw = document.querySelector('#ins-side-brand .ins-theme-switch');
    if (sw) sw.setAttribute('aria-checked', String(isDark()));
  }

  function brandRow() {
    var row = document.createElement('div');
    row.id = 'ins-side-brand';
    row.innerHTML =
      '<a href="/" class="ins-brand" aria-label="Insightful API home">' +
      '<img class="ins-logo-light" src="/logo/light.png" alt="Insightful" />' +
      '<img class="ins-logo-dark" src="/logo/dark.png" alt="Insightful" />' +
      '<span>API</span></a>' +
      '<button type="button" role="switch" class="ins-theme-switch" aria-label="Dark theme">' +
      '<span class="ins-knob"></span></button>';
    row.querySelector('.ins-theme-switch').addEventListener('click', toggleTheme);
    return row;
  }

  function ensure() {
    var nav = document.getElementById('navigation-items');
    if (!nav || !nav.parentElement) return;
    var box = document.getElementById('ins-side-tools');
    var host = nav.parentElement;
    var first = document.getElementById('ins-version-filter') || nav;
    var brandEl = document.getElementById('ins-side-brand');
    if (box && brandEl && brandEl.parentElement === host && host.firstElementChild === brandEl && brandEl.nextElementSibling === box) return;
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
    var brand = document.getElementById('ins-side-brand') || brandRow();
    if (brand.nextElementSibling !== box) host.insertBefore(brand, box);
    syncSwitch();
  }

  new MutationObserver(syncSwitch).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  var timer = null;
  new MutationObserver(function () { clearTimeout(timer); timer = setTimeout(ensure, 100); })
    .observe(document.body, { childList: true, subtree: true });
  window.addEventListener('mintlify:navigate', ensure);
  ensure();
})();
