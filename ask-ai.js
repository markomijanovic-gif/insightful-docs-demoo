/*
 * "Ask AI" button next to the search bar.
 * Opens a small panel where the reader types a question, then sends it to Claude or ChatGPT
 * together with the current page and the docs' llms-full.txt, so the answer is grounded in these docs.
 * When the Mintlify assistant is turned on (Pro plan), its own entry appears and this button hides itself.
 */
(function () {
  if (window.__insAskAi) return;
  window.__insAskAi = true;

  var SPARK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3l1.8 4.9L18.7 9.7l-4.9 1.8L12 16.4l-1.8-4.9L5.3 9.7l4.9-1.8L12 3z" fill="currentColor"/><path d="M19 14l.9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14z" fill="currentColor"/></svg>';

  function prompt(q) {
    var origin = location.origin;
    return 'Answer using the Insightful API documentation at ' + origin +
      ' (full text: ' + origin + '/llms-full.txt). I am reading ' + location.href +
      '.\n\nQuestion: ' + q;
  }

  function panel() {
    var p = document.getElementById('ins-ask-panel');
    if (p) return p;
    p = document.createElement('div');
    p.id = 'ins-ask-panel';
    p.hidden = true;
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', 'Ask AI about these docs');
    p.innerHTML =
      '<form>' +
      '<label for="ins-ask-q">Ask a question about the Insightful API</label>' +
      '<textarea id="ins-ask-q" rows="3" placeholder="How do I export last week\'s time entries to CSV?"></textarea>' +
      '<div class="ins-ask-row">' +
      '<button type="submit" data-to="claude" class="ins-ask-primary">Ask Claude</button>' +
      '<button type="button" data-to="chatgpt">Ask ChatGPT</button>' +
      '<span>Opens in a new tab with this page as context</span>' +
      '</div></form>';
    document.body.appendChild(p);
    var ta = p.querySelector('textarea');
    var send = function (to) {
      var q = ta.value.trim();
      if (!q) { ta.focus(); return; }
      var u = to === 'chatgpt'
        ? 'https://chatgpt.com/?q=' + encodeURIComponent(prompt(q))
        : 'https://claude.ai/new?q=' + encodeURIComponent(prompt(q));
      window.open(u, '_blank', 'noopener');
      close();
    };
    p.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); send('claude'); });
    p.querySelector('[data-to="chatgpt"]').addEventListener('click', function () { send('chatgpt'); });
    ta.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send('claude'); }
      if (e.key === 'Escape') close();
    });
    return p;
  }

  function close() {
    var p = document.getElementById('ins-ask-panel');
    if (p) p.hidden = true;
    var b = document.getElementById('ins-ask-btn');
    if (b) b.setAttribute('aria-expanded', 'false');
  }

  function open(btn) {
    var p = panel();
    var r = btn.getBoundingClientRect();
    p.style.top = (r.bottom + 8) + 'px';
    p.style.left = Math.max(12, Math.min(r.left, window.innerWidth - 392)) + 'px';
    p.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    p.querySelector('textarea').focus();
  }

  function mount() {
    var search = document.querySelector('[data-layout-item="search-entry"]');
    var existing = document.getElementById('ins-ask-btn');
    var nativeAssistant = document.querySelector('[data-layout-item="assistant-entry"]');
    if (nativeAssistant) { if (existing) existing.remove(); return; }
    if (!search || (existing && existing.isConnected && existing.previousElementSibling === search)) return;
    if (existing) existing.remove();
    var b = document.createElement('button');
    b.id = 'ins-ask-btn';
    b.type = 'button';
    b.setAttribute('aria-haspopup', 'dialog');
    b.setAttribute('aria-expanded', 'false');
    b.innerHTML = '<span>Ask AI</span>' + SPARK;
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      var p = document.getElementById('ins-ask-panel');
      if (p && !p.hidden) close(); else open(b);
    });
    search.insertAdjacentElement('afterend', b);
  }

  document.addEventListener('click', function (e) {
    var p = document.getElementById('ins-ask-panel');
    if (p && !p.hidden && !p.contains(e.target) && e.target.id !== 'ins-ask-btn') close();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  window.addEventListener('resize', close);

  var t = null;
  new MutationObserver(function () { clearTimeout(t); t = setTimeout(mount, 100); })
    .observe(document.body, { childList: true, subtree: true });
  window.addEventListener('mintlify:navigate', mount);
  mount();
})();
