/* The review page. One list of suggestions, shown as a table or as one card at a time.
   It only records decisions in this browser and exports them; it can't touch the drive. */
(function () {
  var FH = window.FH, esc = FH.esc, plan = FH.restructure;
  var KEY = "fh-restructure-v1", PICKER = "fh-archive-plan-v1", PAGE = 50;
  var KINDS = ["move", "rename", "date", "aside"];
  var STEPS = ["Main folders", "Folders inside", "Files"];
  var $ = function (id) { return document.getElementById(id); };

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; }
  }
  var saved = read(KEY);
  /* d: id -> 1 accepted / 0 rejected, n: id -> edited name, t: id -> note */
  var state = { d: saved.d || {}, n: saved.n || {}, t: saved.t || {}, rev: saved.rev || 1, view: saved.view || "table", stage: saved.stage || 0 };
  var history = [], list = [], shown = PAGE, at = 0, openEdit = {};

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { $("export-status").textContent = "This browser couldn't save your decisions. Export before you close the page."; }
  }

  /* When a suggestion has changed since it was decided, ask about it again. */
  var reopened = 0;
  if (state.rev < plan.rev) {
    plan.changed.forEach(function (id) { if (state.d[id] !== undefined) { delete state.d[id]; reopened++; } });
    state.rev = plan.rev;
    save();
  }

  /* ---------- the suggestions ---------- */
  var picks = read(PICKER).keep || {}, pickFor = {};
  (FH.duplicates || []).forEach(function (g) {
    if (picks[g.id] && picks[g.id].length) g.paths.forEach(function (p) { pickFor[p] = picks[g.id]; });
  });

  var byId = {};
  var tops = plan.tops.map(function (t) { return { id: t.id, stage: 0, name: t.to, why: t.note, from: t.frm }; });
  var subs = plan.subs.map(function (s) {
    return { id: s.id, stage: 1, parent: s.top, name: s.to, why: s.note, flag: s.flag, from: s.frm };
  });
  var files = plan.files.map(function (f) {
    var path = function (dir, name) { return plan.root + "/" + (plan.folders[dir] ? plan.folders[dir] + "/" : "") + name; };
    var from = path(f[2], f[3]), all = [from].concat(f[9].map(function (c) { return path(c[0], c[1]); }));
    /* Honor a choice already made in the duplicate picker on the Archive plan page. */
    var kept = [];
    all.forEach(function (p) {
      (pickFor[p] || []).forEach(function (k) { if (all.indexOf(k) >= 0 && kept.indexOf(k) < 0) kept.push(k); });
    });
    if (kept.length) from = kept[0];
    return {
      id: f[0], stage: 2, parent: f[1], path: from, name: f[4] || f[3], kind: KINDS[f[5]],
      why: plan.text[f[6]], flag: plan.text[f[7]], size: f[8], picked: kept.length > 0, alsoKeep: kept.slice(1),
      copies: all.filter(function (p) { return p !== from && kept.indexOf(p) < 0; })
    };
  });
  var stages = [tops, subs, files];
  stages.forEach(function (s) { s.forEach(function (x) { byId[x.id] = x; }); });

  function decision(x) { return state.d[x.id]; }
  function name(x) { return state.n[x.id] || x.name; }
  function parent(x) { return x.parent ? byId[x.parent] : null; }
  /* "ready", "waiting" for a folder decision, or "held" because its folder was rejected */
  function status(x) {
    var p = parent(x), out = "ready";
    while (p) {
      if (decision(p) === 0) return "held";
      if (decision(p) === undefined) out = "waiting";
      p = parent(p);
    }
    return out;
  }
  function home(x) {
    var p = parent(x), out = [];
    while (p) { out.unshift(name(p)); p = parent(p); }
    return out.join("/");
  }
  function target(x) { return (home(x) ? home(x) + "/" : "") + name(x); }
  function split(path) { var i = path.lastIndexOf("/"); return [i < 0 ? "" : path.slice(0, i), path.slice(i + 1)]; }
  function short(path) { return path.indexOf(plan.root + "/") === 0 ? path.slice(plan.root.length + 1) : path; }

  function counts(stage) {
    var c = { yes: 0, no: 0, todo: 0, waiting: 0, held: 0 };
    stages[stage].forEach(function (x) {
      var s = status(x), d = decision(x);
      if (s !== "ready") c[s]++;
      else c[d === 1 ? "yes" : d === 0 ? "no" : "todo"]++;
    });
    return c;
  }
  var num = function (n) { return n.toLocaleString("en-US"); };
  var many = function (n, word, plural) { return num(n) + " " + (n === 1 ? word : plural || word + "s"); };

  /* ---------- filters ---------- */
  function rebuild() {
    var show = $("f-show").value, folder = $("f-folder").value, type = $("f-type").value;
    var q = $("f-find").value.trim().toLowerCase();
    list = stages[state.stage].filter(function (x) {
      if (status(x) !== "ready") return false;
      var d = decision(x);
      if (show === "todo" && d !== undefined || show === "yes" && d !== 1 || show === "no" && d !== 0) return false;
      if (state.stage === 2) {
        if (folder && x.parent !== folder) return false;
        if (type === "flag" ? !x.flag : type === "copies" ? !x.copies.length : type && x.kind !== type) return false;
      }
      if (!q) return true;
      var hay = [x.path || "", target(x)].concat(x.copies || [], (x.from || []).map(function (f) { return f[0]; }));
      return hay.join("\n").toLowerCase().indexOf(q) >= 0;
    });
    shown = PAGE; at = 0; openEdit = {};
  }
  function fillFolders() {
    var keep = $("f-folder").value, n = {};
    files.forEach(function (x) { n[x.parent] = (n[x.parent] || 0) + 1; });
    $("f-folder").innerHTML = '<option value="">All folders</option>' + tops.concat(subs)
      .filter(function (x) { return n[x.id] && status(x) === "ready" && decision(x) === 1; })
      .map(function (x) { return '<option value="' + x.id + '">' + esc(target(x)) + " (" + num(n[x.id]) + ")</option>"; }).join("");
    $("f-folder").value = keep;
    if ($("f-folder").selectedIndex < 0) $("f-folder").value = "";
  }

  /* ---------- drawing ---------- */
  function now(x) {
    if (x.stage < 2) {
      if (!x.from.length) return '<span class="where">New folder</span>';
      var rows = x.from.map(function (f) { return "<li>" + esc(f[0]) + " (" + many(f[1], "file") + ")</li>"; });
      if (rows.length <= 3) return x.from.map(function (f) {
        return '<span class="name">' + esc(f[0]) + '</span><span class="where">' + many(f[1], "file") + "</span>";
      }).join("");
      var total = x.from.reduce(function (a, f) { return a + f[1]; }, 0);
      return '<span class="name">' + many(total, "file") + " from " + rows.length + " places</span>" +
        "<details><summary>See them</summary><ul>" + rows.join("") + "</ul></details>";
    }
    var p = split(short(x.path));
    return '<span class="where">' + esc(p[0] || "(loose files)") + '</span><span class="name">' + esc(p[1]) + "</span>";
  }
  function next(x) {
    var same = x.stage === 2 && name(x) === split(x.path)[1];
    return (home(x) ? '<span class="where">' + esc(home(x)) + "</span>" : "") +
      '<span class="name">' + esc(name(x)) + "</span>" + (same ? '<span class="where">Same name, new folder</span>' : "");
  }
  function why(x) {
    var out = x.why ? '<p class="why">' + esc(x.why) + ".</p>" : "";
    if (x.flag) out += '<p class="why warn">' + esc(x.flag) + (/[?.]$/.test(x.flag) ? "" : ".") + "</p>";
    if (x.copies && x.copies.length) {
      out += "<details><summary>" + many(x.copies.length, "identical copy", "identical copies") + " to set aside</summary><ul>" +
        x.copies.map(function (c) { return "<li>" + esc(short(c)) + "</li>"; }).join("") + "</ul></details>";
    }
    if (x.picked) out += '<p class="why">Uses the copy you chose on the Archive plan page' +
      (x.alsoKeep.length ? "; the other copies you kept stay where they are" : "") + ".</p>";
    return out;
  }
  function edit(x) {
    var isOpen = openEdit[x.id] || state.t[x.id];
    if (!isOpen) return '<button type="button" class="linkish edit" data-edit="' + x.id + '">Change name or add a note</button>';
    return '<div class="fields"><label>Suggested name<input data-name="' + x.id + '" value="' + esc(name(x)) + '"></label>' +
      '<label>Note<input data-note="' + x.id + '" value="' + esc(state.t[x.id] || "") + '" placeholder="Optional"></label>' +
      '<span class="why warn" data-msg hidden></span></div>';
  }
  function acts(x, keys) {
    var d = decision(x), label = esc(name(x));
    return '<div class="acts"><button type="button" class="btn yes" data-yes="' + x.id + '" aria-pressed="' + (d === 1) + '" aria-label="Accept ' + label + '">' +
      (d === 1 ? "Accepted" : "Accept") + (keys ? "<kbd>Enter</kbd>" : "") + "</button>" +
      '<button type="button" class="btn no" data-no="' + x.id + '" aria-pressed="' + (d === 0) + '" aria-label="Reject ' + label + '">' +
      (d === 0 ? "Rejected" : "Reject") + (keys ? "<kbd>X</kbd>" : "") + "</button></div>";
  }
  function row(x) {
    return '<tr id="r-' + x.id + '"' + (decision(x) === undefined ? "" : ' class="done"') + '><td data-label="Now">' + now(x) +
      '</td><td data-label="Suggested">' + next(x) + why(x) + edit(x) + "</td><td>" + acts(x) + "</td></tr>";
  }
  function empty() {
    var c = counts(state.stage), s = state.stage, msg, btn = "";
    var go = function (n, text) { return '<p><button type="button" class="btn primary" data-stage="' + n + '">' + text + "</button></p>"; };
    var filtered = $("f-find").value || s === 2 && ($("f-folder").value || $("f-type").value);
    if (c.todo && filtered) msg = "Nothing left that matches these filters.";
    else if (c.todo) msg = "Nothing here yet.";
    else if (c.waiting) { msg = many(c.waiting, "suggestion") + " here will open once you accept the folders they belong to."; btn = go(counts(0).todo ? 0 : s - 1, "Go to " + STEPS[counts(0).todo ? 0 : s - 1].toLowerCase()); }
    else if ($("f-show").value !== "todo") msg = "Nothing here.";
    else if (s < 2) { msg = "Every suggestion in this step is decided."; btn = go(s + 1, "Next: " + STEPS[s + 1].toLowerCase()); }
    else msg = "Every file is decided. Export your decisions below.";
    return '<div class="empty"><p>' + msg + "</p>" + btn + "</div>";
  }
  function drawList() {
    var box = $("list");
    if (!list.length || state.view === "card" && at >= list.length) { box.innerHTML = empty(); return; }
    if (state.view === "table") {
      box.innerHTML = '<table class="rows"><thead><tr><th>Now</th><th>Suggested</th><th>Decision</th></tr></thead><tbody>' +
        list.slice(0, shown).map(row).join("") + "</tbody></table>" +
        (shown < list.length ? '<p class="empty"><button type="button" class="btn" id="more">Show ' + num(Math.min(PAGE, list.length - shown)) + " more</button></p>" : "");
      return;
    }
    var x = list[at];
    box.innerHTML = '<article class="one" id="card" tabindex="-1" aria-label="Suggestion ' + (at + 1) + " of " + list.length + '">' +
      '<div class="one-head"><span>' + num(at + 1) + " of " + num(list.length) + "</span></div>" +
      "<h3>Now</h3>" + now(x) + "<h3>Suggested</h3>" + next(x) + why(x) + edit(x) + acts(x, true) +
      '<div class="one-foot"><button type="button" class="linkish" data-step="-1"' + (at ? "" : " disabled") + ">← Back</button>" +
      '<button type="button" class="linkish" data-step="1">Skip →</button></div></article>';
  }
  function drawFrame() {
    $("stages").innerHTML = STEPS.map(function (label, i) {
      var c = counts(i), bits = [num(c.todo) + " to decide"];
      if (c.yes + c.no) bits.push(num(c.yes) + " accepted, " + num(c.no) + " rejected");
      if (c.waiting) bits.push(num(c.waiting) + " waiting on a folder");
      if (c.held) bits.push(num(c.held) + " on hold");
      return '<button type="button" data-stage="' + i + '" aria-pressed="' + (i === state.stage) + '"><b>' + (i + 1) + ". " + label + "</b><span>" + bits.join(" · ") + "</span></button>";
    }).join("");
    document.querySelectorAll("[data-view]").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.view === state.view); });
    document.querySelectorAll(".files-only").forEach(function (l) { l.hidden = state.stage !== 2; });
    var left = list.filter(function (x) { return decision(x) === undefined; }).length;
    $("progress").textContent = list.length ? many(left, "suggestion") + " left in this list" : "";
    $("bulk").hidden = left < 2;
    $("bulk").textContent = "Accept all " + num(left) + " in this list";
    $("undo").disabled = !history.length;
    var f = counts(2);
    $("summary").textContent = "Main folders accepted: " + counts(0).yes + " of " + tops.length + ". Folders inside: " + counts(1).yes + " of " + subs.length +
      ". Files: " + num(f.yes) + " of " + num(files.length) + ".";
  }
  function draw() { drawFrame(); drawList(); }
  function focusCard() { var c = $("card"); if (!c) return;
    c.focus({ preventScroll: true });
    if (c.getBoundingClientRect().bottom > window.innerHeight) c.scrollIntoView({ block: "start" });
  }
  function refresh() { fillFolders(); rebuild(); draw(); if (state.view === "card") focusCard(); }

  /* ---------- deciding ---------- */
  function set(ids, value) {
    history.push(ids.map(function (id) { return [id, state.d[id]]; }));
    ids.forEach(function (id) { if (value === undefined) delete state.d[id]; else state.d[id] = value; });
    save();
  }
  function decide(id, value) {
    var x = byId[id];
    if (state.view === "card") {
      set([id], value);
      do { at++; } while (at < list.length && $("f-show").value === "todo" && decision(list[at]) !== undefined);
      draw(); focusCard();
      return;
    }
    set([id], decision(x) === value ? undefined : value);
    var tr = $("r-" + id);
    tr.outerHTML = row(x);
    var b = $("r-" + id).querySelector(value ? "[data-yes]" : "[data-no]");
    b.focus({ preventScroll: true });
    drawFrame();
  }
  function undo() {
    var last = history.pop();
    if (!last) return;
    last.forEach(function (h) { if (h[1] === undefined) delete state.d[h[0]]; else state.d[h[0]] = h[1]; });
    save();
    var x = byId[last[0][0]], i = list.indexOf(x);
    if (x.stage !== state.stage || i < 0) { state.stage = x.stage; $("f-show").value = "todo"; clearFilters(); fillFolders(); rebuild(); i = list.indexOf(x); }
    if (state.view === "card" && i >= 0) at = i;
    draw();
    if (state.view === "card") focusCard();
  }
  function clearFilters() { $("f-find").value = ""; $("f-folder").value = ""; $("f-type").value = ""; }

  function rename(input) {
    var x = byId[input.dataset.name], v = input.value.trim(), msg = input.closest(".fields").querySelector("[data-msg]"), problem = "";
    var ext = x.stage === 2 ? (x.name.match(/\.[A-Za-z0-9]{2,5}$/) || [""])[0] : "";
    if (v && ext && v.slice(-ext.length).toLowerCase() !== ext.toLowerCase()) v += ext;
    if (!v) v = x.name;
    if (/[\\\/:*?"<>|\u0000-\u001f]/.test(v) || /[. ]$/.test(v)) problem = 'A name can\'t end with a full stop or contain \\ / : * ? " < > |';
    else if (stages[x.stage].some(function (y) { return y !== x && y.parent === x.parent && name(y).toLowerCase() === v.toLowerCase(); })) problem = "Something else in this folder already has that name";
    msg.hidden = !problem; msg.textContent = problem ? problem + "." : "";
    if (problem) return false;
    if (v === x.name) delete state.n[x.id]; else state.n[x.id] = v;
    save();
    input.value = v;
    /* Update the name shown above without redrawing, so a click already under way still lands. */
    var spans = input.closest("td, .one").querySelectorAll(".name");
    spans[spans.length - 1].textContent = v;
    return true;
  }

  /* ---------- export ---------- */
  function build() {
    var folder = function (x) {
      var d = decision(x), s = status(x);
      return { suggested: x.name, name: name(x), path: target(x), decision: s === "held" ? "on hold" : d === 1 ? "accepted" : d === 0 ? "rejected" : "undecided", note: state.t[x.id] || "" };
    };
    var out = { accepted: [], rejected: [], notes: [] }, inbox = byId["t-10"];
    files.forEach(function (x) {
      var d = status(x) === "ready" ? decision(x) : undefined, note = state.t[x.id];
      var item = { from: x.path, to: target(x), size: x.size };
      if (note) item.note = note;
      if (d === 1) {
        if (x.copies.length) item.setAside = x.copies;
        if (x.alsoKeep.length) item.alsoKeep = x.alsoKeep;
        out.accepted.push(item);
      } else if (d === 0) out.rejected.push(item);
      else if (note || state.n[x.id]) out.notes.push(item);
    });
    var c = counts(2);
    return {
      kind: "family-archive-restructure", version: 1, planMade: plan.made, exportedAt: new Date().toISOString(), root: plan.root,
      copiesGoTo: decision(inbox) === 1 ? name(inbox) + "/Duplicates" : null,
      summary: { accepted: c.yes, rejected: c.no, undecided: c.todo, waitingOnFolder: c.waiting, onHold: c.held, copiesToSetAside: out.accepted.reduce(function (a, x) { return a + (x.setAside || []).length; }, 0) },
      mainFolders: tops.map(folder), foldersInside: subs.map(folder),
      files: { accepted: out.accepted, rejected: out.rejected, undecidedWithNotes: out.notes }
    };
  }
  FH.buildRestructureExport = build;
  function download() {
    var data = build(), a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }));
    a.download = "family-archive-restructure.json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    $("export-status").textContent = "Downloaded family-archive-restructure.json with " + many(data.summary.accepted, "accepted file") + " and " + num(data.summary.rejected) + " rejected.";
  }

  /* ---------- events ---------- */
  document.addEventListener("click", function (e) {
    var b = e.target.closest("button"), d = b && b.dataset;
    if (!b) return;
    if (d.yes) decide(d.yes, 1);
    else if (d.no) decide(d.no, 0);
    else if (d.stage) { state.stage = +d.stage; $("f-show").value = "todo"; clearFilters(); save(); refresh(); }
    else if (d.view) { state.view = d.view; save(); refresh(); }
    else if (d.step) { at = Math.max(0, at + +d.step); draw(); focusCard(); }
    else if (d.edit) {
      openEdit[d.edit] = 1;
      if (state.view === "card") drawList(); else $("r-" + d.edit).outerHTML = row(byId[d.edit]);
      document.querySelector('[data-name="' + d.edit + '"]').focus();
    }
    else if (b.id === "more") { shown += PAGE; drawList(); }
    else if (b.id === "undo") undo();
    else if (b.id === "bulk") {
      set(list.filter(function (x) { return decision(x) === undefined; }).map(function (x) { return x.id; }), 1);
      refresh();
    }
    else if (b.id === "export") download();
    else if (b.id === "reset") {
      if (!window.confirm("Clear every decision, changed name and note on this page?")) return;
      state.d = {}; state.n = {}; state.t = {}; state.stage = 0; history = [];
      clearFilters(); save(); refresh();
    }
  });
  document.addEventListener("change", function (e) {
    var t = e.target;
    if (t.dataset.name) rename(t);
    else if (t.dataset.note) { if (t.value.trim()) state.t[t.dataset.note] = t.value.trim(); else delete state.t[t.dataset.note]; openEdit[t.dataset.note] = 1; save(); }
    else if (/^f-(show|folder|type)$/.test(t.id)) { rebuild(); draw(); }
  });
  var timer;
  $("f-find").addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(function () { rebuild(); draw(); }, 180); });

  document.addEventListener("keydown", function (e) {
    var t = e.target;
    if (e.key === "Enter" && t.dataset && (t.dataset.name || t.dataset.note)) {
      /* Enter in a text box finishes the edit. A second Enter accepts the card. */
      e.preventDefault();
      if (t.dataset.name && !rename(t)) return;
      t.blur(); focusCard();
      return;
    }
    if (state.view !== "card" || !$("card") || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|SELECT|TEXTAREA|BUTTON|A|SUMMARY)$/.test(t.tagName)) {
      if (e.key === "Enter" || e.key === " " || !/^(BUTTON|SUMMARY)$/.test(t.tagName)) return;
    }
    var id = list[at].id;
    if (e.key === "Enter") { e.preventDefault(); decide(id, 1); }
    else if (e.key === "x" || e.key === "X") { e.preventDefault(); decide(id, 0); }
    else if (e.key === "ArrowLeft" && at) { at--; draw(); focusCard(); }
    else if (e.key === "ArrowRight") { at++; draw(); focusCard(); }
  });

  refresh();
  if (reopened) {
    $("notice").hidden = false;
    $("notice").textContent = many(reopened, "suggestion") + " you had decided " + (reopened === 1 ? "has" : "have") +
      " changed since then, so please decide again. Your other decisions are kept.";
  }
})();
