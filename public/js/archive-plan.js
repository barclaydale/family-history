/* Archive plan: renders the suggestions, and records which copy of each duplicate to keep.
   Choices stay in this browser until exported as JSON; nothing here can reach the drive. */
(function () {
  var FH = window.FH, plan = FH.plan, dups = FH.duplicates;
  var KEY = "fh-archive-plan-v1", PAGE = 20, limit = PAGE, storageOk = true;
  var state = { keep: {}, notes: {}, answers: {} };
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved) ["keep", "notes", "answers"].forEach(function (k) { state[k] = saved[k] || {}; });
  } catch (e) { storageOk = false; }

  function $(id) { return document.getElementById(id); }
  function rich(s) { return FH.esc(s).replace(/`([^`]+)`/g, "<code>$1</code>"); }
  function dir(p) { return p.slice(0, p.lastIndexOf("/")); }
  function name(p) { return p.slice(p.lastIndexOf("/") + 1); }
  function short(d) { return d.replace(/^For AI trial\/?/, "") || "For AI trial"; }
  function size(n) { return n >= 1e6 ? (n / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1e3)) + " KB"; }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); storageOk = true; } catch (e) { storageOk = false; }
    summary();
  }
  function pairs(g) {
    var ds = g.paths.map(dir).filter(function (d, i, a) { return a.indexOf(d) === i; }).sort(), out = [];
    if (ds.length === 1) return [ds[0]];
    ds.forEach(function (a, i) { ds.slice(i + 1).forEach(function (b) { out.push(a + "|" + b); }); });
    return out;
  }
  function decided(g) { return !!(state.keep[g.id] && state.keep[g.id].length); }

  function table(id, rows, codeCols) {
    $(id).innerHTML = rows.map(function (r) {
      return "<tr>" + r.map(function (c, i) {
        return "<td>" + (codeCols.indexOf(i) !== -1 ? "<code>" + FH.esc(c) + "</code>" : rich(c)) + "</td>";
      }).join("") + "</tr>";
    }).join("");
  }
  function defs(id, rows, code) {
    $(id).innerHTML = rows.map(function (r) {
      return "<dt>" + (code ? "<code>" + FH.esc(r[0]) + "</code>" : FH.esc(r[0])) + "</dt><dd>" + rich(r[1]) + "</dd>";
    }).join("");
  }

  function shown() {
    var show = $("dup-show").value, pair = $("dup-pair").value, q = $("dup-search").value.trim().toLowerCase();
    return dups.filter(function (g) {
      if (show !== "all" && decided(g) !== (show === "done")) return false;
      if (pair && pairs(g).indexOf(pair) === -1) return false;
      return !q || g.paths.some(function (p) { return p.toLowerCase().indexOf(q) !== -1; });
    });
  }

  function card(g) {
    var keep = state.keep[g.id] || [], has = keep.length > 0, all = keep.length === g.paths.length;
    var differ = g.paths.some(function (p) { return name(p).toLowerCase() !== name(g.paths[0]).toLowerCase(); });
    return '<article class="dup" data-id="' + g.id + '"><div class="dup-head"><span>' + g.id + " · " + size(g.size) +
      " · " + g.paths.length + " copies</span>" + (differ ? '<span class="chip accent">Names differ</span>' : "") +
      (g.paths.length > 2 ? "<span>You can keep more than one</span>" : "") + "</div>" +
      g.paths.map(function (p, i) {
        var k = keep.indexOf(p) !== -1;
        return '<div class="copy' + (has && !k ? " remove" : "") + '"><div><b>' + FH.esc(name(p)) + "</b><span>" +
          FH.esc(short(dir(p))) + (has && !k ? " · to be removed" : "") + '</span></div><button type="button" class="btn" data-keep="' + i +
          '" aria-pressed="' + k + '" aria-label="Keep ' + FH.esc(name(p) + " in " + short(dir(p))) + '">' +
          (k ? "Keeping" : "Keep this one") + "</button></div>";
      }).join("") + '<div class="dup-foot"><button type="button" class="btn" data-all aria-pressed="' + all + '">Keep all copies</button>' +
      (has ? '<button type="button" class="linkish" data-undo>Undo choice</button>' : "") +
      '<input type="text" data-note placeholder="Note (optional)" aria-label="Note for ' + g.id + '" value="' +
      FH.esc(state.notes[g.id] || "") + '"></div></article>';
  }

  function render() {
    var list = shown(), pair = $("dup-pair").value;
    $("dup-list").innerHTML = list.slice(0, limit).map(card).join("") || '<p class="empty">No sets match these filters.</p>';
    $("dup-more").hidden = list.length <= limit;
    var todo = pair ? list.filter(function (g) { return !decided(g); }) : [];
    $("dup-bulk").innerHTML = pair.indexOf("|") !== -1 && todo.length > 1
      ? "<span>For the " + todo.length + " undecided sets shown, keep the copy in:</span>" + pair.split("|").map(function (d) {
          return '<button type="button" class="btn" data-bulk="' + FH.esc(d) + '">' + FH.esc(short(d)) + "</button>";
        }).join("") : "";
    summary();
  }

  function summary() {
    var done = dups.filter(decided), rem = done.reduce(function (n, g) { return n + g.paths.length - state.keep[g.id].length; }, 0);
    var ans = plan.questions.filter(function (q) { return state.answers[q[0]]; }).length;
    $("dup-progress").textContent = done.length + " of " + dups.length + " sets decided";
    $("export-summary").textContent = done.length + " of " + dups.length + " sets decided, " + rem +
      (rem === 1 ? " copy" : " copies") + " marked for removal, " + ans + " of " + plan.questions.length + " questions answered." +
      (storageOk ? "" : " This browser isn't saving your choices, so export before closing the page.");
  }

  function exportFile() {
    var data = {
      kind: "family-archive-decisions", version: 1, exportedAt: new Date().toISOString(), root: "Extreme SSD",
      decisions: dups.filter(decided).map(function (g) {
        var keep = state.keep[g.id];
        return { id: g.id, sha256: g.sha256, size: g.size, keep: keep,
          remove: g.paths.filter(function (p) { return keep.indexOf(p) === -1; }), note: state.notes[g.id] || "" };
      }),
      undecided: dups.filter(function (g) { return !decided(g); }).map(function (g) {
        return { id: g.id, note: state.notes[g.id] || "" };
      }),
      answers: plan.questions.filter(function (q) { return state.answers[q[0]]; }).map(function (q) {
        return { id: q[0], question: q[1], answer: state.answers[q[0]] };
      })
    };
    var url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    var a = document.createElement("a");
    a.href = url; a.download = "family-archive-decisions.json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    $("export-status").textContent = "Download started: family-archive-decisions.json";
  }

  document.addEventListener("DOMContentLoaded", function () {
    table("conflict-rows", plan.conflicts, []); table("example-rows", plan.examples, [0, 1]);
    table("label-rows", plan.labels, [0]); table("map-rows", plan.map, []); table("error-rows", plan.errors, [0]);
    defs("rule-rows", plan.rules, false); defs("tree-rows", plan.tree, true);
    $("home-rows").innerHTML = plan.home.map(function (h) { return "<li>" + rich(h) + "</li>"; }).join("");
    $("concern-rows").innerHTML = plan.concerns.map(function (c) {
      return "<div><h4>" + FH.esc(c[0]) + "</h4><p>" + rich(c[1]) + "</p></div>";
    }).join("");
    $("answered-rows").innerHTML = plan.answered.map(function (a) {
      return "<dt>" + rich(a[0]) + "</dt><dd>" + rich(a[1]) + "</dd>";
    }).join("");
    $("question-rows").innerHTML = plan.questions.map(function (q) {
      return '<div class="question"><label for="q-' + q[0] + '">' + rich(q[1]) + '</label><textarea rows="2" id="q-' + q[0] +
        '" data-q="' + q[0] + '">' + FH.esc(state.answers[q[0]] || "") + "</textarea></div>";
    }).join("");
    $("dup-total").textContent = dups.length;

    var counts = {};
    dups.forEach(function (g) { pairs(g).forEach(function (p) { counts[p] = (counts[p] || 0) + 1; }); });
    $("dup-pair").innerHTML = '<option value="">All folders</option>' + Object.keys(counts).sort(function (a, b) {
      return counts[b] - counts[a] || a.localeCompare(b);
    }).map(function (p) {
      var d = p.split("|");
      return '<option value="' + FH.esc(p) + '">(' + counts[p] + ") " + FH.esc(d.length > 1 ? d.map(short).join(" ↔ ") : "Within " + short(d[0])) + "</option>";
    }).join("");

    ["dup-show", "dup-pair", "dup-search"].forEach(function (id) {
      $(id).addEventListener("input", function () { limit = PAGE; render(); });
    });
    $("dup-more").addEventListener("click", function () { limit += PAGE; render(); });
    $("question-rows").addEventListener("input", function (e) {
      var v = e.target.value.trim();
      if (v) state.answers[e.target.dataset.q] = v; else delete state.answers[e.target.dataset.q];
      save();
    });
    $("dup-list").addEventListener("input", function (e) {
      var id = e.target.closest(".dup").dataset.id, v = e.target.value.trim();
      if (v) state.notes[id] = v; else delete state.notes[id];
      save();
    });
    $("dup-list").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      var el = b.closest(".dup"), g = dups.filter(function (x) { return x.id === el.dataset.id; })[0];
      var keep = (state.keep[g.id] || []).slice(), sel;
      if (b.dataset.keep !== undefined) {
        var p = g.paths[+b.dataset.keep], at = keep.indexOf(p);
        if (g.paths.length === 2) keep = [p];
        else if (keep.length === g.paths.length) keep = [p];
        else if (at === -1) keep.push(p); else keep.splice(at, 1);
        sel = '[data-keep="' + b.dataset.keep + '"]';
      } else if (b.dataset.all !== undefined) { keep = g.paths.slice(); sel = "[data-all]"; }
      else { keep = []; sel = "[data-all]"; }
      if (keep.length) state.keep[g.id] = keep; else delete state.keep[g.id];
      save();
      // Redraw this card in place, so a decided set can still be changed before the list is refiltered.
      el.outerHTML = card(g);
      document.querySelector('.dup[data-id="' + g.id + '"] ' + sel).focus();
    });
    $("dup-bulk").addEventListener("click", function (e) {
      var b = e.target.closest("[data-bulk]"); if (!b) return;
      shown().forEach(function (g) {
        if (decided(g)) return;
        var inDir = g.paths.filter(function (p) { return dir(p) === b.dataset.bulk; });
        if (g.paths.length === 2 && inDir.length === 1) state.keep[g.id] = inDir;
      });
      save(); render();
    });
    $("export-btn").addEventListener("click", exportFile);
    $("reset-btn").addEventListener("click", function () {
      if (!confirm("Clear every duplicate choice, note and answer saved in this browser?")) return;
      state = { keep: {}, notes: {}, answers: {} };
      document.querySelectorAll("[data-q]").forEach(function (t) { t.value = ""; });
      save(); render();
    });
    render();
  });
})();
