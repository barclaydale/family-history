/* Every tag in the archive that touches a person, story or place, and what each one leads to. */
(function () {
  var FH = window.FH, T = FH.tags || {};
  function using(kind, tag) {
    return Object.keys(T[kind] || {}).filter(function (id) { return T[kind][id].indexOf(tag) !== -1; });
  }
  function section(title, links) {
    return links.length ? '<div class="section"><h2>' + title + '</h2><ul class="linklist">' +
      links.map(function (l) { return "<li>" + l + "</li>"; }).join("") + "</ul></div>" : "";
  }
  function renderTag(main, tag) {
    var name = FH.tagLabel(tag), n = (T.counts || {})[tag];
    document.title = name + " · Mueller Family History";
    main.innerHTML = '<div class="wrap page-head"><p class="eyebrow"><a href="tags.html">Tags</a></p><h1>' + FH.esc(name) + "</h1>" +
      '<p class="lede">' + (n ? n.toLocaleString("en-US") + (n === 1 ? " archive item has" : " archive items have") + " this tag. In the Archive Catalog, search the Topics column for “" + FH.esc(tag) + "”." : "No archive items have this tag.") + "</p>" +
      section("Stories", using("stories", tag).map(function (id) { var s = FH.story(id); return '<a class="title" href="' + FH.storyHref(id) + '">' + FH.esc(s.title) + '</a> <span class="dates">' + FH.esc(s.years) + "</span>"; })) +
      section("People", using("people", tag).map(FH.person).sort(FH.byBirth).map(function (p) { return FH.personLink(p); })) +
      section("Places", using("places", tag).map(function (id) { return '<a class="title" href="' + FH.placeHref(id) + '">' + FH.esc(FH.place(id).name) + "</a>"; })) + "</div>";
  }
  function renderAll(main) {
    var all = Object.keys(T.counts || {}).sort(function (a, b) { return FH.tagLabel(a).localeCompare(FH.tagLabel(b)); });
    main.innerHTML = '<div class="wrap page-head"><p class="eyebrow">Browse by subject</p><h1>Tags</h1>' +
      '<p class="lede">These subjects come from the archive’s own files. Pick one to see the people, stories and places it connects.</p>' +
      '<p><input type="search" id="tag-search" placeholder="Search tags" aria-label="Search tags"></p><div class="tagset" id="tag-list"></div><p class="empty" id="tag-none" hidden>No tags match that.</p></div>';
    var list = document.getElementById("tag-list"), box = document.getElementById("tag-search");
    function draw() {
      var q = box.value.trim().toLowerCase();
      var hit = all.filter(function (t) { return FH.tagLabel(t).toLowerCase().indexOf(q) !== -1; });
      list.innerHTML = hit.map(function (t) { return '<a class="chip tagchip" href="' + FH.tagHref(t) + '">' + FH.esc(FH.tagLabel(t)) + ' <span class="muted">' + T.counts[t] + "</span></a>"; }).join("");
      document.getElementById("tag-none").hidden = !!hit.length;
    }
    box.addEventListener("input", draw);
    draw();
  }
  document.addEventListener("DOMContentLoaded", function () {
    var main = document.getElementById("tags-main"), tag = FH.param("tag");
    tag ? renderTag(main, tag) : renderAll(main);
  });
})();
