/* Click a field in a request/response example to jump to its description. */
(function () {
  if (window.__insFieldJump) return;
  window.__insFieldJump = true;

  var KEY_RE = /^\s*"([^"]+)"\s*:/;
  var OPEN_RE = /^(\s*)"([^"]+)"\s*:\s*([\[{])\s*$/;

  function kebab(s) {
    return s.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/[_\s]+/g, "-").toLowerCase();
  }
  function indent(t) { return t.match(/^\s*/)[0].length; }

  function lineOf(node) {
    while (node && node !== document) {
      if (node.classList && node.classList.contains("line") && node.closest("pre")) return node;
      node = node.parentNode;
    }
    return null;
  }

  function pathFor(line) {
    var text = line.textContent;
    var m = text.match(KEY_RE);
    if (!m) return null;
    var parts = [kebab(m[1])];
    var level = indent(text);
    var prev = line.previousElementSibling;
    while (prev && level > 0) {
      var t = prev.textContent;
      if (t.trim() && indent(t) < level) {
        var o = t.match(OPEN_RE);
        if (o) {
          if (o[3] === "[") parts.unshift("items");
          parts.unshift(kebab(o[2]));
        }
        level = indent(t);
      }
      prev = prev.previousElementSibling;
    }
    return parts;
  }

  function isResponse(pre) {
    var block = pre.closest('[data-component-part="code-block-root"]') || pre;
    var group = block.parentElement && block.parentElement.closest("div[id^='base-ui']");
    var txt = (group || block).textContent || "";
    return !/curl|--data|requests\.|fetch\(|http\.|Request\(|payload/i.test(txt);
  }

  function findTarget(line) {
    var parts = pathFor(line);
    if (!parts) return null;
    var pre = line.closest("pre");
    var prefixes = isResponse(pre) ? ["response", "body"] : ["body", "response"];
    for (var p = 0; p < prefixes.length; p++) {
      for (var i = 0; i < parts.length; i++) {
        var id = prefixes[p] + "-" + parts.slice(i).join("-");
        var el = document.getElementById(id) || document.querySelector('[id^="' + id + '-one-of"]');
        if (el) return el;
      }
    }
    return null;
  }

  document.addEventListener("mouseover", function (e) {
    var line = lineOf(e.target);
    if (!line || line.__insChecked) return;
    line.__insChecked = true;
    if (findTarget(line)) line.classList.add("ins-jump");
  });

  document.addEventListener("click", function (e) {
    var line = lineOf(e.target);
    if (!line) return;
    if (window.getSelection && String(window.getSelection()).length > 0) return;
    var target = findTarget(line);
    if (!target) return;
    var box = target.parentElement || target;
    var details = box.closest("details");
    if (details && !details.open) details.open = true;
    box.scrollIntoView({ behavior: "smooth", block: "center" });
    box.classList.remove("ins-flash");
    void box.offsetWidth;
    box.classList.add("ins-flash");
    setTimeout(function () { box.classList.remove("ins-flash"); }, 2200);
  });
})();
