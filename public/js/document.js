/* One document behind the confidence markers (document.html?id=2068), or the list of all of them.
   data/documents.js: number -> { t: title, k: kind, d: date, f: file name, p: pictures, x: text file, only: why just the facts are shown, u: where to read the original, cut: private details were taken out } */
(function () {
  var FH = window.FH, EV = FH.evidence, DOCS = FH.documents || {}, esc = FH.esc;
  var KIND = { record: "Record", newspaper: "Newspaper", picture: "Picture", memory: "Family memory", research: "Family research", book: "Book or article" };

  /* Every statement that uses each document: { id: [[label, href, what the document says, statement], ...] } */
  function uses() {
    var out = {};
    function add(c, label, href, text) {
      ((c && c.src) || []).forEach(function (s) {
        var list = (out[s[0]] = out[s[0]] || []);
        if (!list.some(function (u) { return u[1] === href && u[2] === s[2] && u[3] === text; })) list.push([label, href, s[2], text]);
      });
    }
    FH.people.forEach(function (p) {
      var e = EV.people[p.id] || {}, h = FH.personHref(p.id);
      add(e.birth, p.name, h, "Birth"); add(e.death, p.name, h, "Death"); add(e.parents, p.name, h, "Parents");
      (e.marriages || []).forEach(function (m) { add(m, p.name, h, m.text || "Marriage"); });
      FH.flat(e.bio).forEach(function (c) { add(c, p.name, h, c.t); });
      if (FH.otherNames) FH.otherNames(p).forEach(function (n) { add(n, p.name, h, "Other name: " + n.n); });
    });
    FH.stories.forEach(function (s) { FH.storyClaims(s.id).forEach(function (c) { add(c, s.title, FH.storyHref(s.id), c.t); }); });
    FH.presence.forEach(function (r) { add(r, FH.place(r.placeId).name, FH.placeHref(r.placeId), r.label); });
    FH.photos.forEach(function (p) { add(EV.photos[p.id], "Photo", p.src, p.caption); });
    (FH.questions || []).forEach(function (q) {
      (q.sides || []).forEach(function (s) { add({ src: (s.docs || []).map(function (d) { return [d[0], 0, d[1]]; }) }, "Contradiction: " + q.q, FH.questionHref(q.id), "Answer: " + s.says); });
    });
    return out;
  }

  function usedHtml(list) {
    if (!list || !list.length) return "";
    var by = {}, order = [];
    list.forEach(function (u) { if (!by[u[1]]) { by[u[1]] = []; order.push(u[1]); } by[u[1]].push(u); });
    var item = function (h) {
      return '<li><a class="title" href="' + esc(h) + '">' + esc(by[h][0][0]) + "</a><ul>" + by[h].map(function (u) {
        return "<li>" + esc(u[3]) + '<span class="muted">This document: ' + esc(u[2]) + "</span></li>";
      }).join("") + "</ul></li>";
    };
    return '<section class="section doc-used"><h2>Where this site uses it</h2><ul>' + order.slice(0, 12).map(item).join("") + "</ul>" +
      (order.length > 12 ? "<details><summary>" + (order.length - 12) + " more</summary><ul>" + order.slice(12).map(item).join("") + "</ul></details>" : "") + "</section>";
  }

  function one(id, d, main) {
    document.title = d.t + " · Mueller Family History";
    var pics = d.p || [], many = pics.length > 6;
    main.innerHTML = '<div class="page-head"><p class="eyebrow"><a href="document.html">All documents</a></p><h1>' + esc(d.t) + "</h1>" +
      '<p class="lede">' + esc([d.k, d.d].filter(Boolean).join(", ")) + '</p><p class="doc-file"><span class="muted">File in the family archive:</span> ' + esc(d.f) + "</p></div>" +
      (FH.isRetelling(id) ? '<p class="doc-only">This was written by the family from other documents. It helps show where to look, but this site does not count it as evidence.</p>' : "") +
      (d.only ? '<p class="doc-only">' + esc(d.only) + "</p>" : "") + (d.u ? '<p><a href="' + esc(d.u) + '" target="_blank" rel="noopener">Read the original article</a></p>' : "") + (d.cut ? '<p class="doc-only">' + esc(d.cut) + "</p>" : "") +
      (many && d.words ? '<div class="doc-find"><label for="doc-q">Find words in these pages</label><input type="search" id="doc-q" autocomplete="off"><p id="doc-n" role="status"></p></div>' : "") +
      '<div id="doc-text" class="doc-text" hidden></div><div class="doc-pages">' + pics.map(function (p, i) {
        var slide = /slide-(\d+)/.exec(p[0]), name = slide ? "Slide " + slide[1] : pics.length > 1 ? "Page " + (i + 1) : "Full size";
        return '<figure' + (slide ? ' id="slide-' + slide[1] + '"' : "") + ' data-i="' + i + '"><a href="' + esc(p[0]) + '" target="_blank" rel="noopener"><img src="' + esc(p[0]) + '" width="' + p[1] + '" height="' + p[2] + '" alt="' + esc(d.t) + (pics.length > 1 ? ", page " + (i + 1) : "") + '"' + (i > 1 ? ' loading="lazy"' : "") + "></a><figcaption>" + name + "</figcaption></figure>";
      }).join("") + "</div>" + usedHtml(uses()[id]);
    var at = /^#slide-\d+$/.test(location.hash) && document.getElementById(location.hash.slice(1));
    if (at) at.scrollIntoView({ block: "start" });
    if (d.x) fetch(d.x).then(function (r) { if (!r.ok) throw 0; return r.text(); }).then(function (t) {
      var box = document.getElementById("doc-text");
      box.innerHTML = t.split("\n").filter(function (l) { return l.trim(); }).map(function (l) {
        var li = /^\s*(?:[•◦▪⁃-]|\d+\.)\s+/.test(l);
        return '<p' + (li ? ' class="li"' : "") + ">" + esc(l.trim()).replace(/https?:\/\/[^\s<]+/g, function (u) { return '<a href="' + u + '" target="_blank" rel="noopener">' + u + "</a>"; }) + "</p>";
      }).join("");
      box.hidden = false;
    }).catch(function () { var b = document.getElementById("doc-text"); b.hidden = false; b.innerHTML = "<p>The text did not load. Please reload the page.</p>"; });
    var q = document.getElementById("doc-q");
    if (q) q.addEventListener("input", function () {
      var w = q.value.toLowerCase().split(/\s+/).filter(Boolean), n = 0;
      main.querySelectorAll(".doc-pages figure").forEach(function (f) {
        var t = (d.words[+f.dataset.i] || "").toLowerCase(), ok = w.every(function (x) { return t.indexOf(x) >= 0; });
        f.hidden = !ok; n += ok;
      });
      document.getElementById("doc-n").textContent = w.length ? n + (n === 1 ? " page has" : " pages have") + (w.length > 1 ? " all of those words." : " that word.") : "";
    });
  }

  function all(main) {
    var U = uses(), ids = Object.keys(DOCS), kinds = {};
    ids.forEach(function (i) { kinds[DOCS[i].k] = 1; });
    ids.sort(function (a, b) { return (DOCS[a].d || "9999") < (DOCS[b].d || "9999") ? -1 : 1; });
    main.innerHTML = '<div class="page-head"><h1>Documents</h1><p class="lede">The records, letters, newspapers, photos and family write-ups behind the statements on this site.</p></div>' +
      '<div class="doc-filters"><div><label for="dl-kind">Show</label><select id="dl-kind"><option value="">Every kind</option>' + Object.keys(kinds).sort().map(function (k) { return "<option>" + esc(k) + "</option>"; }).join("") +
      '</select></div><div><label for="dl-q">Search</label><input type="search" id="dl-q" placeholder="A name, year or word" autocomplete="off"></div></div><p id="dl-n" role="status"></p><ul class="linklist" id="dl"></ul>';
    var hay = {};
    ids.forEach(function (i) { hay[i] = [DOCS[i].t, DOCS[i].d, DOCS[i].f, (U[i] || []).map(function (u) { return u[0] + " " + u[2]; }).join(" ")].join(" ").toLowerCase(); });
    function draw() {
      var k = document.getElementById("dl-kind").value, w = document.getElementById("dl-q").value.toLowerCase().split(/\s+/).filter(Boolean);
      var list = ids.filter(function (i) { return (!k || DOCS[i].k === k) && w.every(function (x) { return hay[i].indexOf(x) >= 0; }); });
      document.getElementById("dl-n").textContent = list.length + (list.length === 1 ? " document" : " documents");
      document.getElementById("dl").innerHTML = list.map(function (i) {
        return '<li><a class="title" href="' + FH.docHref(i) + '">' + esc(DOCS[i].t) + '</a><span class="sub">' + esc([DOCS[i].k, DOCS[i].d].filter(Boolean).join(", ")) + (FH.isRetelling(i) ? " · a family write-up, not counted as evidence" : "") + (DOCS[i].only ? " · only the facts used are shown" : "") + "</span></li>";
      }).join("") || '<li class="empty">No documents match.</li>';
    }
    main.addEventListener("input", draw); draw();
  }

  document.addEventListener("DOMContentLoaded", function () {
    var main = document.getElementById("doc-main"), id = FH.param("id");
    if (id && DOCS[id]) one(id, DOCS[id], main);
    else { all(main); if (id) main.querySelector(".lede").textContent = "That document is not on the site. These are the ones that are."; }
  });
})();
