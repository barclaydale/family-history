/* Which wiki pages (people, stories, places) someone has checked and marked as verified.
   New approvals are kept in this browser until they are exported; approvals already sent in
   are in data/reviews.js, where everyone sees them. The newer of the two wins. */
(function () {
  var FH = window.FH, KEY = "fh-reviews", memory = null;
  var SENT = FH.reviewed || { approved: {}, notes: [] };
  var R = (FH.reviews = {});
  R.KINDS = { person: "Person", story: "Story", place: "Place" };

  R.load = function () {
    var s = memory;
    if (!s) try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* private browsing */ }
    s = s || {};
    s.approved = s.approved || {}; s.name = s.name || "";
    return s;
  };
  /* False when the browser will not keep it past this visit. */
  R.save = function (s) {
    try { localStorage.setItem(KEY, JSON.stringify(s)); memory = null; return true; }
    catch (e) { memory = s; return false; }
  };

  /* ---------- the pages ---------- */
  var HREF = { person: FH.personHref, story: FH.storyHref, place: FH.placeHref };
  function make(kind, o) { return { key: kind + ":" + o.id, kind: kind, id: o.id, title: o.name || o.title, href: HREF[kind](o.id), item: o }; }
  R.pages = function () {
    var from = {};
    FH.presence.forEach(function (r) { from[r.placeId] = Math.min(from[r.placeId] || 9999, r.startYear); });
    return FH.people.slice().sort(FH.byBirth).map(function (p) { return make("person", p); })
      .concat(FH.stories.slice().sort(function (a, b) { return (a.yearStart || 0) - (b.yearStart || 0); }).map(function (s) { return make("story", s); }))
      .concat(FH.places.slice().sort(function (a, b) { return (from[a.id] || 9999) - (from[b.id] || 9999); }).map(function (p) { return make("place", p); }));
  };
  R.page = function (kind, id) {
    var o = kind === "person" ? FH.person(id) : kind === "story" ? FH.story(id) : FH.place(id);
    return o ? make(kind, o) : null;
  };
  R.claims = function (pg) {
    return pg.kind === "person" ? FH.personClaims(pg.id) : pg.kind === "story" ? FH.storyClaims(pg.id)
      : FH.presence.filter(function (r) { return r.placeId === pg.id; });
  };

  /* A short fingerprint of everything the page says. New sources do not change it; new words do. */
  R.print = function (pg) {
    var o = pg.item, E = FH.evidence, said = function (c) { return c ? [c.t || c.text || "", c.c || ""] : 0; };
    var recs = function (list) { return list.map(function (r) { return [r.placeId, r.startYear, r.endYear, r.label, r.c || "", r.personIds]; }); };
    var pics = function (ids) { return (ids || []).map(FH.photo).filter(Boolean).map(function (p) { return [p.caption, p.note || ""]; }); };
    var bits;
    if (pg.kind === "person") {
      var e = E.people[o.id] || {};
      bits = [o.name, o.birthLabel, o.deathLabel, o.parentIds, o.spouseIds, o.childIds, o.note, e.bio ? "" : o.bio, said(e.birth), said(e.death), said(e.parents),
        (e.marriages || []).map(said), FH.flat(e.bio).map(said), FH.otherNames(o).map(function (n) { return [n.n, n.k]; }),
        recs(FH.presence.filter(function (r) { return r.personIds.indexOf(o.id) !== -1; })).map(function (r) { return r.slice(0, 5); }), pics(o.photoIds)];
    } else if (pg.kind === "story") bits = [o.title, o.years, o.summary, o.peopleIds, o.placeIds, FH.flat(E.stories[o.id]).map(said), pics(o.photoIds)];
    else bits = [o.name, o.blurb, o.modern, o.approx, recs(FH.presence.filter(function (r) { return r.placeId === o.id; })),
      pics(FH.photos.filter(function (p) { return p.placeId === o.id; }).map(function (p) { return p.id; }))];
    var text = JSON.stringify(bits), h = 2166136261;
    for (var i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36);
  };

  /* ---------- approvals ---------- */
  function newest(key) {
    var mine = R.load().approved[key], sent = SENT.approved[key];
    return mine && (!sent || mine.when >= sent.when) ? mine : sent;
  }
  /* Notes from data/reviews.js, then the ones still in this browser. Newest first. */
  R.notes = function (key) {
    var sent = (SENT.notes || []).map(function (n) { return Object.assign({ sent: true }, n); }), known = {};
    sent.forEach(function (n) { known[n.id] = 1; });
    return sent.concat((R.load().notes || []).filter(function (n) { return !known[n.id]; }).map(function (n) { return Object.assign({ status: "open" }, n); }))
      .filter(function (n) { return !key || n.page === key; }).sort(function (a, b) { return a.when < b.when ? 1 : -1; });
  };
  /* An answered note nobody has approved the page since. */
  R.isNews = function (pg, n) {
    var a = newest(pg.key);
    return !!n.updated && !(a && !a.off && a.when >= n.updated);
  };
  R.pageOf = function (key) { var i = key.indexOf(":"); return R.page(key.slice(0, i), key.slice(i + 1)); };
  /* status: "waiting", "verified", "changed" (approved once, but the page says something new)
     or "updated" (someone's note was answered and the page needs another look) */
  R.state = function (pg) {
    var a = newest(pg.key);
    if (R.notes(pg.key).some(function (n) { return R.isNews(pg, n); })) return { status: "updated" };
    if (!a || a.off) return { status: "waiting" };
    if (R.notes(pg.key).some(function (n) { return n.status === "open" && n.when > a.when; })) return { status: "waiting" }; // someone found a problem since
    return { status: a.print === R.print(pg) ? "verified" : "changed", by: a.by, when: a.when };
  };
  R.approve = function (pg, name) {
    var s = R.load();
    s.name = name;
    s.approved[pg.key] = { by: name, when: new Date().toISOString(), print: R.print(pg) };
    return R.save(s);
  };
  R.undo = function (pg) {
    var s = R.load();
    if (SENT.approved[pg.key]) s.approved[pg.key] = { off: true, when: new Date().toISOString(), by: s.name };
    else delete s.approved[pg.key];
    return R.save(s);
  };
  R.day = function (iso) { return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); };
  R.LABEL = { waiting: "Needs approval", changed: "Changed since it was approved", updated: "Updated for your review", verified: "Verified" };
  R.badge = function (st) { return '<span class="rv-badge ' + st.status + '">' + R.LABEL[st.status] + "</span>"; };

  /* ---------- the bar on each wiki page ---------- */
  function bar(box, pg, note) {
    var st = R.state(pg), name = R.load().name, next = null, wait = R.notes(pg.key).filter(function (n) { return n.status === "open"; }).length;
    if (st.status === "verified") {
      var all = R.pages(), at = all.map(function (p) { return p.key; }).indexOf(pg.key);
      next = all.slice(at + 1).concat(all.slice(0, at)).filter(function (p) { return R.state(p).status !== "verified"; })[0];
    }
    box.className = "rv-bar " + st.status;
    box.innerHTML = '<div class="rv-say">' + R.badge(st) + "<span>" +
      (st.status === "verified" ? "Checked by " + FH.esc(st.by) + " on " + R.day(st.when) + "."
        : st.status === "changed" ? FH.esc(st.by) + " approved this on " + R.day(st.when) + ", and it has changed since. Please look again."
        : st.status === "updated" ? "This page has new information from a family note. See what changed below, then approve it if it is right."
        : "Is everything on this page right?") + (wait ? " " + wait + (wait === 1 ? " note is" : " notes are") + " waiting for an update." : "") + "</span></div>" +
      '<form class="rv-do">' + (st.status === "verified"
        ? '<button type="button" class="linkish" data-undo>Undo</button>' + (next ? '<a class="btn" href="' + next.href + '">Next page to check</a>' : "")
        : (name ? "" : '<label for="rv-name">Your name</label><input type="text" id="rv-name" autocomplete="given-name" maxlength="40">') +
          '<button type="submit" class="btn primary">Mark as verified</button>') +
      '<a href="approvals.html">All approvals</a></form><p class="rv-note small" role="status">' + FH.esc(note || "") + "</p>";
  }
  document.addEventListener("DOMContentLoaded", function () {
    var kind = document.body.dataset.wiki, pg = kind && R.page(kind, FH.param("id"));
    if (!pg) return;
    var head = document.querySelector(".head-text, .story-head"), box = document.createElement("section");
    if (!head) return;
    box.setAttribute("aria-label", "Approval"); box.dataset.noNames = "";
    head.parentNode.insertBefore(box, head.classList.contains("story-head") ? head.nextSibling : null);
    if (head.classList.contains("head-text")) head.parentNode.parentNode.insertBefore(box, head.parentNode.nextSibling);
    bar(box, pg);
    document.addEventListener("fh-notes", function () { bar(box, pg); });
    var lost = "This browser can’t keep this after you close the page. Export it from All approvals first.";
    box.addEventListener("submit", function (e) {
      e.preventDefault();
      var input = box.querySelector("#rv-name"), name = input ? input.value.trim() : R.load().name;
      if (!name) { box.querySelector(".rv-note").textContent = "Please type your name first."; input.focus(); return; }
      bar(box, pg, R.approve(pg, name) ? "" : lost);
      box.querySelector("a, button").focus();
    });
    box.addEventListener("click", function (e) {
      if (!e.target.closest("[data-undo]")) return;
      bar(box, pg, R.undo(pg) ? "" : lost);
      box.querySelector("input, button").focus();
    });
  });
})();
