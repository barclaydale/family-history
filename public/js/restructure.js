/* The Contradictions page: every "!" on the site as a question, with each side's documents linked. Below them, the picture and file
   questions one tap can settle: those in data/checks.js with a `con` heading, drawn by js/checks.js.
   Answers are kept in the family database (js/store.js), so every device shows the same ones. */
(function () {
  var FH = window.FH, EV = FH.evidence, DOCS = FH.documents, STORE = FH.store;
  var TOPICS = ["Births and deaths", "Marriages", "Family and names", "Homes and places", "War service", "Work and the company", "Comet Club", "Photos", "Other"];
  var UNSURE = "Not sure", esc = FH.esc;
  var CHECKS = (FH.checks || []).filter(function (q) { return q.con; }), ALL = FH.questions.concat(CHECKS);
  var CON = ["What year was it?", "Is this the right person?", "Where was it?", "Deeds and records", "Copies and AI pictures"];
  var notes = {}, picks = {};
  function read() {
    var all = STORE.all("answer");
    notes = {}; picks = {};
    Object.keys(all).forEach(function (q) { if (all[q].pick) picks[q] = all[q].pick; if (all[q].text) notes[q] = all[q].text; });
  }

  function docLink(d, slide) {
    if (Array.isArray(d)) { slide = d[1]; d = d[0]; }
    if (typeof slide !== "number" || d !== "deck") slide = 0;
    var doc = DOCS[d];
    return '<a href="' + FH.docHref(d) + (slide ? "#slide-" + slide : "") + '" target="_blank" rel="noopener">' + esc(d === "deck" ? "Mueller History slides" + (slide ? ", slide " + slide : "") : doc ? doc.t : "Document " + d) +
      "</a>" + (doc && doc.d ? ' <span class="muted">(' + esc(doc.d.slice(0, 4)) + (doc.d.charAt(4) === "s" ? "s" : "") + ")</span>" : "");
  }
  function pageLink(h) {
    var m = /^(person|story|place)\.html\?id=(.+)$/.exec(h), o = m && FH[m[1]](m[2]);
    return '<a href="' + esc(h) + '">' + esc(o ? o.name || o.title : "See the page") + "</a>";
  }
  function done(q) { return !!(picks[q.id] || (notes[q.id] || "").trim()); }

  function card(q) {
    var name = "pick-" + q.id, sides = q.sides || [];
    var option = function (says, body) {
      return '<li><label class="side-pick"><input type="radio" name="' + name + '" data-pick="' + q.id + '" value="' + esc(says) + '"' +
        (picks[q.id] === says ? " checked" : "") + "><span>" + esc(says) + "</span></label>" + (body || "") + "</li>";
    };
    return '<article class="question" id="q-' + q.id + '"><h3 id="h-' + q.id + '">' + esc(q.q) + "</h3>" +
      (q.tip ? '<p class="muted small">' + esc(q.tip) + "</p>" : "") +
      (sides.length ? '<ul class="sides" role="radiogroup" aria-labelledby="h-' + q.id + '">' + sides.map(function (s) {
        var row = function (d) { return "<li>" + docLink(d[0], d[2]) + (d[1] ? "<span>" + esc(d[1]) + "</span>" : "") + "</li>"; }, told = FH.retold(s.docs);
        return option(s.says, "<ul>" + FH.real(s.docs).map(row).join("") +
          (s.missing ? "<li>" + esc(s.missing) + "<span>Not on the site</span></li>" : "") +
          (told.length ? '<li class="muted">Also in the family’s write-ups, which don’t count as evidence:<ul>' + told.map(row).join("") + "</ul></li>" : "") + "</ul>");
      }).join("") + option(UNSURE) + "</ul>" : (q.docs ? '<p class="small">Look at: ' + q.docs.map(function (d) { return docLink(d); }).join(", ") + "</p>" : "")) +
      '<label class="small" for="n-' + q.id + '">' + (sides.length ? "Another answer, or how you know" : "Your answer") + '</label><textarea id="n-' + q.id +
      '" data-q="' + q.id + '" rows="2">' + esc(notes[q.id] || "") + "</textarea>" +
      '<p class="small muted">' + (q.pages && q.pages.length ? "Appears on " + q.pages.map(pageLink).join(", ") + ". " : "") +
      '<button type="button" class="linkish" data-clear="' + q.id + '"' + (done(q) ? "" : " hidden") + ">Clear my answer</button></p></article>";
  }

  /* Notes that no longer need an answer, gathered from the statements themselves. */
  function settled() {
    var by = {}, add = function (c, label, href) {
      if (!c || !c.r || c.rk === "answered") return;
      var x = by[c.r] || (by[c.r] = { kind: c.rk, text: c.r, docs: [], label: label, href: href });
      (c.src || []).map(function (s) { return s[0]; }).concat(c.rd || []).forEach(function (d) { if (d !== null && x.docs.indexOf(d) === -1) x.docs.push(d); });
    };
    FH.people.forEach(function (p) {
      var e = EV.people[p.id] || {}, h = FH.personHref(p.id);
      add(e.birth, p.name, h); add(e.death, p.name, h); add(e.parents, p.name, h);
      (e.marriages || []).concat(FH.flat(e.bio)).forEach(function (c) { add(c, p.name, h); });
    });
    FH.stories.forEach(function (s) { FH.storyClaims(s.id).forEach(function (c) { add(c, s.title, FH.storyHref(s.id)); }); });
    FH.presence.forEach(function (r) { add(r, FH.place(r.placeId).name, FH.placeHref(r.placeId)); });
    Object.keys(EV.photos).forEach(function (id) { add(EV.photos[id], "Photo", (FH.photo(id) || {}).src); });
    return Object.keys(by).map(function (k) { return by[k]; });
  }
  function fold(title, rows) {
    return rows.length ? "<details><summary>" + title + " (" + rows.length + ')</summary><ul class="settled-list">' + rows.join("") + "</ul></details>" : "";
  }
  function noteRow(x) {
    return '<li><a href="' + esc(x.href) + '">' + esc(x.label) + "</a><p>" + esc(x.text) + "</p>" +
      (x.docs.length ? '<p class="small">Documents: ' + x.docs.map(function (d) { return docLink(d); }).join(", ") + "</p>" : "") + "</li>";
  }

  document.addEventListener("DOMContentLoaded", function () {
    var $ = function (id) { return document.getElementById(id); }, list = $("question-list"), note = $("export-note");
    var real = FH.questions.filter(function (q) { return q.sides && q.sides.length; }), other = FH.questions.filter(function (q) { return real.indexOf(q) === -1; });
    var groups = TOPICS.map(function (t) { return [t, real.filter(function (q) { return (TOPICS.indexOf(q.topic) === -1 ? "Other" : q.topic) === t; })]; })
      .concat([["Open questions", other]]).concat(CON.map(function (t) { return [t, CHECKS.filter(function (q) { return q.con === t; })]; })).filter(function (g) { return g[1].length; });
    var slug = function (t) { return "t-" + t.toLowerCase().replace(/\W+/g, "-"); };
    $("topic-nav").innerHTML = groups.map(function (g) { return '<a class="chip" href="#' + slug(g[0]) + '">' + g[0] + " (" + g[1].length + ")</a>"; }).join("");
    list.innerHTML = groups.map(function (g) { return '<section><h2 id="' + slug(g[0]) + '">' + g[0] + "</h2>" + g[1].map(function (q) { return q.con ? FH.checkCard(q) : card(q); }).join("") + "</section>"; }).join("");
    var past = settled();
    $("settled").innerHTML =
      fold("Answered by the family", (FH.answered || []).concat((FH.checked || []).filter(function (q) { return q.con; })).map(function (a) {
        return "<li><b>" + esc(a.q) + "</b><p>" + esc(a.answer) + "</p>" + (a.docs ? '<p class="small">Documents: ' + a.docs.map(function (d) { return docLink(d); }).join(", ") + "</p>" : "") + "</li>";
      })) +
      fold("Corrected from the documents", past.filter(function (x) { return x.kind === "fixed"; }).map(noteRow)) +
      fold("Known, but not fully proven", past.filter(function (x) { return x.kind !== "fixed"; }).map(noteRow));

    function count() {
      var n = ALL.filter(done).length;
      $("progress").textContent = n ? n + " of " + ALL.length + " answered." : ALL.length + " to look at. Answer as many as you like.";
    }
    function save(q) {
      count();
      list.querySelector('[data-clear="' + q + '"]').hidden = !picks[q] && !(notes[q] || "").trim();
      var all = STORE.all("answer");
      if (picks[q] || notes[q]) all[q] = { pick: picks[q] || null, text: notes[q] || "" }; else delete all[q];
      STORE.sync("answer", all);
    }
    /* Shows what the database has, leaving alone a box someone is typing in. */
    function fill() {
      var can = STORE.canEdit();
      read();
      list.querySelectorAll("[data-pick]").forEach(function (i) { i.disabled = !can; i.checked = picks[i.dataset.pick] === i.value; });
      list.querySelectorAll("[data-q]").forEach(function (t) { t.disabled = !can; if (t !== document.activeElement) t.value = notes[t.dataset.q] || ""; else notes[t.dataset.q] = t.value; });
      list.querySelectorAll("[data-clear]").forEach(function (b) { b.hidden = !can || !picks[b.dataset.clear] && !(notes[b.dataset.clear] || "").trim(); });
      count();
    }
    document.addEventListener("fh-store", fill);
    fill();
    list.addEventListener("input", function (e) {
      var d = e.target.dataset;
      if (d.q) { notes[d.q] = e.target.value; save(d.q); } else if (d.pick) { picks[d.pick] = e.target.value; save(d.pick); }
    });
    list.addEventListener("click", function (e) {
      var q = e.target.dataset.clear;
      if (!q) return;
      delete picks[q]; delete notes[q];
      var box = $("q-" + q);
      box.querySelectorAll("input").forEach(function (i) { i.checked = false; });
      box.querySelector("textarea").value = "";
      save(q);
    });
    $("export-btn").addEventListener("click", function () {
      var out = ALL.filter(done).map(function (q) {
        return { id: q.id, question: q.q, choice: picks[q.id] || null, answer: (notes[q.id] || "").trim() };
      });
      if (!out.length) { note.textContent = "Nothing to download yet. Answer at least one question first."; return; }
      var a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify({ exported: new Date().toISOString(), answers: out }, null, 2)], { type: "application/json" }));
      a.download = "family-answers.json";
      a.click();
      note.textContent = "Saved family-answers.json with " + out.length + (out.length === 1 ? " answer." : " answers.");
    });
    // The questions are drawn after the page loads, so a link to one has to be followed here.
    function follow() {
      var el = location.hash.length > 1 && $(decodeURIComponent(location.hash.slice(1)));
      if (el) el.scrollIntoView({ block: "start" });
    }
    window.addEventListener("load", follow);
    follow();
  });
})();
