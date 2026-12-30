/* The Names and dates page: files whose removed copies had a different name or year, each with its picture.
   Answers are kept in the family database with the other answers (js/store.js); their ids start with "cat-". */
(function () {
  var FH = window.FH, STORE = FH.store, esc = FH.esc, UNSURE = "Not sure";
  var TOPICS = ["New photos", "Duplicates removed", "Photos", "Album pages", "The 1953 wedding folder", "Deeds and documents", "Newspapers", "Maps and books"], saved = {};
  function done(q) { var a = saved[q.id]; return !!(a && (a.pick || (a.text || "").trim())); }

  function picture(f) {
    var href = f.doc ? FH.docHref(f.n) : f.src;
    if (!f.src) return '<div class="ck-none">' + esc(f.why || "Video clip, on the family’s drive") + "</div>";
    return '<a href="' + esc(href) + '" target="_blank" rel="noopener" aria-label="Open number ' + f.n + ' larger"><img src="' + esc(f.src) + '" alt="' + esc(f.desc || "File " + f.n) + '" loading="lazy"></a>';
  }
  function facts(f) {
    var row = function (k, v) { return v ? "<dt>" + k + "</dt><dd>" + v + "</dd>" : ""; };
    return "<dl>" + row("Date now", esc(f.date || "None")) + row("People now", esc(f.people.join(", "))) + row("Names on the copies", f.was.map(esc).join("<br>")) + row("New name", esc(f.to)) + row("File", esc(f.name) + " (no. " + f.n + ")") + "</dl>";
  }
  function files(q) {
    var many = q.files.length > 2;
    /* A long list with no pictures at all shows only its details. */
    var grid = !many || q.files.some(function (f) { return f.src || !f.why; });
    return (!grid ? "" : '<ul class="ck-files' + (many ? " many" : "") + '">' + q.files.map(function (f) {
      return "<li>" + picture(f) + (many ? "<p>No. " + f.n + (f.date ? " (" + esc(f.date) + ")" : "") + "</p>" : facts(f)) + "</li>";
    }).join("") + "</ul>") + (many ? "<details><summary>File names and details</summary><ul>" + q.files.map(function (f) { return "<li>No. " + f.n + facts(f) + "</li>"; }).join("") + "</ul></details>" : "");
  }
  function card(q) {
    var a = saved[q.id] || {};
    return '<article class="question" id="q-' + q.id + '"><h3 id="h-' + q.id + '">' + esc(q.q) + "</h3>" + (q.tip ? "<p>" + esc(q.tip) + "</p>" : "") + files(q) +
      '<ul class="sides" role="radiogroup" aria-labelledby="h-' + q.id + '">' + q.opts.concat([{ says: UNSURE }]).map(function (o) {
        return '<li><label class="side-pick"><input type="radio" name="pick-' + q.id + '" data-pick="' + q.id + '" value="' + esc(o.says) + '"><span>' + esc(o.says) + "</span></label></li>";
      }).join("") + "</ul>" +
      '<label class="small" for="n-' + q.id + '">' + (q.files.length > 1 ? "Anything else you know. If the answer differs by picture, give its number." : "Another answer, or anything else you know") +
      '</label><textarea id="n-' + q.id + '" data-q="' + q.id + '" rows="2"></textarea>' +
      '<p class="small"><button type="button" class="linkish" data-clear="' + q.id + '" hidden>Clear my answer</button></p></article>';
  }

  document.addEventListener("DOMContentLoaded", function () {
    var $ = function (id) { return document.getElementById(id); }, list = $("question-list"), note = $("export-note"), all = FH.checks;
    var slug = function (t) { return "t-" + t.toLowerCase().replace(/\W+/g, "-"); };
    var groups = TOPICS.map(function (t) { return [t, all.filter(function (q) { return q.topic === t; })]; }).filter(function (g) { return g[1].length; });
    $("topic-nav").innerHTML = groups.map(function (g) { return '<a class="chip" href="#' + slug(g[0]) + '">' + g[0] + " (" + g[1].length + ")</a>"; }).join("");
    list.innerHTML = groups.map(function (g) { return '<section><h2 id="' + slug(g[0]) + '">' + g[0] + "</h2>" + g[1].map(card).join("") + "</section>"; }).join("") || "<p>Nothing to check right now.</p>";
    if (FH.checked.length) {
      $("settled-box").hidden = false;
      $("settled").innerHTML = '<ul class="settled-list">' + FH.checked.map(function (x) { return "<li><b>" + esc(x.q) + "</b><p>" + esc(x.answer) + '</p><p class="small muted">No. ' + x.files.join(", ") + "</p></li>"; }).join("") + "</ul>";
    }
    function count() {
      var n = all.filter(done).length;
      $("progress").textContent = n ? n + " of " + all.length + " answered." : all.length + " to look at. Answer as many as you like.";
      all.forEach(function (q) { list.querySelector('[data-clear="' + q.id + '"]').hidden = !STORE.canEdit() || !done(q); });
    }
    function change(id, key, value) {
      var a = saved[id] || (saved[id] = { pick: null, text: "" }), every = STORE.all("answer");
      a[key] = value;
      if (a.pick || a.text) every[id] = a; else { delete every[id]; delete saved[id]; }
      count();
      STORE.sync("answer", every);
    }
    /* Shows what the database has, leaving alone a box someone is typing in. */
    function fill() {
      var can = STORE.canEdit(), every = STORE.all("answer");
      saved = {};
      all.forEach(function (q) { if (every[q.id]) saved[q.id] = every[q.id]; });
      list.querySelectorAll("[data-pick]").forEach(function (i) { i.disabled = !can; i.checked = (saved[i.dataset.pick] || {}).pick === i.value; });
      list.querySelectorAll("[data-q]").forEach(function (t) {
        t.disabled = !can;
        var id = t.dataset.q, now = (saved[id] || {}).text || "";
        if (t !== document.activeElement) t.value = now;
        else if (t.value !== now) (saved[id] || (saved[id] = { pick: null, text: "" })).text = t.value;
      });
      count();
    }
    document.addEventListener("fh-store", fill);
    fill();
    list.addEventListener("input", function (e) {
      var d = e.target.dataset;
      if (d.q) change(d.q, "text", e.target.value); else if (d.pick) change(d.pick, "pick", e.target.value);
    });
    list.addEventListener("click", function (e) {
      var id = e.target.dataset.clear, every = STORE.all("answer");
      if (!id) return;
      delete saved[id]; delete every[id];
      STORE.sync("answer", every);
      $("n-" + id).value = "";
      fill();
    });
    $("export-btn").addEventListener("click", function () {
      var out = all.filter(done).map(function (q) { return { id: q.id, question: q.q, files: q.files.map(function (f) { return f.n; }), choice: saved[q.id].pick || null, answer: (saved[q.id].text || "").trim() }; });
      if (!out.length) { note.textContent = "Nothing to download yet. Answer at least one question first."; return; }
      var a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify({ exported: new Date().toISOString(), answers: out }, null, 2)], { type: "application/json" }));
      a.download = "names-and-dates.json";
      a.click();
      note.textContent = "Saved names-and-dates.json with " + out.length + (out.length === 1 ? " answer." : " answers.");
    });
    function follow() { var el = location.hash.length > 1 && $(decodeURIComponent(location.hash.slice(1))); if (el) el.scrollIntoView({ block: "start" }); }
    window.addEventListener("load", follow);
    follow();
  });
})();
