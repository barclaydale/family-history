/* Header, footer, and the people-search box that every page shares. */
(function () {
  var FH = window.FH;

  /* The site name links to the family tree, so the tree has no tab of its own. */
  var NAV = [
    { href: "people.html", label: "People", page: "people" },
    { href: "stories.html", label: "Stories", page: "stories" },
    { href: "places.html", label: "Places", page: "places" },
    { href: "document.html", label: "Documents", page: "documents" },
    { href: "map.html", label: "Map", page: "map" },
    { label: "Tasks", items: [
      { href: "proof.html", label: "Needs proof", page: "proof" },
      { href: "photos.html", label: "Add context", page: "photos" },
      { href: "approvals.html", label: "Approvals", page: "approvals" },
      { href: "restructure.html", label: "Contradictions", page: "review" },
      { href: "checks.html", label: "Names and dates", page: "checks" },
      { href: "progress.html", label: "Progress", page: "progress" },
    ] },
  ];

  var MARK = '<svg class="mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" ' +
    'stroke-linecap="round" aria-hidden="true"><path d="M12 21V9"/><path d="M12 13 7.5 9.5"/>' +
    '<path d="M12 13l4.5-3.5"/><path d="M12 9c0-3 2-5 5-5 0 3-2 5-5 5z"/>' +
    '<path d="M12 9C12 6 10 4 7 4c0 3 2 5 5 5z"/><path d="M8 21h8"/></svg>';

  function header() {
    var page = document.body.dataset.page;
    function link(n) {
      return '<a href="' + n.href + '"' + (n.page === page ? ' aria-current="page"' : "") + ">" + FH.esc(n.label) + "</a>";
    }
    var links = NAV.map(function (n) {
      if (!n.items) return link(n);
      var here = n.items.some(function (x) { return x.page === page; });
      return '<div class="nav-menu"><button type="button" aria-expanded="false" aria-controls="nav-tasks"' + (here ? ' class="here"' : "") + ">" + FH.esc(n.label) +
        '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="m2.5 4.5 3.5 3.5 3.5-3.5"/></svg></button><div class="nav-drop" id="nav-tasks" hidden>' + n.items.map(link).join("") + "</div></div>";
    }).join("");
    return '<div class="bar"><a class="brand" href="index.html"' + (page === "tree" ? ' aria-current="page"' : "") + ">" + MARK +
      "Mueller Family History</a>" +
      '<nav class="site-nav" aria-label="Main">' + links + "</nav></div>";
  }

  /* Opens on a click or tap; closes on a second one, a click elsewhere, Escape, or tabbing past it. */
  function menu(box) {
    var button = box.querySelector("button"), drop = box.querySelector(".nav-drop");
    function set(open) {
      drop.hidden = !open; button.setAttribute("aria-expanded", String(open));
      drop.classList.remove("from-left");
      if (open && drop.getBoundingClientRect().left < 8) drop.classList.add("from-left"); // on phones the button can sit at the left edge
    }
    button.addEventListener("click", function () { set(drop.hidden); });
    document.addEventListener("click", function (e) { if (!box.contains(e.target)) set(false); });
    box.addEventListener("focusout", function (e) { if (e.relatedTarget && !box.contains(e.relatedTarget)) set(false); });
    box.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !drop.hidden) { set(false); button.focus(); }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      set(true);
      var all = Array.from(drop.children), at = all.indexOf(document.activeElement) + (e.key === "ArrowDown" ? 1 : -1);
      all[(at + all.length) % all.length].focus();
    });
    window.addEventListener("pageshow", function () { set(false); }); // also after the Back button
  }

  function footer() {
    return '<div class="bar"><span>Compiled from <i>Mueller History in Milwaukee &amp; Waukesha ' +
      "Counties</i> (v.1) and the family archive. <a href=\"confidence.html\">How sure are we?</a></span></div>";
  }

  document.addEventListener("DOMContentLoaded", function () {
    var h = document.getElementById("site-header");
    if (h) { h.innerHTML = header(); h.querySelectorAll(".nav-menu").forEach(menu); }
    var f = document.getElementById("site-footer");
    if (f) { f.className = "site-footer"; f.innerHTML = footer(); }
  });

  /* Shared person search, used by the tree page and the People page. */
  FH.matchPeople = function (query) {
    if (!query.trim()) return [];
    return FH.people.filter(function (p) { return FH.nameMatches(p, query); }).sort(FH.byBirth);
  };
})();
