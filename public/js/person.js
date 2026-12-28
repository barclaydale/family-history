/* A person's page: bio, the close-family snapshot (parents, siblings, spouses, children),
   the stories they appear in, the places the record puts them, and their photos. */
(function () {
  var FH = window.FH;

  function li(p, self) {
    return '<li' + (self ? ' class="self"' : "") + ">" + FH.personLink(p) + "</li>";
  }

  function group(label, items) {
    if (!items.length) return "";
    return '<div class="snap-group"><h4>' + FH.esc(label) + '</h4><ul class="snap-list">' +
      items.join("") + "</ul></div>";
  }

  function snapshot(p) {
    var parents = FH.parents(p).sort(FH.byBirth);
    var sibs = FH.siblings(p);
    var spouses = FH.spouses(p);
    var kids = FH.children(p).sort(FH.byBirth);

    var sibRow = sibs.map(function (s) { return li(s); });
    // show the person in birth order among their siblings
    var withSelf = sibs.concat([p]).sort(FH.byBirth).map(function (s) { return li(s, s.id === p.id); });

    var html = "";
    html += group("Parents", parents.map(function (x) { return li(x); }));
    html += group(sibs.length ? "Siblings" : "", sibs.length ? withSelf : []);
    html += group("Married", spouses.map(function (x) { return li(x); }));
    html += group("Children", kids.map(function (x) { return li(x); }));
    if (!html) html = '<p class="empty">No close relatives recorded.</p>';
    return html + (sibRow.length || kids.length || parents.length
      ? '<div class="snap-group" style="border-top:0;padding-top:10px"><a class="btn" href="index.html">See the whole tree</a></div>'
      : "");
  }

  function placesSection(p) {
    var rows = FH.presenceFor(p.id);
    if (!rows.length) return '<p class="empty">No places recorded for this person yet.</p>';
    return '<ul class="linklist">' + rows.map(function (pr) {
      var place = FH.place(pr.placeId);
      if (!place) return "";
      var yrs = pr.startYear === pr.endYear ? String(pr.startYear) : pr.startYear + "–" + pr.endYear;
      return '<li><div class="place-row"><span class="yrs">' + FH.esc(yrs) + "</span><span>" +
        '<a href="' + FH.placeHref(place.id) + '">' +
        FH.esc(place.name) + "</a> " + FH.conf(pr) +
        (place.modern && place.modern !== place.name ? ' <span class="muted small">· ' + FH.esc(place.modern) + "</span>" : "") +
        '<span class="sub" data-ctx="rec:' + pr.n + '">' + FH.esc(pr.label) + (place.approx ? " · location approximate" : "") +
        "</span></span></div></li>";
    }).join("") + "</ul>";
  }

  function storiesSection(p) {
    var stories = FH.storiesFor(p).sort(function (a, b) { return (a.yearStart || 0) - (b.yearStart || 0); });
    if (!stories.length) return '<p class="empty">No stories reference this person yet.</p>';
    return '<ul class="linklist">' + stories.map(function (s) {
      return '<li><a class="title" href="' + FH.storyHref(s.id) + '">' + FH.esc(s.title) + "</a>" +
        ' <span class="dates story-years">' + FH.esc(s.years) + "</span>" +
        '<span class="sub">' + FH.esc(s.summary) + "</span></li>";
    }).join("") + "</ul>";
  }

  /* The core facts, each with its own confidence. */
  function factsTable(p, e) {
    var rows = [];
    var row = function (h, v, c) { rows.push("<tr><th>" + h + "</th><td>" + v + "</td><td>" + FH.conf(c, true) + "</td></tr>"); };
    if (p.birthLabel) row("Born", FH.esc(p.birthLabel), e.birth);
    if (p.deathLabel && p.deathLabel !== "living") row("Died", FH.esc(String(p.deathLabel).replace(/^d\. /, "")), e.death);
    if ((p.parentIds || []).length) row("Parents", FH.parents(p).map(function (x) { return FH.personLink(x, { dates: false }); }).join(" and "), e.parents);
    (e.marriages || []).forEach(function (m) { row("Married", FH.esc(m.text), m); });
    return rows.length ? '<table class="facts">' + rows.join("") + "</table>" : "";
  }

  /* Every other name on record, the everyday one first. */
  function namesSection(p) {
    var list = FH.otherNames(p);
    if (!list.length) return "";
    return '<div class="other-names" data-no-names><h3>Other names</h3><ul>' + list.map(function (o) {
      return (o.p ? '<li class="went-by"><span>' + FH.esc(o.k) + " <b>" + FH.esc(o.n) + "</b></span>"
        : "<li><span><b>" + FH.esc(o.n) + '</b> <span class="muted">' + FH.esc(o.k) + "</span></span>") +
        FH.conf(o, true) + "</li>";
    }).join("") + "</ul></div>";
  }

  document.addEventListener("DOMContentLoaded", function () {
    var id = FH.param("id");
    var p = FH.person(id);
    var main = document.getElementById("person-main");
    if (!p) {
      main.innerHTML = '<div class="wrap page-head"><h1>Not found</h1>' +
        '<p class="lede">No one by that id is in the record. <a href="index.html">Back to the family tree</a>.</p></div>';
      return;
    }

    document.title = p.name + " · Mueller Family History";
    var photos = FH.photosFor(p);
    var related = FH.relatedPhotos(p);
    var portrait = FH.portrait(p);
    var ev = FH.evidence.people[p.id] || {};
    var gen = p.gen ? "Generation " + p.gen : "";
    var relation = p.relation === "household" ? "Household member, not a blood relation"
      : p.relation === "half-sibling" ? "Half-sibling line" : "";

    main.innerHTML =
      '<div class="wrap">' +
        '<div class="person-head">' +
          (portrait ? '<img class="portrait" src="' + FH.esc(portrait.src) + '" alt="' + FH.esc(portrait.caption) + '">' : "") +
          '<div class="head-text">' +
            '<p class="eyebrow">' + FH.esc(gen) + "</p>" +
            "<h1 data-no-names>" + FH.esc(p.name) + "</h1>" +
            (FH.preferredName(p) ? '<p class="life" data-no-names>Went by <b>' + FH.esc(FH.preferredName(p)) + "</b></p>" : "") +
            '<p class="life">' + FH.esc(FH.lifespan(p) || "Dates not recorded") + "</p>" +
            '<div class="meta">' +
              (relation ? '<span class="chip">' + FH.esc(relation) + "</span>" : "") +
              (FH.isLiving(p) ? '<span class="chip">No death date recorded</span>' : "") +
              '<a class="chip accent" href="' + FH.mapHref({ person: p.id }) + '">Follow on the map →</a>' +
            "</div>" +
            FH.tallyBar(FH.personClaims(p.id)) +
          "</div>" +
        "</div>" +
        '<hr class="rule-orn">' +
        '<div class="cols">' +
          "<div>" +
            '<div class="section">' +
              (p.note ? '<div class="note">' + FH.esc(p.note) + "</div>" : "") +
              factsTable(p, ev) +
              namesSection(p) +
              '<div class="prose">' +
                (ev.bio && ev.bio.length ? FH.claimProse(ev.bio) : p.bio ? p.bio.split("\n").map(function (par) { return "<p>" + FH.esc(par) + "</p>"; }).join("")
                       : '<p class="empty">No biography has been written yet. What we have for this person is the ' +
                         "family tree entry, and any stories and places listed here.</p>") +
              "</div>" +
            "</div>" +
            '<div class="section"><h2>Stories</h2>' + storiesSection(p) + "</div>" +
            (photos.length ? '<div class="section"><h2>Photographs</h2>' + FH.gallery(photos) + "</div>" : "") +
            (related.length
              ? '<div class="section"><h2>From their stories and places</h2>' +
                '<p class="muted small" style="margin-top:-4px;margin-bottom:14px">These photos are from this ' +
                "person's stories and the places they lived. The person may not be in them.</p>" +
                FH.gallery(related, { context: true }) + "</div>"
              : "") +
          "</div>" +
          "<div>" +
            '<div class="section"><h3>Close family</h3><div class="snapshot">' + snapshot(p) + "</div></div>" +
            '<div class="section"><h3>Tags</h3>' + FH.tagsHtml("people", p.id) + "</div>" +
            '<div class="section"><h3>Places</h3>' + placesSection(p) + "</div>" +
          "</div>" +
        "</div>" +
        '<hr class="rule-orn">' +
      "</div>";
  });
})();
