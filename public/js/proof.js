/* The Needs proof page: every statement with no source, or only one, a single topic at a time.
   The list is worked out from the same sources as the confidence markers, so it shrinks as proof is added.
   The address keeps the topic (proof.html#person:eh-mueller), so one can be linked to. */
(function () {
  var FH = window.FH, EV = FH.evidence, DOCS = FH.documents || {}, esc = FH.esc;
  var KINDS = [["person", "People"], ["story", "Stories"], ["place", "Places"], ["photo", "Photos"]];

  /* What would settle a statement, from the kind of fact it is. */
  var LOOK = {
    birth: "A birth or baptism record, or a gravestone with the date",
    death: "A death certificate, an obituary, or a gravestone with the date",
    parents: "A birth or baptism record, or an obituary that names the parents",
    marriage: "A marriage certificate or license, or a newspaper wedding notice",
    name: "A record, letter or captioned photo that uses this name",
    photo: "A print with the names written on it, or someone who can say who is pictured"
  };
  var STAY = {
    grave: "A gravestone photo or cemetery record", school: "A school record, yearbook or diploma", work: "A city directory, census page or company paper",
    military: "A discharge paper, muster roll or draft card", battle: "A muster roll, pension file or discharge paper", travel: "A passenger list, ticket, postcard or dated photo",
    lived: "A census page, city directory or deed with this address", home: "A census page, city directory or deed with this address",
    household: "A census page or city directory", origin: "A passenger list, baptism record or village record", institution: "The institution’s own register or a census page",
    club: "A club minute book, program or newspaper item"
  };
  var WORDS = [
    [/\b(married|wedding|eloped)\b/i, LOOK.marriage], [/\b(born|baptized|birth)\b/i, LOOK.birth], [/\b(died|death|buried)\b/i, LOOK.death],
    [/\b(army|navy|air force|marines|enlisted|regiment|infantry|war|sergeant|lieutenant|discharged)\b/i, "A discharge paper, muster roll, pension file or draft card"],
    [/\b(school|college|university|graduated|studied|degree)\b/i, STAY.school],
    [/\b(bought|purchased|sold|owned|deed|acres)\b/i, "A deed, tax record or newspaper item"],
    [/\b(worked|job|company|career|president|salesman|carpenter|plumber|dentist|lithograph\w*)\b/i, STAY.work],
    [/\b(lived|living|moved|street|address|flat)\b/i, STAY.lived],
    [/\b(club|society|yacht)\b/i, STAY.club]
  ];
  function look(text) {
    for (var i = 0; i < WORDS.length; i++) if (WORDS[i][0].test(text)) return WORDS[i][1];
    return "A letter, newspaper item, record or captioned photo from the time";
  }

  function topics() {
    var out = [];
    function topic(kind, id, name, href, sort) {
      var t = { key: kind + ":" + id, kind: kind, name: name, href: href, sort: sort, items: [] };
      t.add = function (c, text, how) {
        if (!c) return;
        var level = FH.level(c.src);
        if (level === "none" || level === "low") t.items.push({ c: c, text: text, how: how, none: level === "none" });
      };
      out.push(t);
      return t;
    }
    var years = function (r) { return r.startYear === r.endYear ? r.startYear : r.startYear + "–" + r.endYear; };
    var stay = function (r) { return STAY[r.kind] || look(r.label); };

    FH.people.slice().sort(FH.byBirth).forEach(function (p, i) {
      var e = EV.people[p.id] || {}, t = topic("person", p.id, p.name, FH.personHref(p.id), i);
      if (p.birthLabel) t.add(e.birth || {}, "Born " + p.birthLabel, LOOK.birth);
      if (p.deathLabel && p.deathLabel !== "living") t.add(e.death || {}, "Died " + String(p.deathLabel).replace(/^d\. /, ""), LOOK.death);
      if ((p.parentIds || []).length) t.add(e.parents || {}, "Child of " + FH.parents(p).map(function (x) { return x.name; }).join(" and "), LOOK.parents);
      (e.marriages || []).forEach(function (m) { t.add(m, m.text, LOOK.marriage); });
      FH.flat(e.bio).forEach(function (c) { t.add(c, c.t, look(c.t)); });
      FH.otherNames(p).forEach(function (n) { t.add(n, n.k + " " + n.n, LOOK.name); });
      FH.presenceFor(p.id).forEach(function (r) { t.add(r, FH.place(r.placeId).name + ", " + years(r) + ": " + r.label, stay(r)); });
    });
    FH.stories.forEach(function (s) {
      var t = topic("story", s.id, s.title, FH.storyHref(s.id), s.yearStart || 0);
      FH.storyClaims(s.id).forEach(function (c) { t.add(c, c.t, look(c.t)); });
    });
    FH.places.forEach(function (pl) {
      var t = topic("place", pl.id, pl.name, FH.placeHref(pl.id), pl.name);
      FH.presence.forEach(function (r) {
        if (r.placeId !== pl.id) return;
        var who = r.personIds.map(FH.person).filter(Boolean).map(function (p) { return p.name; });
        t.add(r, years(r) + ": " + r.label + " (" + (who.length > 3 ? who.slice(0, 3).join(", ") + " and " + (who.length - 3) + " more" : who.join(", ")) + ")", stay(r));
      });
    });
    FH.photos.forEach(function (ph) {
      var t = topic("photo", ph.id, ph.caption, ph.src, ph.caption);
      t.img = ph.src;
      t.add(EV.photos[ph.id] || {}, ph.caption, LOOK.photo);
    });
    return out.filter(function (t) { return t.items.length; });
  }

  function docs(src) {
    return src.map(function (s) {
      var name = s[0] === null ? "" : '<a href="' + FH.docHref(s[0]) + '" target="_blank" rel="noopener">' + esc(s[0] === "deck" ? "Mueller History slides" : (DOCS[s[0]] || {}).t || "Document " + s[0]) + "</a>: ";
      return "<span>" + name + esc(s[2]) + "</span>";
    }).join("");
  }
  function item(x) {
    var real = FH.real(x.c.src), told = FH.retold(x.c.src);
    return '<li class="pf-item"><p><b>' + esc(x.text) + "</b></p><dl>" +
      (real.length ? "<dt>What we have</dt><dd>" + docs(real) + "</dd>" : "") +
      (told.length ? "<dt>Where the family wrote it</dt><dd>" + docs(told) + "</dd>" : "") +
      "<dt>What would prove it</dt><dd>" + esc(x.how) + "</dd></dl></li>";
  }
  function counts(t) {
    var none = t.items.filter(function (x) { return x.none; }).length, one = t.items.length - none;
    return [none ? none + " with no source" : "", one ? one + " with one source" : ""].filter(Boolean).join(", ");
  }

  document.addEventListener("DOMContentLoaded", function () {
    var all = topics(), body = document.getElementById("pf-body"), nav = document.getElementById("pf-kinds");
    var of = function (kind) { return all.filter(function (t) { return t.kind === kind; }).sort(function (a, b) { return a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0; }); };
    nav.innerHTML = KINDS.map(function (k) { return '<button type="button" data-kind="' + k[0] + '">' + k[1] + " (" + of(k[0]).length + ")</button>"; }).join("");

    function draw(move) {
      var key = decodeURIComponent(location.hash.slice(1)), t = all.filter(function (x) { return x.key === key; })[0];
      var kind = t ? t.kind : KINDS.some(function (k) { return k[0] === key; }) ? key : "person", list = of(kind);
      var label = KINDS.filter(function (k) { return k[0] === kind; })[0][1].toLowerCase();
      nav.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.kind === kind)); });
      if (!t) {
        body.innerHTML = list.length ? '<ul class="pf-list">' + list.map(function (x) {
          return '<li><a href="#' + esc(encodeURIComponent(x.key)) + '"><b>' + esc(x.name) + "</b><span>" + counts(x) + "</span></a></li>";
        }).join("") + "</ul>" : "<p>Nothing here needs proof.</p>";
        return;
      }
      var none = t.items.filter(function (x) { return x.none; }), one = t.items.filter(function (x) { return !x.none; }), next = list[list.indexOf(t) + 1];
      var part = function (title, note, rows) { return rows.length ? "<h3>" + title + " (" + rows.length + ')</h3><p class="muted small">' + note + '</p><ul class="pf-list">' + rows.map(item).join("") + "</ul>" : ""; };
      body.innerHTML = '<div class="pf-topic"><a href="#' + kind + '">All ' + label + '</a><h2 tabindex="-1">' + esc(t.name) + "</h2>" +
        '<p><a href="' + esc(t.href) + '" target="_blank" rel="noopener">' + (t.kind === "photo" ? "Open the photo" : "Open this page") + "</a></p>" +
        (t.img ? '<img src="' + esc(t.img) + '" alt="' + esc(t.name) + '" style="max-height:340px;border-radius:8px">' : "") +
        part("No source yet", "No document or memory has been linked to these. Start here.", none) +
        part("Only one source", "These have some support. A second source would make them stronger.", one) +
        '<div class="pf-foot">' + (next ? '<a class="btn" href="#' + esc(encodeURIComponent(next.key)) + '">Next: ' + esc(next.name) + "</a>" : "") + '<a class="btn" href="#' + kind + '">All ' + label + "</a></div></div>";
      if (move) { window.scrollTo(0, 0); body.querySelector("h2").focus({ preventScroll: true }); }
    }
    nav.addEventListener("click", function (e) { var k = e.target.dataset.kind; if (k) location.hash = k; });
    window.addEventListener("hashchange", function () { draw(true); });
    draw();
  });
})();
