/* The Page approvals tab: every person, story and place page, and whether someone has verified it. */
(function () {
  var FH = window.FH, R = FH.reviews, $ = function (id) { return document.getElementById(id); };
  var RANK = { changed: 0, waiting: 1, verified: 2 };

  function draw() {
    var kind = $("ap-kind").value, show = $("ap-show").value, words = $("ap-search").value.trim().toLowerCase();
    var all = R.pages().map(function (p) { p.st = R.state(p); return p; });
    var done = all.filter(function (p) { return p.st.status === "verified"; }).length;
    $("ap-count").textContent = done + " of " + all.length + " pages verified";
    $("ap-meter").max = all.length; $("ap-meter").value = done;
    var list = all.filter(function (p) {
      return (!kind || p.kind === kind) && (show === "all" || (p.st.status === "verified") === (show === "verified")) &&
        (!words || (p.kind === "person" ? FH.nameMatches(p.item, words) : p.title.toLowerCase().indexOf(words) !== -1));
    });
    list = list.map(function (p, i) { return [p, i]; }).sort(function (a, b) { return RANK[a[0].st.status] - RANK[b[0].st.status] || a[1] - b[1]; }).map(function (x) { return x[0]; });
    $("ap-shown").textContent = list.length + (list.length === 1 ? " page" : " pages");
    $("ap-list").innerHTML = list.map(function (p) {
      var t = FH.tally(R.claims(p)), weak = t.low + t.none, when = p.item.years || (p.kind === "person" ? FH.yearSpan(p.item) : "");
      return '<li><div><a class="title" href="' + p.href + '">' + FH.esc(p.title) + "</a>" + (when ? ' <span class="dates">' + FH.esc(when) + "</span>" : "") +
        '<span class="sub">' + R.KINDS[p.kind] + " · " + t.all + (t.all === 1 ? " statement" : " statements") + (weak ? ", " + weak + " low confidence" : "") + "</span></div><div>" +
        R.badge(p.st) + (p.st.by ? '<span class="sub">' + FH.esc(p.st.by) + ", " + R.day(p.st.when) + "</span>" : "") + "</div></li>";
    }).join("") || '<li class="empty">' + (words || kind ? "No pages match." : show === "verified" ? "No pages have been verified yet." : "Every page has been verified.") + "</li>";
  }

  function exportAll() {
    var s = R.load(), byKey = {}, note = $("ap-note");
    R.pages().forEach(function (p) { byKey[p.key] = p; });
    var approved = Object.keys(s.approved).map(function (k) {
      var a = s.approved[k], p = byKey[k];
      return { page: k, title: p ? p.title : k, by: a.by, when: a.when, print: a.print, withdrawn: !!a.off };
    });
    if (!approved.length) { note.textContent = "Nothing to export yet. Verify a page first."; return; }
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ kind: "mueller-family-review", exported: new Date().toISOString(), by: s.name, approved: approved }, null, 2)], { type: "application/json" }));
    a.download = "family-review.json";
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    note.textContent = "Saved family-review.json with " + approved.length + (approved.length === 1 ? " approval." : " approvals.");
  }

  document.addEventListener("DOMContentLoaded", function () {
    ["ap-kind", "ap-show"].forEach(function (id) { $(id).addEventListener("change", draw); });
    $("ap-search").addEventListener("input", draw);
    $("ap-export").addEventListener("click", exportAll);
    window.addEventListener("pageshow", draw); // also after the Back button, so a page just verified shows as done
    window.addEventListener("storage", draw);
    draw();
  });
})();
