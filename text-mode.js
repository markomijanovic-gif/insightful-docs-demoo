/*
 * Adds a third display mode, "Azat Mode", to the theme menu next to Light and Dark.
 * Azat Mode is a text-only view: it drops every color, image and icon and shows the page as plain black text on white.
 * The choice is kept in localStorage, so it stays on across pages and visits.
 */
(function () {
  if (window.__insTextMode) return;
  window.__insTextMode = true;

  var KEY = 'ins-text-mode';
  var root = document.documentElement;

  function isOn() {
    try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; }
  }

  function set(on) {
    try { on ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY); } catch (e) {}
    root.classList.toggle('ins-text-mode', on);
  }

  root.classList.toggle('ins-text-mode', isOn());

  var ICON =
    '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="size-4 shrink-0">' +
    '<path d="M4 7V5h16v2"/><path d="M12 5v14"/><path d="M9 19h6"/></svg>';

  function closeMenu() {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    var trigger = document.getElementById('theme-preference-menu-trigger');
    if (trigger && trigger.getAttribute('aria-expanded') === 'true') trigger.click();
  }

  function addItem(menu) {
    if (menu.querySelector('[data-theme-preference="text"]')) return;
    var template = menu.querySelector('[data-theme-preference="system"]') ||
      menu.querySelector('[data-theme-preference]');
    if (!template) return;
    var item = template.cloneNode(true);
    item.id = 'theme-preference-menu-item-text';
    item.setAttribute('data-theme-preference', 'text');
    item.setAttribute('data-testid', 'theme-preference-text');
    item.removeAttribute('data-active');
    var icon = item.querySelector('div svg');
    if (icon) icon.outerHTML = ICON;
    var label = item.querySelector('div span');
    if (label) label.textContent = 'Azat Mode';
    var sr = item.querySelector('.sr-only');
    if (sr) sr.textContent = 'Switch to Azat Mode (text only)';
    item.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      set(true);
      closeMenu();
    });
    menu.appendChild(item);

    // Picking System, Light or Dark leaves text only mode.
    menu.querySelectorAll('[data-theme-preference]:not([data-theme-preference="text"])').forEach(function (el) {
      el.addEventListener('click', function () { set(false); });
    });
    mark(menu);
  }

  // Show the check mark on the item that is in effect.
  function mark(menu) {
    var on = isOn();
    menu.querySelectorAll('[data-theme-preference]').forEach(function (el) {
      var mine = el.getAttribute('data-theme-preference') === 'text';
      el.classList.toggle('ins-tm-active', mine ? on : false);
      el.classList.toggle('ins-tm-inactive', !mine && on);
    });
  }

  new MutationObserver(function () {
    var menu = document.getElementById('theme-preference-menu-content');
    if (menu) addItem(menu);
    root.classList.toggle('ins-text-mode', isOn());
  }).observe(document.body, { childList: true, subtree: true });
})();
