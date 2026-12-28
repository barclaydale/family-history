/* Confidence and tags, shared by every page.

   Each claim in data/evidence.js carries its sources: [item, strength, what it says, origin, type].
     strength "proof"   = this one item names the people AND shows the fact (a record, a captioned photo)
     strength "mention" = supports it, but not on its own (memories, retellings, file-name labels)
     origin             = where the information comes from; sources sharing an origin count once
   Levels are worked out here, never stored, so adding a source updates the level by itself:
     High      one proof, or three different sources
     Moderate  two different sources
     Low       one source
   Retellings (window.FH.retellings: slides, family log, outlines) are never counted; they are shown as leads only. */
(function () {
  var FH = window.FH;
  var EV = (FH.evidence = FH.evidence || { people: {}, stories: {}, photos: {}, items: {} });
  var NAMES = { high: "High", moderate: "Moderate", low: "Low", none: "No source yet" };
  var KIND = { record: "Record", newspaper: "Newspaper", picture: "Picture", memory: "Family memory",
    research: "Family research", book: "Book or article" };
  var registry = [];

  var RETOLD = {};
  (FH.retellings || []).forEach(function (id) { RETOLD[id] = 1; });
  FH.isRetelling = function (id) { return !!RETOLD[id]; };
  /* The sources that count, and the retellings that do not. */
  FH.real = function (src) { return (src || []).filter(function (s) { return !RETOLD[s[0]]; }); };
  FH.retold = function (src) { return (src || []).filter(function (s) { return RETOLD[s[0]]; }); };

  FH.origins = function (src) {
    var seen = {};
    FH.real(src).forEach(function (s) { seen[s[3]] = 1; });
    return Object.keys(seen).length;
  };
  FH.level = function (src) {
    src = FH.real(src);
    if (!src.length) return "none";
    if (src.some(function (s) { return s[1] === "proof"; })) return "high";
    var n = FH.origins(src);
    return n >= 3 ? "high" : n === 2 ? "moderate" : "low";
  };
  FH.why = why;
  function why(all) {
    var src = FH.real(all), n = FH.origins(src);
    if (!n) return FH.retold(all).length ? "Only the family’s own write-ups say this. They retell other documents, so they do not count as evidence." : "Nothing in the archive has been matched to this yet.";
    if (src.some(function (s) { return s[1] === "proof"; })) return "At least one source proves this on its own.";
    var hearsay = src.every(function (s) { return s[4] === "memory" || s[4] === "research"; });
    return (n === 1 ? "One source supports this." : n + " different sources support this.") +
      (hearsay ? " It rests on family memory, not on a record." : "");
  }

  /* The marker shown beside a statement. Shape as well as colour carries the level. */
  FH.conf = function (claim, label) {
    claim = claim || { src: [] };
    var level = FH.level(claim.src);
    var i = registry.push(claim) - 1;
    return '<button type="button" class="conf ' + level + (label ? " labelled" : "") + '" data-claim="' + i +
      '" aria-label="' + NAMES[level] + (level === "none" ? "" : " confidence") + '. Show sources">' +
      '<i></i>' + (label ? "<span>" + NAMES[level] + "</span>" : "") +
      (claim.c ? '<b title="The documents disagree">!</b>' : "") + "</button>";
  };

  FH.claimProse = function (paras) {
    return paras.map(function (p) {
      return "<p>" + p.map(function (c) { return FH.esc(c.t) + "&nbsp;" + FH.conf(c); }).join(" ") + "</p>";
    }).join("");
  };

  /* The page that shows one source. */
  FH.docHref = function (item) { return "document.html?id=" + encodeURIComponent(item); };

  /* The question on the Contradictions page that covers a claim marked "!". */
  FH.questionHref = function (id) { return "restructure.html#q-" + encodeURIComponent(id); };

  FH.flat = function (paras) { return [].concat.apply([], paras || []); };
  FH.tally = function (claims) {
    var t = { high: 0, moderate: 0, low: 0, none: 0, all: claims.length };
    claims.forEach(function (c) { t[FH.level(c.src)]++; });
    return t;
  };
  FH.tallyBar = function (claims) {
    var t = FH.tally(claims);
    if (!t.all) return "";
    var words = ["high", "moderate", "low", "none"].filter(function (k) { return t[k]; }).map(function (k) {
      return '<span class="conf-key ' + k + '"><i></i>' + t[k] + " " + NAMES[k].toLowerCase() + "</span>";
    }).join("");
    return '<div class="tally"><span class="muted">Confidence in ' + t.all + " statement" + (t.all === 1 ? "" : "s") +
      ":</span>" + words + '<a href="confidence.html">How this works</a></div>';
  };

  FH.personClaims = function (id) {
    var e = EV.people[id] || {};
    return [e.birth, e.death, e.parents].filter(Boolean).concat(e.marriages || [], FH.flat(e.bio),
      (FH.presence || []).filter(function (pr) { return pr.personIds.indexOf(id) !== -1; }));
  };
  FH.storyClaims = function (id) { return FH.flat(EV.stories[id]); };

  /* Photo grid. The marker rates who and what the caption says is pictured. */
  FH.gallery = function (photos, opts) {
    return '<div class="gallery">' + photos.map(function (ph) {
      var bits = [];
      if (opts && opts.context) {
        var s = ph.storyId && FH.story(ph.storyId), pl = ph.placeId && FH.place(ph.placeId);
        if (s) bits.push('<a href="' + FH.storyHref(s.id) + '">' + FH.esc(s.title) + "</a>");
        if (pl) bits.push('<a href="' + FH.placeHref(pl.id) + '">' + FH.esc(pl.name) + "</a>");
      }
      return '<figure data-ctx="photo:' + FH.esc(ph.id) + '"><a href="' + FH.esc(ph.src) + '" target="_blank" rel="noopener"><img src="' + FH.esc(ph.src) + '" alt="' +
        FH.esc(ph.caption) + '" loading="lazy"></a><figcaption>' + FH.esc(ph.caption) + " " + FH.conf(EV.photos[ph.id]) +
        (ph.note ? ' <span class="muted">' + FH.esc(ph.note) + "</span>" : "") +
        (bits.length ? '<span class="muted" style="display:block;margin-top:3px">' + bits.join(" · ") + "</span>" : "") + "</figcaption></figure>";
    }).join("") + "</div>";
  };

  /* ---------- tags ---------- */
  FH.tagLabel = function (t) { return (FH.tagNames && FH.tagNames[t]) || t.replace(/-/g, " ").replace(/^./, function (c) { return c.toUpperCase(); }); };
  FH.tagHref = function (t) { return "tags.html?tag=" + encodeURIComponent(t); };
  FH.tagsHtml = function (kind, id) {
    var tags = ((FH.tags || {})[kind] || {})[id] || [];
    if (!tags.length) return '<p class="empty">No tags yet.</p>';
    var chip = function (t) { return '<a class="chip tagchip" href="' + FH.tagHref(t) + '">' + FH.esc(FH.tagLabel(t)) + "</a>"; };
    return '<div class="tagset">' + tags.slice(0, 14).map(chip).join("") +
      (tags.length > 14 ? '<button type="button" class="linkish more-tags">' + (tags.length - 14) + " more</button><span hidden>" +
        tags.slice(14).map(chip).join("") + "</span>" : "") + "</div>";
  };

  /* ---------- the sources panel ---------- */
  var pop, opener;
  function close(refocus) { if (pop) { pop.remove(); pop = null; if (refocus && opener) opener.focus(); } }
  function open(btn) {
    var claim = registry[+btn.dataset.claim], level = FH.level(claim.src), src = claim.src || [];
    var same = opener === btn && pop;
    close();
    if (same) return;
    opener = btn;
    pop = document.createElement("div");
    pop.className = "conf-pop";
    pop._ctxFrom = btn; // names in here belong to whatever the marker sits beside
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", "Sources");
    pop.innerHTML = '<div class="conf-pop-head"><span class="conf-key ' + level + '"><i></i>' + NAMES[level] +
      (level === "none" ? "" : " confidence") + '</span><button type="button" class="linkish" data-close>Close</button></div><p>' + why(src) + "</p>" +
      (claim.c ? '<p class="disagree"><b>The documents disagree.</b> ' + FH.esc(claim.c) +
        (claim.q ? ' <a href="' + FH.questionHref(claim.q) + '">Compare them and answer</a>' : "") + "</p>" : "") +
      (claim.r ? '<p class="settled"><b>Note.</b> ' + FH.esc(claim.r) + (claim.rd ? " See also " + claim.rd.map(function (d) {
        return '<a href="' + FH.docHref(d) + '" target="_blank" rel="noopener">' + (d === "deck" ? "the slides" : "no. " + d) + "</a>"; }).join(", ") + "." : "") + "</p>" : "") +
      list(FH.real(src)) + (FH.retold(src).length ? '<p class="retold"><b>Also in the family’s write-ups.</b> Not counted as evidence.</p>' + list(FH.retold(src)) : "") +
      (FH.real(src).length > FH.origins(src) ? '<p class="muted small">Copies and retellings from the same origin count once.</p>' : "") +
      '<a class="small" href="confidence.html">How confidence works</a> · <a class="small" href="document.html">All documents</a>';
    function list(some) {
      return "<ul>" + some.map(function (s) {
        var it = EV.items[s[0]];
        return "<li><b>" + FH.esc(s[2]) + "</b><span>" + (KIND[s[4]] || "Source") + (s[1] === "proof" ? ", proof on its own" : "") +
          (it ? ' · <code>' + FH.esc(it) + "</code>" : s[0] === "deck" ? " · <i>Mueller History</i> slides (v.1)" : "") + "</span>" +
          (s[0] === null ? "" : '<a class="conf-doc" href="' + FH.docHref(s[0]) + '" target="_blank" rel="noopener">' + (s[0] === "deck" ? "View the slides" : "View document") + "</a>") + "</li>";
      }).join("") + "</ul>";
    }
    document.body.appendChild(pop);
    var r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    pop.style.left = Math.max(10, Math.min(r.left - 20, document.documentElement.clientWidth - w - 10)) + window.scrollX + "px";
    pop.style.top = (r.bottom + h + 14 > window.innerHeight && r.top - h - 8 > 70 ? r.top - h - 8 : r.bottom + 8) + window.scrollY + "px";
    pop.querySelector("[data-close]").focus({ preventScroll: true });
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest(".conf");
    if (b) { e.preventDefault(); return open(b); }
    var more = e.target.closest(".more-tags");
    if (more) { more.nextElementSibling.hidden = false; more.remove(); return; }
    if (pop && (e.target.closest("[data-close]") || !e.target.closest(".conf-pop"))) close(!!e.target.closest("[data-close]"));
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(true); });
})();
