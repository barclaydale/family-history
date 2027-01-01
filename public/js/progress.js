/* The Progress page: what is open on each task, counted by the task pages' own code, and what has been finished.
   Finished questions and files come from data/progress.js. Approvals and notes come from the family database, so they need a sign-in. */
(function () {
  var FH = window.FH, STORE = FH.store, R = FH.reviews, AC = FH.addContext, P = FH.progress, esc = FH.esc;
  var MONTHS = "January February March April May June July August September October November December".split(" ");
  function num(n) { return n.toLocaleString("en-US"); }
  function many(n, one, more) { return num(n) + " " + (n === 1 ? one : more); }
  function month(d) { return d.slice(0, 7); }
  function monthName(m) { return MONTHS[+m.slice(5) - 1] + " " + m.slice(0, 4); }
  function local(when) { var d = new Date(when), p = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); }
  var THIS = month(local(Date.now()));

  function tasks() {
    var signed = STORE.canEdit(), said = STORE.all("answer"), pages = R.pages(), notes = R.notes(), done = function (k) { return P.items.filter(function (x) { return x.k === k; }); };
    var answered = function (list) { return list.filter(function (q) { var a = said[q.id]; return a && (a.pick || (a.text || "").trim()); }).length; };
    var con = FH.checks.filter(function (q) { return q.con; }), rest = FH.checks.filter(function (q) { return !q.con; });
    AC.read();
    var states = pages.map(function (p) { return { p: p, st: R.state(p) }; }), ok = states.filter(function (x) { return x.st.status === "verified"; });
    return [
      { name: "Contradictions", href: "restructure.html", what: ["question", "questions"], open: FH.questions.length + con.length, ready: signed && answered(FH.questions.concat(con)), done: done("contradictions") },
      { name: "Names and dates", href: "checks.html", what: ["question", "questions"], open: rest.length, ready: signed && answered(rest), done: done("checks") },
      { name: "Add context", href: "photos.html", what: ["file", "files"], open: AC.rows.length, ready: signed && AC.rows.filter(AC.filled).length, done: done("photos") },
      { name: "Approvals", href: "approvals.html", what: ["page", "pages"], hidden: !signed, open: pages.length - ok.length, done: ok.map(function (x) { return { k: "approvals", d: local(x.st.when), t: x.p.title, a: "Verified" }; }) },
      { name: "Notes on pages", href: "approvals.html#notes", what: ["note", "notes"], hidden: !signed, open: notes.filter(function (n) { return n.status === "open"; }).length,
        done: notes.filter(function (n) { return n.status !== "open"; }).map(function (n) { return { k: "notes", d: local(n.updated || n.when), t: "Note on " + ((R.pageOf(n.page) || {}).title || n.title), a: n.reply }; }) },
    ];
  }
  function inMonth(t) { return t.done.filter(function (x) { return month(x.d) === THIS; }).length; }
  function sum(list, f) { return list.reduce(function (n, t) { return n + f(t); }, 0); }

  function drawTasks(all) {
    var seen = all.filter(function (t) { return !t.hidden; });
    document.getElementById("pg-top").innerHTML = [
      [sum(seen, inMonth), "finished in " + MONTHS[+THIS.slice(5) - 1]], [sum(seen, function (t) { return t.done.length; }), "finished all time"], [sum(seen, function (t) { return t.open; }), "still open"]
    ].map(function (x) { return "<div><dt>" + x[1] + "</dt><dd>" + num(x[0]) + "</dd></div>"; }).join("");
    document.getElementById("pg-tasks").innerHTML = all.map(function (t) {
      var total = t.open + t.done.length;
      if (t.hidden) return '<li><h3><a href="' + t.href + '">' + t.name + '</a></h3><p class="muted">' + (STORE.status === "loading" ? "Loading…" : STORE.status === "down" ? "Can’t be reached right now." : "Sign in to see this one.") + "</p></li>";
      return '<li><h3><a href="' + t.href + '">' + t.name + "</a></h3>" +
        (total ? '<meter min="0" max="' + total + '" value="' + t.done.length + '" aria-label="' + t.name + ": " + t.done.length + " of " + total + ' finished"></meter>' : "") +
        "<dl><div><dt>Open</dt><dd>" + num(t.open) + "</dd></div><div><dt>Done this month</dt><dd>" + num(inMonth(t)) + "</dd></div><div><dt>Done all time</dt><dd>" + num(t.done.length) + "</dd></div></dl>" +
        '<p class="muted small">' + (!total ? "None yet." : num(t.done.length) + " of " + many(total, t.what[0], t.what[1]) + " finished." +
          (t.ready ? " " + num(t.ready) + (t.ready === 1 ? " open one has" : " open ones have") + " an answer saved." : "")) + "</p></li>";
    }).join("");
  }

  function drawFiles() {
    var COLS = [["people", "People"], ["places", "A place"], ["date", "A date"], ["desc", "What it shows"]].filter(function (c) { return AC.rows.some(function (r) { return AC.gaps(r).indexOf(c[0]) >= 0; }); }), kinds = Object.keys(AC.types);
    var rows = kinds.map(function (k) {
      var list = AC.rows.filter(function (r) { return AC.typeOf(r) === k; }), gaps = list.map(AC.gaps);
      return { k: k, name: AC.types[k].many, all: list.length, n: COLS.map(function (c) { return gaps.filter(function (g) { return g.indexOf(c[0]) >= 0 || c[0] === "people" && g.indexOf("unknown") >= 0; }).length; }) };
    }).filter(function (r) { return r.all; });
    var line = function (tag, name, all, n) { return "<tr><" + tag + ' scope="row">' + name + "</" + tag + "><td>" + num(all) + "</td>" + n.map(function (x) { return "<td>" + num(x) + "</td>"; }).join("") + "</tr>"; };
    document.getElementById("pg-files").innerHTML = '<thead><tr><th scope="col">Kind of file</th><th scope="col">On the list</th>' + COLS.map(function (c) { return '<th scope="col">' + c[1] + "</th>"; }).join("") + "</tr></thead><tbody>" +
      rows.map(function (r) { return line("th", '<a href="photos.html?type=' + r.k + '">' + r.name + "</a>", r.all, r.n); }).join("") + "</tbody>" +
      (rows.length > 1 ? "<tfoot>" + line("th", "All files", AC.rows.length, COLS.map(function (c, i) { return sum(rows, function (r) { return r.n[i]; }); })) + "</tfoot>" : "");
  }

  function drawProof() {
    var last = P.proof[P.proof.length - 1], old = P.proof.filter(function (x) { return month(x.d) < THIS; }).pop(), before = old || P.proof[0], up = last.n - before.n;
    document.getElementById("pg-proof").innerHTML = '<meter min="0" max="' + last.of + '" value="' + last.n + '" aria-label="' + last.n + " of " + last.of + ' statements have two or more sources"></meter>' +
      "<p><b>" + num(last.n) + " of " + num(last.of) + " statements</b> on the site have two or more sources, or one record that proves them." + (up > 0 ? " That is " + num(up) + " more than " + (old ? "at the start of the month." : "on " + MONTHS[+before.d.slice(5, 7) - 1] + " " + +before.d.slice(8) + ", when the count began.") : "") + "</p>" +
      '<p>The other ' + num(last.of - last.n) + ' have one source or none. They are listed on <a href="proof.html">Needs proof</a>.</p>';
  }

  var NAMES = { contradictions: ["contradiction", "contradictions"], checks: ["name or date question", "name and date questions"], photos: ["file", "files"], approvals: ["page verified", "pages verified"], notes: ["note", "notes"] };
  function drawMonths(all) {
    var box = document.getElementById("pg-months"), open = {}, by = {};
    box.querySelectorAll("details").forEach(function (d) { open[d.dataset.key] = d.open; });
    all.forEach(function (t) { if (!t.hidden) t.done.forEach(function (x) { (by[month(x.d)] || (by[month(x.d)] = [])).push(x); }); });
    box.innerHTML = Object.keys(by).sort().reverse().map(function (m) {
      return "<h3>" + monthName(m) + ": " + num(by[m].length) + " finished</h3>" + Object.keys(NAMES).map(function (k) {
        var list = by[m].filter(function (x) { return x.k === k; }).sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : 0; }), key = m + k;
        return !list.length ? "" : '<details data-key="' + key + '"' + (open[key] ? " open" : "") + "><summary>" + many(list.length, NAMES[k][0], NAMES[k][1]) + "</summary><ul>" + list.map(function (x) {
          return "<li><b>" + esc(x.t) + "</b>" + (x.a ? "<span>" + esc(x.a) + "</span>" : "") + '<span class="muted small">' + MONTHS[+x.d.slice(5, 7) - 1] + " " + +x.d.slice(8) + (x.k === "photos" ? ", no. " + x.id : "") + "</span></li>";
        }).join("") + "</ul></details>";
      }).join("");
    }).join("") || "<p>Nothing finished yet.</p>";
  }

  function draw() { var all = tasks(); drawTasks(all); drawFiles(); drawMonths(all); }
  document.addEventListener("DOMContentLoaded", function () { draw(); drawProof(); document.addEventListener("fh-store", draw); });
})();
