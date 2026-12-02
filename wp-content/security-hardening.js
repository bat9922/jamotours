/*
 * Browser-side defence in depth for the static site.
 *
 * Response headers at the CDN are the primary controls.  This small, local
 * script covers the parts a static GitHub Pages export cannot express itself:
 * it prevents reverse-tabnabbing and neutralises dangerous link protocols in
 * markup added by plugins after the original page has loaded.
 */
(function () {
  "use strict";

  function protectLink(link) {
    var href = (link.getAttribute("href") || "").trim();
    if (/^(?:javascript|vbscript):/i.test(href)) {
      link.removeAttribute("href");
      link.setAttribute("aria-disabled", "true");
      link.tabIndex = -1;
      return;
    }

    if (link.target === "_blank") {
      var rel = (link.getAttribute("rel") || "").split(/\s+/);
      if (rel.indexOf("noopener") === -1) rel.push("noopener");
      if (rel.indexOf("noreferrer") === -1) rel.push("noreferrer");
      link.setAttribute("rel", rel.join(" ").trim());
    }

    if (/^https?:/i.test(href)) {
      link.referrerPolicy = "strict-origin-when-cross-origin";
    }
  }

  function protectLinks(root) {
    if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;
    if (root.matches && root.matches("a, area")) protectLink(root);
    var links = root.querySelectorAll ? root.querySelectorAll("a, area") : [];
    for (var i = 0; i < links.length; i += 1) protectLink(links[i]);
  }

  function denyFraming() {
    if (window.top === window.self) return;

    // This complements CSP frame-ancestors/X-Frame-Options at the CDN.  Hide
    // the document first so a framing attacker cannot read or overlay it if a
    // legacy browser ignores those response headers.
    document.documentElement.style.setProperty("display", "none", "important");
    try {
      window.top.location = window.self.location;
    } catch (error) {
      // Cross-origin frame navigation can be blocked by the browser.  Keeping
      // the document hidden is the safe fallback.
    }
  }

  denyFraming();
  protectLinks(document);

  var observer = new MutationObserver(function (records) {
    for (var i = 0; i < records.length; i += 1) {
      for (var j = 0; j < records[i].addedNodes.length; j += 1) {
        protectLinks(records[i].addedNodes[j]);
      }
    }
  });

  if (document.documentElement) {
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
}());
