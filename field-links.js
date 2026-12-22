/*
 * Click a key in a JSON example on an API reference page to jump to that field's description.
 * Mintlify gives every documented field an id such as "response-data-items-team-id",
 * "body-employee-id" or "parameter-team-id". On object pages (MDX <ResponseField>) the ids
 * look like "param-team-id" instead. This script works out the JSON path of each key,
 * turns the key into a link, and scrolls to the matching field when it is clicked.
 */
(function () {
  if (window.__insFieldLinks) return;
  window.__insFieldLinks = true;

  var timer = null;
  function schedule() { clearTimeout(timer); timer = setTimeout(scan, 150); }

  var kebab = function (s) {
    return String(s)
      .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
      .replace(/[^A-Za-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase();
  };

  function findField(path, prefixes, root) {
    root = root || document;
    var tail = path.map(kebab).join('-');
    for (var i = 0; i < prefixes.length; i++) {
      var id = prefixes[i] + '-' + tail;
      var el = root.querySelector('[id="' + id + '"]');
      if (el) return el;
      // Some fields get a suffix, for example "response-next-cursor-one-of-0".
      el = root.querySelector('[id^="' + id + '-"]');
      if (el) return el;
    }
    // Object pages written in MDX give each <ResponseField> an id such as "param-team-id",
    // using the field name alone, so nested fields are told apart by their parent fields.
    var el2 = findParam(path, root);
    if (el2) return el2;
    // Fall back to the last key alone, for examples that do not mirror the schema exactly.
    var last = kebab(path[path.length - 1]);
    var any = root.querySelectorAll('[id$="-' + last + '"]');
    for (var j = 0; j < any.length; j++) {
      if (/^(response|body|parameter)-/.test(any[j].id)) return any[j];
    }
    return null;
  }

  function paramParents(el) {
    var names = [];
    var box = el.closest('.field');
    var up = box && box.parentElement ? box.parentElement.closest('.field') : null;
    while (up) {
      var head = up.querySelector(':scope > [id^="param-"]');
      if (head) names.unshift(head.id.slice(6));
      up = up.parentElement ? up.parentElement.closest('.field') : null;
    }
    return names.join('/');
  }

  function findParam(path, root) {
    var keys = path.filter(function (p) { return p !== 'items'; }).map(kebab);
    var leaf = keys[keys.length - 1];
    var all = (root || document).querySelectorAll('[id="param-' + leaf + '"]');
    if (!all.length) return null;
    var want = keys.slice(0, -1).join('/');
    for (var i = 0; i < all.length; i++) {
      if (paramParents(all[i]) === want) return all[i];
    }
    return all.length === 1 ? all[0] : null;
  }

  function jump(path, prefixes, root) {
    var el = findField(path, prefixes, root);
    if (!el) return false;
    var box = el.closest('.primitive-param-field') || el.closest('.field') || el;
    // Open any collapsed parent sections first.
    var details = box.closest('details');
    while (details) {
      details.open = true;
      details = details.parentElement && details.parentElement.closest('details');
    }
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    box.classList.remove('ins-field-flash');
    void box.offsetWidth;
    box.classList.add('ins-field-flash');
    try { history.replaceState(null, '', '#' + el.id); } catch (e) {}
    return true;
  }

  function prefixesFor(pre) {
    var isRequest = /curl|--data|requests\.|fetch\(/.test(pre.textContent || '');
    return isRequest ? ['body', 'response', 'parameter'] : ['response', 'body', 'parameter'];
  }

  function linkify(pre) {
    if (pre.dataset.insKeys) return;
    var lines = pre.querySelectorAll('span.line');
    if (!lines.length) return;
    var text = pre.textContent || '';
    if (!/^\s*[\[{]/.test(text) && !/-d '|--data/.test(text)) return;
    var found = 0;
    pre.dataset.insKeys = '1';
    var prefixes = prefixesFor(pre);
    // Pages loaded below the current one (group-flow.js) look up fields in their own section.
    var root = pre.closest('.ins-flow-section') || document;
    var stack = [];
    lines.forEach(function (line) {
      var raw = line.textContent || '';
      var indent = raw.match(/^\s*/)[0].length;
      var body = raw.trim();
      while (stack.length && stack[stack.length - 1].indent >= indent && !/^[\]}]/.test(body)) stack.pop();
      if (/^[\]}]/.test(body)) {
        while (stack.length && stack[stack.length - 1].indent > indent) stack.pop();
        if (stack.length && stack[stack.length - 1].indent === indent) stack.pop();
        return;
      }
      var m = body.match(/^"([^"]+)"\s*:\s*(.*)$/);
      if (!m) {
        if (/^[\[{]$/.test(body)) stack.push({ indent: indent, keys: body === '[' ? ['items'] : [] });
        return;
      }
      var key = m[1];
      var rest = m[2];
      var parent = [];
      stack.forEach(function (s) { parent = parent.concat(s.keys); });
      var path = parent.concat(key);
      if (/^\[\s*$/.test(rest)) stack.push({ indent: indent, keys: [key, 'items'] });
      else if (/^\{\s*$/.test(rest)) stack.push({ indent: indent, keys: [key] });

      if (!findField(path, prefixes, root)) return;
      var tokens = line.querySelectorAll('span');
      for (var i = 0; i < tokens.length; i++) {
        var tk = tokens[i];
        if (tk.children.length) continue;
        var tt = tk.textContent;
        var trimmed = tt.replace(/^\s+/, '');
        if (trimmed === '"' + key + '"' || trimmed === key) {
          var lead = tt.slice(0, tt.length - trimmed.length);
          var a = document.createElement('span');
          a.textContent = trimmed;
          a.className = 'ins-key';
          a.setAttribute('role', 'link');
          a.setAttribute('tabindex', '0');
          a.setAttribute('title', 'Go to ' + path.filter(function (p) { return p !== 'items'; }).join('.'));
          a.dataset.insPath = JSON.stringify(path);
          a.dataset.insPrefixes = prefixes.join(',');
          tk.textContent = lead;
          tk.appendChild(a);
          found++;
          break;
        }
      }
    });
    // Field descriptions can render after the examples; try again later if nothing matched.
    if (!found) {
      var tries = +(pre.dataset.insTries || 0) + 1;
      pre.dataset.insTries = tries;
      if (tries < 5) { delete pre.dataset.insKeys; setTimeout(schedule, 400); }
    }
  }

  function scan() {
    if (!document.querySelector('.primitive-param-field, [id^="response-"], [id^="body-"], [id^="param-"]')) return;
    document.querySelectorAll('pre').forEach(linkify);
  }

  function onActivate(e) {
    var k = e.target.closest && e.target.closest('.ins-key');
    if (!k) return;
    if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    jump(JSON.parse(k.dataset.insPath), k.dataset.insPrefixes.split(','), k.closest('.ins-flow-section') || document);
  }

  document.addEventListener('click', onActivate, true);
  document.addEventListener('keydown', onActivate, true);

  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('mintlify:navigate', schedule);
  scan();
})();
