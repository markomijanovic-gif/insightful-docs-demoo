/*
 * Puts "Find anything" (the custom search, search.js) and "Ask AI" (Mintlify's assistant)
 * at the top of the sidebar on wide screens, the way the Stripe API reference does.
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

  var timer = null;
  new MutationObserver(function () { clearTimeout(timer); timer = setTimeout(ensure, 100); })
    .observe(document.body, { childList: true, subtree: true });
  window.addEventListener('mintlify:navigate', ensure);
  ensure();
})();
