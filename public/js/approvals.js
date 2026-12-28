/* The Approvals tab: every person, story and place page and whether someone has verified it, and the log of notes. */
(function () {
  var FH = window.FH, R = FH.reviews, $ = function (id) { return document.getElementById(id); };
  var RANK = { updated: 0, changed: 1, waiting: 2, verified: 3 };

  function draw() {
    var kind = $("ap-kind").value, show = $("ap-show").value, words = $("ap-search").value.trim().toLowerCase();
    var all = R.pages().map(function (p) { p.st = R.state(p); p.open = R.notes(p.key).filter(function (n) { return n.status === "open"; }).length; return p; });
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
        '<span class="sub">' + R.KINDS[p.kind] + " · " + t.all + (t.all === 1 ? " statement" : " statements") + (weak ? ", " + weak + " low confidence" : "") + (p.open ? " · " + p.open + (p.open === 1 ? " note" : " notes") + " waiting" : "") + "</span></div><div>" +
        R.badge(p.st) + (p.st.by ? '<span class="sub">' + FH.esc(p.st.by) + ", " + R.day(p.st.when) + "</span>" : "") + "</div></li>";
    }).join("") || '<li class="empty">' + (words || kind ? "No pages match." : show === "verified" ? "No pages have been verified yet." : "Every page has been verified.") + "</li>";
  }

  /* ---------- notes ---------- */
  function drawNotes() {
    var show = $("nt-show").value, kind = $("nt-kind").value, all = R.notes(), groups = {}, order = [];
    var open = all.filter(function (n) { return n.status === "open"; }).length;
    $("ap-open").textContent = all.length ? "(" + all.length + ")" : "";
    var list = all.filter(function (n) { return (!kind || n.kind === kind) && (!show || (n.status === "open") === (show === "open")); });
    list.forEach(function (n) { if (!groups[n.page]) { groups[n.page] = []; order.push(n.page); } groups[n.page].push(n); });
    $("nt-shown").textContent = list.length + (list.length === 1 ? " note" : " notes") + (open && !show ? ", " + open + " waiting for an update" : "");
    $("nt-list").innerHTML = order.map(function (k) {
      var pg = R.pageOf(k);
      return '<section class="nt-page"><h3>' + (pg ? '<a href="' + pg.href + '">' + FH.esc(pg.title) + '</a> <span class="muted small">' + R.KINDS[pg.kind] + "</span>" : FH.esc(groups[k][0].title)) +
        "</h3><ul>" + groups[k].map(R.noteHtml).join("") + "</ul></section>";
    }).join("") || '<p class="empty">' + (all.length ? "No notes match." : "No notes yet.") + "</p>";
    var s = R.load(), since = waiting(s).filter(function (n) { return !s.exported || (n.edited || n.when) > s.exported; }).length;
    $("ap-since").textContent = since ? since + (since === 1 ? " note has" : " notes have") + " not been exported yet." : "";
  }
  function waiting() { return R.notes().filter(function (n) { return !n.sent; }); }

  function exportAll() {
    var s = R.load(), note = $("ap-note"), notes = waiting().map(function (n) {
      var pg = R.pageOf(n.page), o = Object.assign({}, n, { link: pg ? pg.href : "" });
      delete o.status;
      return o;
    });
    var approved = Object.keys(s.approved).map(function (k) {
      var a = s.approved[k], p = R.pageOf(k);
      return { page: k, title: p ? p.title : k, by: a.by, when: a.when, print: a.print, withdrawn: !!a.off };
    });
    if (!approved.length && !notes.length) { note.textContent = "Nothing to export yet. Verify a page or leave a note first."; return; }
    var a = document.createElement("a"), now = new Date().toISOString();
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ kind: "mueller-family-review", exported: now, by: s.name,
      about: "Notes and approvals from the family history website. Each note quotes the words on the page, gives the text around them, and says what should change. See 'Applying a review file' in README.md.",
      notes: notes, approved: approved }, null, 2)], { type: "application/json" }));
    a.download = "family-review.json";
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    s.exported = now; R.save(s); drawNotes();
    note.textContent = "Saved family-review.json with " + notes.length + (notes.length === 1 ? " note" : " notes") + " and " + approved.length + (approved.length === 1 ? " approval." : " approvals.");
  }
  function copyNotes() {
    var list = waiting(), note = $("ap-note");
    if (!list.length) { note.textContent = "There are no new notes to copy."; return; }
    var text = "Notes from the Mueller family history website\n\n" + list.map(function (n, i) {
      return (i + 1) + ". " + n.kind.toUpperCase() + ": " + n.title + " (" + n.page + ")\n" + (n.section ? "Section: " + n.section + "\n" : "") + (n.quote ? 'The page says: "' + n.quote + '"\n' : "About the whole page\n") +
        (n.context && n.context !== n.quote ? 'In context: "' + n.context + '"\n' : "") + n.by + " wrote: " + n.note + "\nNote id: " + n.id + ", " + n.when;
    }).join("\n\n");
    navigator.clipboard.writeText(text).then(function () { note.textContent = "Copied " + list.length + (list.length === 1 ? " note." : " notes.") + " Paste into Claude."; },
      function () { note.textContent = "This browser would not copy. Use the export button instead."; });
  }

  function tab(which, focus) {
    ["pages", "notes"].forEach(function (t) {
      var on = t === which, b = $("tab-" + t);
      b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; $("panel-" + t).hidden = !on;
      if (on && focus) b.focus();
    });
  }
  function drawAll() { draw(); drawNotes(); }

  document.addEventListener("DOMContentLoaded", function () {
    ["ap-kind", "ap-show"].forEach(function (id) { $(id).addEventListener("change", draw); });
    ["nt-kind", "nt-show"].forEach(function (id) { $(id).addEventListener("change", drawNotes); });
    $("ap-search").addEventListener("input", draw);
    $("ap-export").addEventListener("click", exportAll);
    $("ap-copy").addEventListener("click", copyNotes);
    ["pages", "notes"].forEach(function (t) {
      $("tab-" + t).addEventListener("click", function () { tab(t); history.replaceState(null, "", t === "notes" ? "#notes" : location.pathname); });
      $("tab-" + t).addEventListener("keydown", function (e) { if (e.key === "ArrowLeft" || e.key === "ArrowRight") tab(t === "notes" ? "pages" : "notes", true); });
    });
    var fromHash = function () { tab(location.hash === "#notes" ? "notes" : "pages"); };
    window.addEventListener("hashchange", fromHash);
    window.addEventListener("pageshow", drawAll); // also after the Back button, so a page just verified shows as done
    window.addEventListener("storage", drawAll);
    document.addEventListener("fh-notes", drawAll);
    fromHash(); drawAll();
  });
})();
