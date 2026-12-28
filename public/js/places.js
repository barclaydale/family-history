/* Two pages in one file: the place index (places.html) and a single place (place.html). */
(function () {
  var FH = window.FH;
  var records = function (id) {
    return (FH.presence || []).filter(function (p) { return p.placeId === id; })
      .sort(function (a, b) { return a.startYear - b.startYear; });
  };
  var years = function (p) { return p.startYear === p.endYear ? p.startYear : p.startYear + "–" + p.endYear; };

  function renderIndex(main) {
    var places = FH.places.map(function (p) { return { p: p, r: records(p.id) }; })
      .sort(function (a, b) { return (a.r[0] ? a.r[0].startYear : 9999) - (b.r[0] ? b.r[0].startYear : 9999); });
    main.innerHTML = '<div class="wrap page-head"><p class="eyebrow">Where it happened</p><h1>Places</h1>' +
      '<p class="lede">Every place in the record, in the order the family reached it. To watch the years go by, <a href="map.html">open the map</a>.</p>' +
      '<hr class="rule-orn"><ul class="story-list">' + places.map(function (x) {
        return '<li class="card"><h3><a href="' + FH.placeHref(x.p.id) + '">' + FH.esc(x.p.name) + "</a>" +
          (x.r[0] ? ' <span class="dates story-years">from ' + x.r[0].startYear + "</span>" : "") + "</h3>" +
          '<p class="summary">' + FH.esc(x.p.blurb) + "</p>" + FH.tallyBar(x.r) + "</li>";
      }).join("") + "</ul></div>";
  }

  function render(main, pl) {
    document.title = pl.name + " · Mueller Family History";
    var recs = records(pl.id);
    var stories = FH.stories.filter(function (s) { return (s.placeIds || []).indexOf(pl.id) !== -1; });
    var photos = FH.photos.filter(function (p) { return p.placeId === pl.id; });
    main.innerHTML = '<div class="wrap"><div class="story-head"><p class="eyebrow"><a href="places.html">Places</a></p><h1>' +
      FH.esc(pl.name) + '</h1><p class="lede">' + FH.esc(pl.blurb) + "</p>" +
      '<p class="muted">' + FH.esc(pl.modern) + (pl.approx ? " · Map position is approximate" : "") + "</p>" + FH.tallyBar(recs) +
      '</div><hr class="rule-orn"><div class="cols"><div><div class="section"><h2>Who was here, and when</h2>' +
      (recs.length ? '<ul class="linklist">' + recs.map(function (r) {
        return '<li data-ctx="rec:' + r.n + '"><div class="place-row"><span class="yrs">' + years(r) + '</span><span><span class="title">' + FH.esc(r.label) + "</span> " +
          FH.conf(r, true) + '<span class="sub">' + r.personIds.map(FH.person).filter(Boolean).map(function (p) {
            return FH.personLink(p, { dates: false });
          }).join(", ") + "</span></span></div></li>";
      }).join("") + "</ul>" : '<p class="empty">No dated records for this place yet.</p>') + "</div>" +
      (photos.length ? '<div class="section"><h2>Photographs</h2>' + FH.gallery(photos) + "</div>" : "") +
      '</div><div><div class="section"><h3>Tags</h3>' + FH.tagsHtml("places", pl.id) + "</div>" +
      '<div class="section"><h3>Stories</h3>' + (stories.length ? '<ul class="linklist">' + stories.map(function (s) {
        return '<li><a class="title" href="' + FH.storyHref(s.id) + '">' + FH.esc(s.title) + '</a><span class="sub">' + FH.esc(s.years) + "</span></li>";
      }).join("") + "</ul>" : '<p class="empty">No stories set here yet.</p>') + "</div>" +
      '<a class="btn" href="' + FH.mapHref({ place: pl.id, year: recs[0] && recs[0].startYear }) + '">See it on the map</a></div></div></div>';
  }

  document.addEventListener("DOMContentLoaded", function () {
    var main = document.getElementById("places-main"), id = FH.param("id");
    if (!id) return renderIndex(main);
    var pl = FH.place(id);
    if (pl) return render(main, pl);
    main.innerHTML = '<div class="wrap page-head"><h1>Not found</h1><p class="lede">No place by that id. <a href="places.html">All places</a>.</p></div>';
  });
})();
