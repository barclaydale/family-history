/* Every mention of a person gets a small card: who they are, their years, one line about them.

   Two halves. FH.findNames works out who a name in a sentence belongs to (no page needed, so it
   can be checked from the command line). The rest wraps those names and shows the card.

   Many people here share a name, so the rule is: a missing card is fine, a wrong one is not.
     1. A name only one person has ("Dorothy Dentinger", "Bob Sr.") matches anywhere.
     2. A couple settles itself: only one Ed married a Helen.
     3. Otherwise a full mention earlier in the paragraph decides, then the page's own people
        (the person and their relatives, the story's people, the photo's people).
     4. Still more than one possible person: left as plain text. */
(function () {
  var FH = window.FH;
  var NAMES = FH.names || {};

  /* ---------- hand-kept tables ---------- */

  // Exactly this person, wherever it appears.
  var FORCE = {
    "Captain Mueller": "robert-edward-mueller-captain",
    "Captain Robert": "robert-edward-mueller-captain",
    "Captain Robert Mueller": "robert-edward-mueller-captain",
    "Captain Robert Edward": "robert-edward-mueller-captain",
    "Captain Robert Edward Mueller": "robert-edward-mueller-captain",
    "Charles G.": "johan-gottfried-carl-mueller",
    "Charles G. Mueller": "johan-gottfried-carl-mueller",
    "Charles G. Miller": "johan-gottfried-carl-mueller",
    "Mrs. F. H. Mueller": "frances-helena-alter",
    "Frances Helen Alter": "frances-helena-alter",
    "EHM": "eh-mueller",
    "EH": "eh-mueller",
    "EH Mueller": "eh-mueller",
    "Edward H.": "eh-mueller",
    "Edward R.": "edward-robert-mueller",
    "Amalia \"Louise\" Hannig": "amalia-louise-mueller",
    "Edward de Haas": "edward-de-haas",
    "Ed A.": "edward-albert-mueller-sr",
    "Ed Sr.": "edward-albert-mueller-sr",
    "Edward Albert Jr.": "edward-albert-mueller-jr",
    "Anna D.": "anna-dietrich",
    "Bob Mueller Sr.": "robert-edward-mueller-sr",
    "Bob Mueller Jr.": "robert-thomas-mueller",
    "Bobby Tom Mueller": "robert-thomas-mueller",
    "Helen \"Holly\" Sullivan": "helen-sullivan",
    "Frances Helena \"Helen\" Alter": "frances-helena-alter",
    "Neil Thomas": "neil-thomas",
    "Dorothy (Dentinger) Thomas": "dorothy-dentinger",
    "Dorothy Thomas": "dorothy-dentinger",
    "Arthur Jr.": "arthur-mueller-jr",
    "June Harkey": "carol-harkey",
    "Bud": "arthur-mueller-jr",
    "Susie": "mary-suzanne-mueller",
    "Suzie": "mary-suzanne-mueller",
    "Annie": "anne-mary-ebmeier",
    "Holly": "helen-sullivan",
    "Hollie": "helen-sullivan",
    "Bim": "edward-albert-mueller-jr",
    "Shirley": "shirley-louise-mueller",
    "Genevieve": "genevieve-strong",
    "Fredericka": "fredericka-stroebe",
    "Verna": "verna-heyden",
  };

  // First names people are called by that their entry does not list.
  var ALSO = {
    "frances-helena-alter": ["Helen", "F. Helen"],
    "eh-mueller": ["Edward"],
    "jf-william-mueller": ["Wilhelm"],
    "paulina-mueller": ["Pauline"],
    "robert-julius-mueller": ["Bob"],
    "charles-henry-mueller": ["Charlie"],
    "amanda-theresia-mueller": ["Manda"],
    "elenora-elisa-franziska-mueller": ["Eleanor", "Elenora"],
    "julius-s-mueller-kilroy": ["Julie"],
  };

  // People who share a first name but were always called something else, so it never means them.
  var NOT_CALLED = {
    "Ed": ["eh-mueller", "edward-albert-mueller-jr"], "Ed Mueller": ["eh-mueller", "edward-albert-mueller-jr"],
    "Ken": ["ken-john-ebmeier"], "Ken Ebmeier": ["ken-john-ebmeier"],
    "George": ["george-thomas-mueller"], "George Mueller": ["george-thomas-mueller"],
  };

  // On these pages one bearer of the name is clearly meant.
  var PREFER = {
    "person:frances-helena-alter": { "Julius": "julius-mueller-sr", "Julius Mueller": "julius-mueller-sr" },
    "person:jf-william-mueller": { "Anna": "anna-dietrich" },
    "person:alfred-dentinger": { "Helen": "mary-helen-catharine-mueller" },
    "person:dorothy-dentinger": { "Jeanne": "jeanne-ann-mueller" },
    "person:helen-sullivan": { "Bob": "robert-edward-mueller-sr", "Bob Mueller": "robert-edward-mueller-sr" },
    "person:julius-theodore-mueller": { "Helen": "helen-leinss" },
    "person:arthur-andrew-mueller": { "Eileen": "eileen-hannagan" },
    "person:christian-mueller": { "Helen": "helen-leinss" },
    "place:forest-home-cemetery": { "Edward": "eh-mueller", "Helena": "frances-helena-alter" },
  };

  // Looks like a family name but is not one: businesses, groups, places, and people not in the tree.
  var NOT_PEOPLE = new RegExp([
    "Miller Brothers", "Mueller[- ]Krus", "Mueller Engraving", "Mueller & Wild", "Mueller History",
    "Julius Mueller [Cc]ircle", "Julius Mueller Home", "(?:Captain )?Robert Mueller(?:,? No\\.| Post| Woman| Relief| corps)",
    "Hermann and Robert J\\. Mueller", "Robert Chivas", "Mount Mary", "Martha Washington", "(?:School|Institute|Academy) of Art", "Brothers, Art, and",
    "St\\. [A-Z][a-z]+(?:['’]s)?", "(?:John|Jim|Ann|Eddie) Ebel", "Eddie Mueller",
  ].join("|"), "g");

  // Sentences the rules cannot settle. The pattern marks the spot, id null leaves it plain.
  var OVERRIDES = [
    // someone in the tree
    [/[Uu]ncle Julie stopped/, "Julie", "julius-theodore-mueller"],
    [/named (?:a )?son Robert/, "Robert", "robert-julius-mueller"],
    [/only child of (?:the|this) union was Edward/, "Edward", "eddie-robert-mueller"],
    [/sons Edward, Robert, Julius/, "Edward", "eh-mueller"],
    [/sons Edward, Robert, Julius/, "Robert", "robert-julius-mueller"],
    [/sons Edward, Robert, Julius/, "Julius", "julius-s-mueller-kilroy"],
    [/under Bob 14/, "Bob", "robert-edward-mueller-sr"],
    [/first child of Bob 14/, "Bob", "robert-edward-mueller-sr"],
    [/children include George, born March 8, 1885/, "George", "george-memmel"],
    [/Elenora, Charles, Helen$/, "Helen", "mary-helen-catharine-mueller"],
    [/great-uncle Robert/, "Robert", "robert-edward-mueller-captain"],
    [/found on Julius and Captain/, "Julius", "julius-mueller-sr"],
    [/about Julius and Robert in the Civil War/, "Julius", "julius-mueller-sr"],
    [/about Julius and Robert in the Civil War/, "Robert", "robert-edward-mueller-captain"],
    [/^His father, Julius, is entered/, "Julius", "julius-mueller-sr"],
    [/Elenora and Helen, and his brother Charles/, "Charles", "charles-henry-mueller"],
    [/another, George, in uniform/, "George", "george-alfred-mueller"],
    [/Victoria's sister Maria/, "Maria", "maria-reiss-memmel"],
    [/one son, Julius, somewhere in France/, "Julius", "julius-theodore-mueller"],
    [/postcard from Pewaukee to Ed in Milwaukee/, "Ed", "eh-mueller"],
    [/knew them as Ed Mueller's kids/, "Ed Mueller", "eh-mueller"],
    [/^Uncle Ed was "?one in a million/, "Ed", "eh-mueller"],
    [/her cousin Bob's daughter/, "Bob", "robert-edward-mueller-sr"],
    [/Her own mother, Helen/, "Helen", "mary-helen-catharine-mueller"],
    [/his sisters Elenora and Helen/, "Helen", "mary-helen-catharine-mueller"],
    [/his youngest sister, Helen/, "Helen", "mary-helen-catharine-mueller"],
    [/Helen brought Anna/, "Helen", "frances-helena-alter"],
    [/Andrew, in most American records/, "Andrew", "andreas-dietrich"],
    [/wife's sister and her husband, George Memmel/, "George Memmel", "george-memmel-sr"],
    [/a Charles Mueller, confirmed by the family as Carl/, "Charles Mueller", "charles-gottfried-mueller"],
    [/appears to say Charlie/, "Charlie", "charles-henry-mueller"],
    [/at right the daughter Helen/, "Helen", "helen-alma-dentinger"],
    // someone who is not in the tree, or nobody knows which one
    [/two-year-old (?:grandson|son), Charles/, "Charles", null],
    [/court testimony: Charles, Albertine/, "Charles", null],
    [/places a Charles in the 9th/, "Charles", null],
    [/a Charles Mueller stood as godfather|how this Charles Mueller was related/, "Charles Mueller", null],
    [/Henrietta,? 27[;,] (?:and )?Charles,? 2/, "Charles", null],
    [/and Charles in Butte/, "Charles", null],
    [/Herman R\. and Robert/, "Robert", null],
    [/Gustav, 9, and Pauline/, "Pauline", null],
    [/Bertha, 5, and Paulina/, "Paulina", null],
    [/her husband William, a cigar maker/, "William", null],
    [/two sons, Rudolph and Henry/, "Rudolph", null],
    [/(?:grandson|son) Eddie|Eddie(?::| (?:said|heard|remembered|recalled))/, "Eddie", null],
    [/The workbook says Robert/, "Robert", null],
    [/Which Bob is standing/, "Bob", null],
    [/says only “Bob Mueller|picture of Bob Mueller standing in the yard|^Bob Mueller at Pewaukee in 1939|caption: Bob Mueller, Pewaukee/i, "Bob Mueller", null],
  ];

  /* ---------- who is called what ---------- */
  var TITLES = /^(?:Uncle|Aunt|Captain|Cousin|Grandma|Grandmother|Grandfather) /;
  var SUFFIX = / (?:Sr|Jr)\.$/;
  // Capitalized words that can stand right before a first name without being part of it.
  var LEADS = {};
  ("A After All Also Although Among And As At Before Besides Both But By Cousin Daughter Did Does During Even Family For From " +
   "Granddaughter Grandson Has Her His How If In Is It Its Later Like Many Miss Mr Mrs Dr Nephew Niece Of On Once One Only Or Our " +
   "Married Watchman Boarded Labeled Buried Raised Made Like She He Since So Soon Son Sister Brother That The Their Then There They This Though Through To Too Under Until Was Were What " +
   "When Where Whether Which While Who Why With Uncle Aunt Captain Sergeant Lieutenant Private Grandma Grandmother Grandfather")
    .split(" ").forEach(function (w) { LEADS[w] = 1; });

  var dict = Object.create(null);   // phrase -> [ids]
  function put(phrase, id) {
    var list = dict[phrase] || (dict[phrase] = []);
    if (list.indexOf(id) === -1 && (NOT_CALLED[phrase] || []).indexOf(id) === -1) list.push(id);
  }
  // "Van Hecke" and "De Haas" count as one surname.
  function surnameOf(full) {
    var m = full.replace(SUFFIX, "").match(/ ((?:Van |De |de )?[^ ]+)$/);
    return m && m[1];
  }

  (function build() {
    var known = {};
    (FH.people || []).forEach(function (p) {
      [p.name].concat(others(p).map(function (o) { return o.n; })).forEach(function (n) {
        if (TITLES.test(n)) return;
        var s = surnameOf(n);
        if (s && s.length > 2 && !/["“]/.test(s)) known[s] = 1;
      });
    });
    var firsts = {};
    (FH.people || []).forEach(function (p) { firsts[p.name.split(" ")[0]] = 1; });
    // Single given names can end a listed name ("JG Carl", "Bobby Tom"); those are not surnames.
    ["Carl", "William", "Helen", "Tom", "Wilhelm"].forEach(function (w) { delete known[w]; });

    (FH.people || []).forEach(function (p) {
      var calls = {}, surnames = [];
      var bare = p.name.replace(SUFFIX, ""), suffix = (p.name.match(SUFFIX) || [""])[0];
      var words = bare.replace(/ \/ /g, " ").replace(/\b(Van|De) /g, "$1_").split(" ").map(function (w) { return w.replace("_", " "); });
      var given = [];
      words.forEach(function (w, i) { (i && known[w] && (i === words.length - 1 || !firsts[w]) ? surnames : given).push(w); });
      var plain = given.map(function (w) { return w.replace(/["“”]/g, ""); });
      calls[plain[0]] = calls[given.join(" ")] = calls[plain.join(" ")] = 1;
      given.forEach(function (w) { if (/^["“]/.test(w)) { calls[w.replace(/["“”]/g, "")] = 1; } });
      if (plain[1] && plain[1].length > 2) { calls[plain[0] + " " + plain[1]] = 1; calls[plain[0] + " " + plain[1][0] + "."] = 1; }

      others(p).forEach(function (o) {
        var n = o.n.replace(TITLES, ""), s = surnameOf(n);
        if (n.indexOf(" ") === -1) { calls[n] = 1; return; }
        if (!TITLES.test(o.n)) put(n, p.id);
        if (s && known[s]) {
          if (surnames.indexOf(s) === -1 && /married/i.test(o.k)) surnames.push(s);
          if (!/spelled/i.test(o.k)) calls[n.split(" ")[0]] = 1;
        }
      });
      if (p.nickname) calls[p.nickname] = 1;
      (ALSO[p.id] || []).forEach(function (n) { calls[n] = 1; });
      if (p.gen <= 2 && surnames.indexOf("Mueller") !== -1) surnames.push("Muller", "Müller", "Moller", "Möller");

      put(p.name, p.id);
      Object.keys(calls).forEach(function (c) {
        // An initial needs a surname after it to mean anything.
        if (!/ [A-Z]\.$/.test(c)) put(c, p.id);
        for (var i = 0; i < surnames.length; i++) {
          for (var j = i + 1; j <= surnames.length; j++) {
            var full = c + " " + surnames.slice(i, j).join(" ");
            put(full, p.id);
            if (suffix) put(full + suffix, p.id);
          }
        }
      });
    });
    Object.keys(FORCE).forEach(function (k) { if (FH.person(FORCE[k])) dict[k] = [FORCE[k]]; });
  })();

  function others(p) { return (NAMES[p.id] && NAMES[p.id].names) || []; }

  /* ---------- context ---------- */
  function flat(lists) { return [].concat.apply([], lists); }
  function ids(list) { return (list || []).map(function (p) { return p.id; }); }
  function close(id) {
    var p = FH.person(id);
    return p ? ids(FH.parents(p).concat(FH.spouses(p), FH.children(p), FH.siblings(p))) : [];
  }
  function placeIds(placeId) {
    var out = [];
    (FH.presence || []).forEach(function (r) { if (r.placeId === placeId) out = out.concat(r.personIds); });
    return out;
  }
  function storyIds(id) { var s = FH.story(id); return (s && s.peopleIds) || []; }

  /* "person:eh-mueller", "story:gar", "photo:…", "place:…" or "rec:12" becomes lists of likely
     people, nearest first. A "!" at the end keeps only the nearest: source notes are clipped
     and quote relatives who are not in the tree, so their first names prove less. */
  var tierCache = {};
  FH.nameContext = function (key) {
    if (!key) return [];
    if (tierCache[key]) return tierCache[key];
    if (/!$/.test(key)) {
      var full = FH.nameContext(key.slice(0, -1)), nearest = full.slice(0, 1);
      nearest.subject = full.subject;
      nearest.prefer = full.prefer;
      return (tierCache[key] = nearest);
    }
    var kind = key.slice(0, key.indexOf(":")), id = key.slice(kind.length + 1), tiers = [];
    if (kind === "person") {
      var near = close(id);
      tiers = [[id], near, flat(near.map(close))];
    tiers.subject = id;
    } else if (kind === "story") tiers = [storyIds(id), flat(storyIds(id).map(close))];
    else if (kind === "place") {
      tiers = [placeIds(id), flat((FH.stories || []).filter(function (s) {
        return (s.placeIds || []).indexOf(id) !== -1;
      }).map(function (s) { return s.peopleIds || []; })), flat(placeIds(id).map(close))];
    } else if (kind === "rec") {
      var r = (FH.presence || [])[+id];
      if (r) tiers = [r.personIds, placeIds(r.placeId), flat(r.personIds.map(close))];
    } else if (kind === "photo") {
      var ph = FH.photo(id);
      if (ph) tiers = [ph.peopleIds || [], flat((ph.peopleIds || []).map(close)), storyIds(ph.storyId), placeIds(ph.placeId)];
    }
    tiers.prefer = PREFER[key];
    return (tierCache[key] = tiers);
  };

  function only(candidates, list) {
    var hit = candidates.filter(function (c) { return list.indexOf(c) !== -1; });
    return hit.length ? hit : null;
  }

  /* "his brother Robert", "Dorothy's cousin Ed": the relation word narrows it down. */
  function kin(id, word) {
    var p = FH.person(id), up = FH.parents(p), down = FH.children(p);
    var uncles = flat(up.map(FH.siblings)), sibs = FH.siblings(p);
    switch (word) {
      case "father": case "mother": return ids(up);
      case "son": case "daughter": case "child": return ids(down);
      case "brother": case "sister": return ids(sibs);
      case "husband": case "wife": return ids(FH.spouses(p));
      case "grandfather": case "grandmother": return ids(flat(up.map(FH.parents)));
      case "grandson": case "granddaughter": return ids(flat(down.map(FH.children)));
      case "uncle": case "aunt": return ids(uncles.concat(flat(uncles.map(FH.spouses))));
      case "nephew": case "niece": return ids(flat(sibs.concat(flat(FH.spouses(p).map(FH.siblings))).map(FH.children)));
      case "cousin": return ids(flat(uncles.map(FH.children)));
    }
  }
  var KIN = new RegExp("(?:\\b(?:[Hh]is|[Hh]er|[Tt]heir)|['’]s) (?:(?:own|first|second|older|oldest|younger|youngest|little|half) )*" +
    "(father|mother|son|daughter|child|brother|sister|husband|wife|grandfather|grandmother|grandson|granddaughter|uncle|aunt|" +
    "nephew|niece|cousin)(?:,? |s (?:[A-Z][\\w.]*,? (?:and )?)*)$");

  /* ---------- reading a sentence ---------- */
  var WORD = /[A-Za-zÀ-ž]+/g;

  function isMonth(name, before, after) {
    if (name === "June") return !/shows $/.test(before);
    return name === "August" && (/^,? \d{4}|^ \d/.test(after) ||
      /(?:^|[^a-z])(?:in|on|that|of|by|early|mid|late|last|every|each|until|from|since|next|this) $/i.test(before));
  }

  /* Returns the names in `text`: [{ start, end, id }] with id null for one left undecided.
     `seen` carries the full mentions earlier in the same paragraph. */
  FH.findNames = function (text, tiers, seen) {
    if (!/[A-Z]/.test(text)) return [];
    tiers = tiers || [];
    seen = seen || {};
    var line = text.replace(/\s/g, " "), words = [], m, found = [], blocked = [];
    WORD.lastIndex = 0;
    while ((m = WORD.exec(line))) words.push({ s: m.index, e: m.index + m[0].length });
    NOT_PEOPLE.lastIndex = 0;
    while ((m = NOT_PEOPLE.exec(line))) blocked.push([m.index, m.index + m[0].length]);

    for (var i = 0; i < words.length; i++) {
      var s = words[i].s, hit = null;
      if (!/[A-Z]/.test(line[s])) continue;
      for (var n = Math.min(7, words.length - i); n > 0 && !hit; n--) {
        var e = words[i + n - 1].e;
        if (e - s > 60) continue;
        [line[e] === "." ? e + 1 : 0, /["”)]/.test(line[e] || "") ? e + 1 : 0, e].some(function (end) {
          var list = end && dict[line.slice(s, end)];
          if (list) hit = { start: s, end: end, name: line.slice(s, end), c: list, n: n };
          return !!list;
        });
      }
      if (!hit) continue;
      var before = line.slice(0, hit.start), after = line.slice(hit.end);
      var bad = blocked.some(function (b) { return hit.start < b[1] && hit.end > b[0]; });
      // Part of a longer name we do not know: "Robert J. Mueller", "Anna Otzelberger".
      if (!bad && /^ (?!Remembers|Before)[A-ZÀ-Ž]/.test(after) && !/\.$/.test(hit.name)) bad = true;
      var prev = before.match(/([A-Za-zÀ-ž]+)(\.?)["“]? $/);
      if (!bad && prev && /^[A-ZÀ-Ž]/.test(prev[1]) && !LEADS[prev[1]] && !(prev[2] && prev[1].length > 1)) bad = true;
      if (!bad && isMonth(hit.name, before, after)) bad = true;
      if (bad) {
        // Skip the whole thing for names we refuse, so "Mueller" inside is not looked at again.
        while (i + 1 < words.length && words[i + 1].s < hit.end) i++;
        continue;
      }
      var title = before.match(/(?:Uncle|Aunt) $/);
      if (title) hit.start -= title[0].length;
      found.push(hit);
      while (i + 1 < words.length && words[i + 1].s < hit.end) i++;
    }

    // Overrides, then names only one person has.
    OVERRIDES.forEach(function (o) {
      for (var at, re = new RegExp(o[0].source, o[0].flags + "g"); (at = re.exec(line));) {
        found.forEach(function (f) {
          if (f.name === o[1] && f.start >= at.index && f.end <= at.index + at[0].length) { f.id = o[2]; f.how = "override"; }
        });
      }
    });
    found.forEach(function (f) {
      if (f.how) return;
      if (f.c.length === 1 && (f.name.indexOf(" ") !== -1 || FORCE[f.name])) { f.id = f.c[0]; f.how = "full"; }
    });
    // "Ed and Helen": the one pair that was married.
    for (var k = 0; k + 1 < found.length; k++) {
      var a = found[k], b = found[k + 1];
      if (!/^(?: \([^)]*\))? (?:and|&) $|^,? and (?:his wife|her husband),? $/.test(line.slice(a.end, b.start))) continue;
      if (a.how === "override" || b.how === "override" || (a.id && b.id)) continue;
      var pairs = [];
      (a.id ? [a.id] : a.c).forEach(function (x) {
        (b.id ? [b.id] : b.c).forEach(function (y) {
          if ((FH.person(x).spouseIds || []).indexOf(y) !== -1) pairs.push([x, y]);
        });
      });
      if (pairs.length === 1) { a.id = pairs[0][0]; b.id = pairs[0][1]; a.how = a.how || "couple"; b.how = b.how || "couple"; }
    }
    found.forEach(function (f, i) {
      var hit;
      if (!f.how) {
        var before = line.slice(0, f.start), rel = before.match(KIN);
        if (tiers.prefer && tiers.prefer[f.name]) { f.id = tiers.prefer[f.name]; f.how = "prefer"; }
        else if (rel) {
          var owner = tiers.subject;
          if (/^['’]/.test(rel[0])) {
            owner = null;
            for (var j = 0; j < i; j++) if (found[j].end === rel.index) owner = found[j].id;
          }
          if (owner) {
            hit = only(f.c, kin(owner, rel[1]));
            f.id = hit && hit.length === 1 ? hit[0] : null;
            f.how = f.id ? "kin" : "kin-none";
          }
        }
      }
      if (!f.how) {
        hit = only(f.c, Object.keys(seen));
        if (hit && hit.length === 1) { f.id = hit[0]; f.how = "earlier"; }
        for (var t = 0; !f.how && t < tiers.length; t++) {
          hit = only(f.c, tiers[t]);
          if (!hit) continue;
          f.id = hit.length === 1 ? hit[0] : null;
          f.how = hit.length === 1 ? "context" + t : "ambiguous";
        }
        if (!f.how) { f.id = null; f.how = "unknown"; }
      }
      if (f.id && (f.how === "full" || f.how === "couple")) seen[f.id] = 1;
    });
    return found;
  };

  if (typeof document === "undefined") return;

  /* ---------- wrapping names on the page ---------- */
  var SKIP = "script,style,noscript,textarea,input,select,option,button,code,svg,.site-header,.site-footer," +
    ".pcard,.pn,.leaflet-tooltip,.leaflet-control-container,[data-no-names]";
  var BLOCK = "p,li,td,th,h1,h2,h3,h4,h5,figcaption,label,dd,dt,div,main,section";
  var HERE = /person\.html$/.test(location.pathname) ? FH.param("id") : null;

  function idFromHref(a) {
    var m = (a.getAttribute("href") || "").match(/^person\.html\?id=([^&#]+)/);
    var id = m && decodeURIComponent(m[1]);
    return id && FH.person(id) ? id : null;
  }

  var pageKey = (function () {
    var m = location.pathname.match(/(person|story|place)\.html$/), id = FH.param("id");
    return m && id ? m[1] + ":" + id : "";
  })();

  /* The nearest thing that says whose story this text belongs to. */
  function keyFor(el) {
    for (var from = el; el && el !== document.body; el = el.parentElement) {
      if (el.dataset.ctx) return el.dataset.ctx;
      if (el._ctxFrom) return keyFor(el._ctxFrom) + (from.closest("ul") ? "!" : "");
      if (el.matches("li,.card,.question")) {
        var a = el.querySelector('a[href^="person.html?id="]:not(.pn),a[href^="story.html?id="],a[href^="place.html?id="]');
        if (a) {
          var m = a.getAttribute("href").match(/^(\w+)\.html\?id=([^&#]+)/);
          return m[1] + ":" + decodeURIComponent(m[2]);
        }
      }
    }
    return pageKey;
  }

  function wrapNode(node, seen) {
    var parent = node.parentElement, text = node.nodeValue;
    var found = FH.findNames(text, FH.nameContext(keyFor(parent)), seen);
    if (!found.length) return;
    var link = parent.closest("a[href]"), linked = link && idFromHref(link);
    var inHead = parent.closest("h1,h2,h3,h4,h5,label");
    var out = document.createDocumentFragment(), at = 0;
    found.forEach(function (f) {
      if (!f.id || f.id === linked) return;
      var el;
      if (link || f.id === HERE || inHead) {
        el = document.createElement("span");
        // A name in a heading has no link of its own, so it opens its card like a button.
        if (!link && f.id !== HERE) { el.tabIndex = 0; el.setAttribute("role", "button"); }
      } else {
        el = document.createElement("a");
        el.href = FH.personHref(f.id);
      }
      el.className = "pn";
      el.dataset.pid = f.id;
      el.textContent = text.slice(f.start, f.end);
      out.appendChild(document.createTextNode(text.slice(at, f.start)));
      out.appendChild(el);
      at = f.end;
    });
    if (!at) return;
    out.appendChild(document.createTextNode(text.slice(at)));
    parent.replaceChild(out, node);
  }

  function scan(root) {
    if (root.nodeType === 3) {
      if (root.parentElement && !root.parentElement.closest(SKIP)) wrapNode(root, {});
      return;
    }
    if (root.nodeType !== 1 || root.closest(SKIP)) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        if (n.nodeType === 1) return n.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
        return /[A-Z]/.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      },
    });
    var nodes = [], n, block = null, seen = {};
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (t) {
      var b = t.parentElement.closest(BLOCK);
      if (b !== block) { block = b; seen = {}; }
      wrapNode(t, seen);
    });
  }

  /* ---------- the card ---------- */
  var card, trigger = null, openTimer, closeTimer, lastPointer = "mouse";

  function build() {
    card = document.createElement("div");
    card.className = "pcard";
    card.hidden = true;
    document.body.appendChild(card);
    card.addEventListener("pointerenter", function () { clearTimeout(closeTimer); });
    card.addEventListener("pointerleave", function (e) { if (e.pointerType !== "touch") hideSoon(); });
    card.addEventListener("focusout", function (e) { if (!card.contains(e.relatedTarget)) hide(); });
  }

  /* The element a card belongs to, and the person on it. */
  function triggerFor(el) {
    if (!el || !el.closest || el.closest(".pcard")) return null;
    return el.closest('[data-pid],a[href^="person.html?id="]');
  }
  function personOf(t) { return FH.person(t.dataset.pid || idFromHref(t)); }
  /* Keyboard focus lands on the link or checkbox around a name, not on the name. */
  function focusTrigger(el) {
    return triggerFor(el) || (el.matches("a") ? el.querySelector("[data-pid]")
      : el.matches("label input") ? el.closest("label").querySelector("[data-pid]") : null);
  }

  function fill(p) {
    var years = FH.yearSpan(p), pref = FH.preferredName(p), bio = (NAMES[p.id] || {}).short;
    var photo = FH.portrait(p);
    card.innerHTML =
      (photo ? '<img src="' + FH.esc(photo.src) + '" alt="">' : "") +
      '<div class="pcard-body"><div role="tooltip" id="pcard-text"><b class="pcard-name">' + FH.esc(p.name) + "</b>" +
      (pref ? '<span class="pcard-pref">Went by ' + FH.esc(pref) + "</span>" : "") +
      (years ? '<span class="pcard-years">' + FH.esc(years.replace(/–$/, "").replace(/^(\d+)$/, p.deathYear ? "$1" : "b. $1")) + "</span>" : "") +
      (bio ? '<span class="pcard-bio">' + FH.esc(bio) + "</span>" : "") + "</div>" +
      (p.id === HERE ? "" : '<a href="' + FH.personHref(p.id) + '">Open page</a>') + "</div>";
  }

  function place() {
    if (!trigger) return;
    var r = trigger.getClientRects()[0];
    var vw = document.documentElement.clientWidth, vh = window.innerHeight;
    if (!r || r.bottom < 0 || r.top > vh) return hide();
    var w = card.offsetWidth, h = card.offsetHeight;
    var top = r.bottom + 6;
    if (top + h > vh - 8 && r.top - h - 6 >= 8) top = r.top - h - 6;
    card.style.left = Math.max(8, Math.min(r.left - 12, vw - w - 8)) + "px";
    card.style.top = Math.max(8, Math.min(top, vh - h - 8)) + "px";
  }

  function show(t) {
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
    var p = personOf(t);
    if (!p || !t.isConnected) return;
    if (trigger === t && !card.hidden) return;
    release();
    trigger = t;
    fill(p);
    card.hidden = false;
    describedEl().setAttribute("aria-describedby", "pcard-text");
    place();
  }
  /* What a screen reader is on: the focused control when there is one, else the name itself. */
  function describedEl() {
    var a = document.activeElement;
    return (trigger._described = a && a !== document.body && focusTrigger(a) === trigger ? a : trigger);
  }
  function release() {
    if (trigger && trigger._described) trigger._described.removeAttribute("aria-describedby");
    trigger = null;
  }
  function hide() {
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
    release();
    if (card) card.hidden = true;
  }
  function hideSoon() {
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
    closeTimer = setTimeout(function () { if (!card.contains(document.activeElement)) hide(); }, 220);
  }

  function listen() {
    document.addEventListener("pointerdown", function (e) {
      lastPointer = e.pointerType || "mouse";
      if (trigger && !card.contains(e.target) && triggerFor(e.target) !== trigger) hide();
      else if (lastPointer === "mouse") clearTimeout(openTimer);
    }, true);
    document.addEventListener("pointerover", function (e) {
      if (e.pointerType === "touch") return;
      var t = triggerFor(e.target);
      if (!t) return;
      clearTimeout(openTimer);
      if (t === trigger) return clearTimeout(closeTimer);
      openTimer = setTimeout(function () { show(t); }, trigger ? 160 : 280);
    });
    document.addEventListener("pointerout", function (e) {
      if (e.pointerType === "touch") return;
      var t = triggerFor(e.target);
      if (t && !t.contains(e.relatedTarget) && triggerFor(e.relatedTarget) !== t) hideSoon();
    });
    document.addEventListener("focusin", function (e) {
      if (card.contains(e.target)) return;
      var t = e.target.matches(":focus-visible") && focusTrigger(e.target);
      if (t) { clearTimeout(openTimer); openTimer = setTimeout(function () { show(t); }, 150); }
      else if (trigger && triggerFor(e.target) !== trigger) hideSoon();
    });
    document.addEventListener("focusout", function (e) {
      if (!card.contains(e.target) && !card.contains(e.relatedTarget)) hideSoon();
    });
    document.addEventListener("click", function (e) {
      var t = e.target.closest && e.target.closest(".pn");
      if (!t || (t.tagName === "SPAN" && t.closest("a[href]"))) return;
      if (t.tagName === "SPAN") { e.preventDefault(); return show(t); }
      // First tap on a name in a sentence shows the card; the card, or a second tap, opens the page.
      if (lastPointer === "touch" && e.detail && trigger !== t) { e.preventDefault(); show(t); }
    }, true);
    document.addEventListener("keydown", function (e) {
      lastPointer = "key";
      if (e.key === "Escape" && (trigger || openTimer)) {
        var open = !card.hidden, back = card.contains(document.activeElement) && trigger;
        if (back && back.focus) back.focus();
        hide();
        if (open) { e.stopPropagation(); e.preventDefault(); }
      }
      if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("span.pn[role=button]")) {
        e.preventDefault();
        e.stopPropagation();
        show(e.target);
        var a = card.querySelector("a");
        if (a) a.focus();
      }
    }, true);
    var waiting = false;
    window.addEventListener("scroll", function (e) {
      if (!trigger || waiting) return;
      waiting = true;
      requestAnimationFrame(function () { waiting = false; place(); });
    }, true);
    window.addEventListener("resize", place);
  }

  document.addEventListener("DOMContentLoaded", function () {
    build();
    listen();
    scan(document.body);
    var watch = new MutationObserver(function (records) {
      records.forEach(function (r) {
        for (var i = 0; i < r.addedNodes.length; i++) {
          var n = r.addedNodes[i];
          if (n.isConnected && !(n.nodeType === 1 && n.matches("img,.pcard,.pcard *"))) scan(n);
        }
      });
      // The name a card belongs to can vanish, as the map's list does each year.
      if (trigger && (!trigger.isConnected || !trigger.getClientRects().length) && !card.matches(":hover")) hide();
      watch.takeRecords(); // our own edits, nothing to look at twice
    });
    watch.observe(document.body, { childList: true, subtree: true });
  });
})();
