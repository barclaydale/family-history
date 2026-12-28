/* Fills in the totals and the list of disagreements on confidence.html. */
(function () {
  var FH = window.FH, EV = FH.evidence;
  document.addEventListener("DOMContentLoaded", function () {
    var seen = [], rows = [], notes = {};
    var add = function (c, label, href) { if (!c || seen.indexOf(c) !== -1) return; seen.push(c); if (c.c && !notes[c.c]) { notes[c.c] = 1; rows.push([c, label, href]); } };
    FH.people.forEach(function (p) {
      var e = EV.people[p.id] || {}, h = FH.personHref(p.id);
      add(e.birth, p.name + ": birth", h); add(e.death, p.name + ": death", h); add(e.parents, p.name + ": parents", h);
      (e.marriages || []).concat(FH.flat(e.bio)).forEach(function (c) { add(c, p.name + ": " + (c.t || c.text), h); });
    });
    FH.stories.forEach(function (s) { FH.storyClaims(s.id).forEach(function (c) { add(c, s.title + ": " + c.t, FH.storyHref(s.id)); }); });
    FH.presence.forEach(function (r) { add(r, FH.place(r.placeId).name + ": " + r.label, FH.placeHref(r.placeId)); });
    document.getElementById("conf-total").innerHTML = FH.tallyBar(seen);
    document.getElementById("conf-disagree").innerHTML = rows.map(function (r) {
      return '<li><a class="title" href="' + r[2] + '">' + FH.esc(r[1]) + "</a> " + FH.conf(r[0]) + '<span class="sub">' + FH.esc(r[0].c) + "</span></li>";
    }).join("");
  });
})();
