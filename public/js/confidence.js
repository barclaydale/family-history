/* Fills in the totals on confidence.html. */
(function () {
  var FH = window.FH, EV = FH.evidence;
  document.addEventListener("DOMContentLoaded", function () {
    var seen = [], add = function (c) { if (c && seen.indexOf(c) === -1) seen.push(c); };
    FH.people.forEach(function (p) {
      var e = EV.people[p.id] || {};
      [e.birth, e.death, e.parents].concat(e.marriages || [], FH.flat(e.bio)).forEach(add);
    });
    FH.stories.forEach(function (s) { FH.storyClaims(s.id).forEach(add); });
    FH.presence.forEach(add);
    document.getElementById("conf-total").innerHTML = FH.tallyBar(seen);
    document.getElementById("conf-open").textContent = FH.questions.filter(function (q) { return q.sides && q.sides.length; }).length;
  });
})();
