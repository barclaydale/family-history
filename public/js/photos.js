/* "Add context": one archive file at a time, large, with a form below it for whatever is missing. The form depends on the type
   of file (TYPES). Rows marked `fresh` are not in the archive catalog yet; their numbers are set aside for them.
   Reads data/photo-list.js. Answers are kept in the family database (js/store.js) until the list itself
   has them; applying them (see README.md) is what changes the real files and the site.
   Parts, in order: small helpers, names, what is stored, the pickers, the page, export. */
(function () {
  var FH = window.FH, STORE = FH.store, ROWS = FH.photoList || [];
  var MAX_NAME = 120, MAX_PATH = 200; /* folder + name; leaves room for the drive and parent folders in Windows' 260 */
  var NOBODY = "no-people", UNKNOWN = "Someone in this photo is not named yet.";
  var FIELDS = ["people", "places", "date", "desc", "tags", "check"];

  /* ---------- small helpers ---------- */
  function $(id) { return document.getElementById("ph-" + id); }
  function uniq(list) { return Array.from(new Set(list)); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function extOf(name) { var m = /\.[A-Za-z0-9]{1,5}$/.exec(name); return m ? m[0] : ""; }
  function tidy(s) { return String(s).replace(/[\x00-\x1f\s]+/g, " ").trim(); }
  function count(n, one, many) { return n + " " + (n === 1 ? one : many); }
  /* People are kept left to right, so their order matters; for places and tags it does not. */
  function same(key, a, b) {
    if (!Array.isArray(a)) return a === b;
    return key === "people" ? a.join(";") === b.join(";") : a.slice().sort().join(";") === b.slice().sort().join(";");
  }

  /* ---------- a form for each type of file ----------
     need: what counts as missing. extra: the added questions, kept in `ex`. */
  var TYPES = {
    photo: { name: "Photo", many: "Photos", people: "Who is in this photo?", places: "Where was it taken?", date: "When was it taken?", desc: "What it shows", eg: "Boy with a sled in the snow",
      unknown: "Someone here is still unknown", nobody: "No one is in this photo", hint: "In a group, add names from left to right.", extra: ["back"], need: ["people", "places", "date", "desc", "tags"] },
    ai: { name: "AI-made picture", many: "AI-made pictures", people: "Who is it meant to show?", places: "Where was the real photo taken?", date: "When was the real photo taken?", desc: "What it shows", eg: "Boy with a sled in the snow",
      unknown: "Someone here is still unknown", nobody: "No one is in this picture", hint: "In a group, add names from left to right.", extra: ["from", "changed"], need: ["from", "changed", "people", "places", "date", "desc"] },
    record: { name: "Record or letter", many: "Records and letters", people: "Who is named in it?", places: "What place is it about?", date: "What date is on it?", desc: "What it is, in a few words", eg: "Deed for land in Milwaukee",
      unknown: "Some of the names are hard to read", nobody: "No one is named", hint: "Add the names that matter to the family.", extra: ["kind", "reads", "link", "source"], need: ["kind", "people", "places", "date", "desc", "link", "source"] },
    news: { name: "Newspaper clipping", many: "Newspaper clippings", people: "Who is named in it?", places: "What place is it about?", date: "What day was it printed?", desc: "The headline, or what it is about", eg: "Obituary for a neighbor",
      unknown: "Some of the names are hard to read", nobody: "No one is named", hint: "Add the names that matter to the family.", extra: ["paper", "reads", "link", "source"], need: ["paper", "people", "date", "desc", "link"] },
    map: { name: "Map", many: "Maps", people: "Whose land or home does it show?", places: "What area does it show?", date: "What year is the map?", desc: "What it is, in a few words", eg: "Plat map of Beaver Lake",
      unknown: "Some of the names are hard to read", nobody: "No family names on it", hint: "Add only names that matter to the family.", extra: ["maker", "spot", "link", "source"], need: ["maker", "places", "date", "desc", "link"] },
    book: { name: "Book or booklet page", many: "Books and booklets", people: "Who is named in it?", places: "What place is it about?", date: "What year was it printed?", desc: "The title, or what it is about", eg: "Yacht club yearbook",
      unknown: "Some of the names are hard to read", nobody: "No one is named", hint: "Add the names that matter to the family.", extra: ["maker", "page", "reads", "link", "source"], need: ["maker", "date", "desc", "page", "link"] },
  };
  var EXTRA = {
    back: { label: "Is anything written on it or on the back?", eg: "Grandma and Bobby, 1931" },
    from: { label: "Which real photo was it made from?", eg: "The file number or name, if you know it", word: "the real photo" },
    changed: { label: "What did AI change?", eg: "Added color, removed scratches", word: "what AI changed" },
    kind: { label: "What kind of record is it?", eg: "Deed, letter, certificate, census page", word: "kind of record", list: ["Census page", "Certificate", "Deed", "Death register", "Immigration card", "Index page", "Letter", "Marriage record", "Military record", "Obituary", "Will"] },
    paper: { label: "Which newspaper, and what page?", eg: "Milwaukee Sentinel, page 7", word: "newspaper" },
    maker: { label: "Who made or wrote it?", eg: "Mapmaker, author or publisher", word: "who made it" },
    page: { label: "Which pages matter?", eg: "Page 48, second column", word: "which pages" },
    spot: { label: "Where on the map should we look?", eg: "North shore, lot 12" },
    reads: { label: "What does it say?", big: true, hint: "Type the important words, or say it in your own words. If it is in German, a rough meaning is fine." },
    link: { label: "How is it connected to the family?", big: true, word: "family connection" },
    source: { label: "Where did it come from?", eg: "Archive, website, book, or who gave it to you", word: "source" },
  };
  function esc(s) { return FH.esc(s); }
  function typeOf(r) { var d = r && S.store.photos[r.n]; return TYPES[d && d.type] ? d.type : TYPES[r.type] ? r.type : "photo"; }
  function makeExtras() {
    $("extra").innerHTML = Object.keys(EXTRA).map(function (k) {
      var e = EXTRA[k], id = "ph-x-" + k, hint = e.hint ? ' aria-describedby="' + id + '-hint"' : "";
      return '<div class="ph-field" id="ph-f-' + k + '"><label for="' + id + '">' + e.label + "</label>" +
        (e.big ? '<textarea id="' + id + '" data-x="' + k + '" rows="3"' + hint + "></textarea>" : '<input type="text" id="' + id + '" data-x="' + k + '" placeholder="' + esc(e.eg) + '"' + (e.list ? ' list="' + id + '-list"' : "") + ">") +
        (e.list ? '<datalist id="' + id + '-list">' + e.list.map(function (v) { return '<option value="' + v + '">'; }).join("") + "</datalist>" : "") +
        (e.hint ? '<p class="ph-hint" id="' + id + '-hint">' + e.hint + "</p>" : "") + "</div>";
    }).join("");
    $("type").innerHTML = Object.keys(TYPES).map(function (t) { return '<option value="' + t + '">' + TYPES[t].name + "</option>"; }).join("");
    $("kind").innerHTML = '<option value="">All types</option>' + Object.keys(TYPES).map(function (t) { return '<option value="' + t + '"></option>'; }).join("");
  }
  /* Puts the questions for this type on the page. */
  function layOut(t) {
    var T = TYPES[t];
    ["people", "places"].forEach(function (k) { say(document.querySelector('label[for="ph-' + k + '"]'), T[k]); });
    say($("people-hint"), T.hint); say($("date-label"), T.date); say($("desc-label"), T.desc); $("desc").placeholder = T.eg;
    say($("unknown"), T.unknown); say($("nobody"), T.nobody);
    Object.keys(EXTRA).forEach(function (k) { $("f-" + k).hidden = T.extra.indexOf(k) < 0; });
  }

  /* ---------- names ---------- */
  var DATE = /^(\d{4}(-\d\d){0,2}|\d{4}[cs]|\d{4}(to|or)\d{4}|undated)$/;
  var MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

  /* "Aug 2, 1939", "about 1939", "1930's" -> the archive's form; "" for undated; null if we cannot tell. */
  function readDate(text) {
    var s = text.trim().toLowerCase().replace(/\s+/g, " "), m, iso;
    if (!s || /^(undated|unknown|not known|no date)$/.test(s)) return "";
    iso = function (y, mo, d) {
      var t = new Date(Date.UTC(y, mo - 1, d || 1));
      return t.getUTCMonth() === mo - 1 && +mo ? y + "-" + pad(+mo) + (d ? "-" + pad(+d) : "") : null;
    };
    if (/^\d{4}$/.test(s)) return s;
    if ((m = /^(?:about|around|abt\.?|ca\.?|circa|c\.?) ?(\d{4})$/.exec(s)) || (m = /^(\d{4}) ?(?:c\.?|\?)$/.exec(s))) return m[1] + "c";
    if ((m = /^(?:the )?(\d{3})0 ?['’]?s$/.exec(s))) return m[1] + "0s";
    if ((m = /^(\d{4}) ?(to|or|-|–) ?(\d{4})$/.exec(s))) return +m[3] > +m[1] ? m[1] + (m[2] === "or" ? "or" : "to") + m[3] : null;
    if ((m = /^(\d{4})-(\d\d?)(?:-(\d\d?))?$/.exec(s))) return iso(m[1], m[2], m[3]);
    if ((m = /^(\d\d?)\/(\d\d?)\/(\d{4})$/.exec(s))) return iso(m[3], m[1], m[2]);
    var mon = function (w) { return MONTHS.indexOf(w.slice(0, 3)) + 1; };
    if ((m = /^([a-z]{3,9})\.? (?:(\d\d?)(?:st|nd|rd|th)?,? )?(\d{4})$/.exec(s)) && mon(m[1])) return iso(m[3], mon(m[1]), m[2]);
    if ((m = /^(\d\d?)(?:st|nd|rd|th)? ([a-z]{3,9})\.?,? (\d{4})$/.exec(s)) && mon(m[2])) return iso(m[3], mon(m[2]), m[1]);
    return null;
  }
  function sayDate(d) {
    var m = /^(\d{4})(?:-(\d\d))?(?:-(\d\d))?$/.exec(d), L = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    if (!d) return "no date";
    if (m) return m[2] ? L[m[2] - 1] + " " + (m[3] ? +m[3] + ", " : "") + m[1] : "the year " + d;
    if (/c$/.test(d)) return "about " + d.slice(0, 4);
    if (/s$/.test(d)) return "the " + d;
    return d.replace(/(to|or)/, " $1 ");
  }

  function ascii(s) {
    return s.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue").replace(/ß/g, "ss")
      .replace(/[øØ]/g, "o").replace(/[łŁ]/g, "l").replace(/[æÆ]/g, "ae").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }
  function slug(s) { return ascii(s).toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); }
  /* A name typed by hand, made safe for Windows and Mac. */
  function safeBase(s) {
    return ascii(s).replace(/['’"“”]/g, "").replace(/&/g, "-and-").replace(/[^A-Za-z0-9_.-]+/g, "-")
      .replace(/-*_-*/g, "_").replace(/-{2,}/g, "-").replace(/_{2,}/g, "_").replace(/\.{2,}/g, ".").replace(/^[-_.]+|[-_.]+$/g, "");
  }
  function nameProblem(base, ext, folder) {
    if (!base) return "Please type a name.";
    if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base.split(".")[0])) return "Windows does not allow that name. Please add a word to it.";
    if ((base + ext).length > MAX_NAME) return "That name is too long. Please make it shorter, by about " + ((base + ext).length - MAX_NAME) + " letters.";
    if ((folder + "/" + base + ext).length > MAX_PATH) return "That name is too long for this folder. Please make it shorter.";
    return "";
  }

  function bornIn(tag) { var m = /\((?:born |b\. ?)?(\d{4})/.exec(tag); return m ? m[1] : ""; }
  /* The archive writes people in file names as FirstLastYear. Learn each person's from the names already there. */
  function learnLabels(rows) {
    var seen = {}, best = {}, folders = [], lasts = {}, common = "";
    rows.forEach(function (o) {
      var words = o.name.match(/[A-Z][a-z]+[A-Z][A-Za-z]*?\d{4}/g) || [];
      o.people.forEach(function (p) {
        var y = bornIn(p);
        if (y) words.forEach(function (w) { if (w.slice(-4) === y && p.indexOf(/^[A-Z][a-z]+/.exec(w)[0]) >= 0) { var s = (seen[p] = seen[p] || {}); s[w] = (s[w] || 0) + 1; } });
      });
      var m = /^02_People > ([A-Za-z]+)_([A-Za-z]+)(?:-([A-Za-z-]+))?_(\d{4})(?: >|$)/.exec(o.folder);
      if (m && !lasts[m[0]]) { lasts[m[0]] = 1; folders.push(m); }
    });
    Object.keys(seen).forEach(function (p) { best[p] = Object.keys(seen[p]).sort(function (a, b) { return seen[p][b] - seen[p][a]; })[0]; });
    var tally = {};
    folders.forEach(function (m) { tally[m[1]] = (tally[m[1]] || 0) + 1; if (!common || tally[m[1]] > tally[common]) common = m[1]; });
    return { known: best, folders: folders, common: common };
  }
  function labelFor(tag, L) {
    if (L.known[tag]) return L.known[tag];
    var y = bornIn(tag), f = y && L.folders.filter(function (m) { return m[4] === y && tag.indexOf(m[2]) >= 0 && tag.indexOf(m[1]) >= 0; })[0];
    if (f) return f[2] + ((f[3] || "").split("-").indexOf(L.common) >= 0 ? L.common : f[1]) + y;
    var s = tag.replace(/\([^)]*\)/g, " ").replace(/["“][^"“”]*["”]/g, " "), suf = /\b(Sr|Jr|II|III)\b/.exec(s);
    s = ascii(s.replace(/\b(Sr|Jr|II|III)\b\.?/, " ").replace(/,.*$/, " ").replace(/^\s*(Dr|Mr|Mrs|Miss|Ms|Capt|Captain|Rev|Fr|Prof)\b\.?\s+/i, ""));
    var w = s.split(/\s+/).map(function (x) { return x.replace(/[^A-Za-z]/g, ""); }).filter(Boolean), full = w.filter(function (x) { return x.length > 1; });
    if (full.length) w = full;
    if (w.length > 2) w = [w[0]].concat(w.slice(1, -1).filter(function (x) { return /^(van|von|der|den|de|la|le|di|st)$/i.test(x); }), w[w.length - 1]);
    return w.map(function (x) { return x[0].toUpperCase() + x.slice(1); }).join("") + (suf ? suf[1] : "") + y;
  }

  function parseName(name, labels) {
    var base = name.slice(0, name.length - extOf(name).length), parts = base.split("_"), o = { album: "", date: "", ai: [], people: [], mixed: false, other: [], code: [] }, i = 0;
    if (/^[A-Za-z]+Album-\d+[a-z]?$/.test(parts[0])) o.album = parts[i++];
    if (parts[i] && DATE.test(parts[i])) o.date = parts[i++];
    for (; i < parts.length; i++) {
      var p = parts[i], hit = labels.some(function (l) { return l && p.indexOf(l) >= 0; });
      if (/^AI-(bw|color)\d*$/.test(p)) o.ai.push(p);
      else if (/^(IMG|DSC|DSCN|DSCF|MVC|PXL|VID)$/i.test(p) && /^\d/.test(parts[i + 1] || "")) o.code.push(p + "_" + parts[++i]);
      else if (hit) {
        var rest = p;
        labels.forEach(function (l) { if (l) rest = rest.split(l).join(""); });
        if (!/^(-|and\b|\d{1,2}\b|[A-Z][a-z]+\b)*$/.test(rest)) o.mixed = true;
        o.people.push(p);
      } else if (/^(P[A-Z]?\d{5,}|[A-Za-z]{2,5}\d{3,}[A-Za-z]?|\d+[A-Za-z]?)$/.test(p)) o.code.push(p);
      else o.other.push(p);
    }
    return o;
  }
  /* form: { date, people, desc } in archive form. Changes only the parts of the name whose details changed. */
  function suggestBase(row, form, L) {
    var ext = extOf(row.name), base = row.name.slice(0, row.name.length - ext.length);
    var labels = uniq(Object.keys(L.known).map(function (k) { return L.known[k]; }).concat(row.people.map(function (p) { return labelFor(p, L); })));
    labels.sort(function (a, b) { return b.length - a.length; });
    var p = parseName(row.name, labels);
    var dDate = form.date !== row.date || !!(form.date && p.date && !p.album && form.date !== p.date), dPeople = form.people.join(";") !== row.people.join(";"), dDesc = form.desc !== row.desc, date = form.date || "undated";
    if (!dDate && !dPeople && !dDesc && (p.date || p.album)) return base;
    if (dDate && !dPeople && !dDesc && !p.album && p.date) return date + base.slice(p.date.length);
    var who = p.people;
    if (dPeople) {
      who = uniq(form.people.map(function (x) { return labelFor(x, L); }).filter(Boolean));
      var said = form.people.join(" ").split(/[^A-Za-z]+/); /* a part that is only these people's names would say it twice */
      p.other = p.other.filter(function (x) { return !(who.length > 3 ? [x] : x.split("-")).every(function (w) { return said.indexOf(w) >= 0; }); });
      who = who.length ? [who.slice(0, 3).join("-") + (who.length > 3 ? "-and-others" : "")] : [];
    }
    var what = dDesc || !p.other.length ? (p.mixed && !dPeople && !dDesc ? "" : slug(form.desc)) : p.other.join("_");
    var head = p.album ? [p.album].concat(p.date ? [dDate ? date : p.date] : []) : [dDate || !p.date ? date : p.date];
    var room = MAX_NAME - 20 - ext.length - head.concat(p.ai, who, p.code).join("_").length;
    while (what.length > room && /[-_]/.test(what)) what = what.replace(/[-_][^-_]*$/, "");
    what = what.replace(/-(a|an|and|at|by|in|of|on|the|to|with)$/, "");
    if (!what && !who.length && !p.code.length) what = "photo";
    return safeBase(head.concat(p.ai, who, what || [], p.code).join("_"));
  }
  /* A file that is not in the catalog yet has no standard name to keep, so its whole name is made from the details. */
  function freshBase(row, form, L) {
    var who = uniq(form.people.map(function (x) { return labelFor(x, L); }).filter(Boolean)), ext = extOf(row.name);
    who = who.length ? who.slice(0, 3).join("-") + (who.length > 3 ? "-and-others" : "") : "";
    var head = [form.date || "undated"].concat(row.ai || [], who || []), room = MAX_NAME - 20 - ext.length - head.concat(row.code || []).join("_").length;
    var what = slug(form.desc) || (row.code ? "" : slug(row.name.slice(0, row.name.length - ext.length)));
    while (what.length > room && /-/.test(what)) what = what.replace(/-[^-]*$/, "");
    return safeBase(head.concat(what || [], row.code || []).join("_"));
  }
  /* taken: Set of lower-case names in the folder, without this photo's own name */
  function freeName(base, ext, taken) {
    var name = base + ext, i = 2;
    while (taken.has(name.toLowerCase())) name = base + "_" + pad(i++) + ext;
    return name;
  }

  /* ---------- what is stored ----------
     { photos: { n: { people, places, date, desc, tags, check, dateText, unknown, note, own, newName, when, rec, type, ex, skip } }, last }
     `ex` holds the added questions for the type of file, and `skip` means it has nothing to do with the family.
     Only the fields that differ from the list are there. `rec` keeps the file's name, folders and old values, so
     an answer can still be exported if a newer list no longer has that photo. */
  var S = { list: [], at: 0, row: null, nobody: false, unknown: false, own: null }, byN = {}, pickers = {}, choices = {}, labels;
  ROWS.forEach(function (r) { byN[r.n] = r; });
  /* Doubts that are asked on the Contradictions page instead: file number to question. */
  var ASKED = {};
  (FH.checks || []).forEach(function (q) { if (q.con) q.files.forEach(function (f) { if (f.check) ASKED[f.n] = q.id; }); });
  function doubt(r) { return !ASKED[r.n] && !!now(r).check; }

  function readStore() {
    var s = { photos: STORE.all("photo"), last: S.store && S.store.last };
    dropLanded(s);
    return s;
  }
  /* Runs fn on the newest copy (another device may have saved since) and keeps the result. */
  function store(fn) {
    S.store = readStore();
    var was = JSON.parse(JSON.stringify(S.store.photos));
    fn(S.store);
    return STORE.sync("photo", S.store.photos, was);
  }
  /* Leave out answers the list has caught up with. They stay in the database. */
  function dropLanded(s) {
      Object.keys(s.photos).forEach(function (n) {
        var d = s.photos[n], r = byN[n], landed = 0;
        if (!r) { delete s.photos[n]; return; }
        if (r.upd && d.when <= r.upd) { delete s.photos[n]; return; }   // already applied to the archive
        FIELDS.forEach(function (k) { if (k in d && same(k, d[k], r[k])) { delete d[k]; landed++; } });
        if (d.own != null && d.newName === r.name) { delete d.own; landed++; }
        if (d.unknown && r.check.indexOf(UNKNOWN) >= 0) { delete d.unknown; landed++; }
        var left = d.type || d.ex || d.skip || FIELDS.some(function (k) { return k in d; });
        if (!left && landed && !d.note || !left && !d.note && !d.dateText && !d.unknown && d.own == null) delete s.photos[n];
      });
  }

  function draft(r) { return S.store.photos[r.n] || null; }
  /* The photo as it stands with the answers filled in. */
  function now(r) {
    var d = draft(r) || {}, o = {};
    FIELDS.forEach(function (k) { o[k] = k in d ? d[k] : r[k]; });
    o.unknown = !!d.unknown || o.check.indexOf(UNKNOWN) >= 0;
    o.type = typeOf(r); o.ex = Object.assign({}, r.ex, d.ex); o.skip = !!d.skip;
    return o;
  }
  function gaps(r) {
    var o = now(r), g = [], need = TYPES[o.type].need;
    if (o.skip) return g;
    if (o.unknown) g.push("unknown"); else if (need.indexOf("people") >= 0 && !o.people.length && o.tags.indexOf(NOBODY) < 0) g.push("people");
    need.forEach(function (k) { if (k !== "people" && !(FIELDS.indexOf(k) >= 0 ? o[k] : o.ex[k] || "").length) g.push(k); });
    return g;
  }
  var SHOW = [
    ["new", "New files to look at", function (r) { var o = now(r); return !!r.fresh && !o.skip && (!draft(r) || !!gaps(r).length || doubt(r)); }],
    ["people", "Missing people", function (r) { var g = gaps(r); return g.indexOf("people") >= 0 || g.indexOf("unknown") >= 0; }],
    ["places", "Missing a place", function (r) { return gaps(r).indexOf("places") >= 0; }],
    ["date", "Missing a date", function (r) { return gaps(r).indexOf("date") >= 0; }],
    ["check", "Has an open question", doubt],
    ["all", "Everything on the list", function () { return true; }],
    ["mine", "Ones I have filled in", function (r) { return !!draft(r); }],
  ];

  /* The name the file will get. d is the draft; other photos' names and planned names count as taken. */
  function nameFor(r, d) {
    var ext = extOf(r.name), taken = new Set(), out = { name: r.name, problem: "", clash: false }, base, v;
    ROWS.forEach(function (o) { if (o.n !== r.n && o.folder === r.folder) taken.add(o.name.toLowerCase()); });
    Object.keys(S.store.photos).forEach(function (n) {
      var x = S.store.photos[n];
      if (+n !== r.n && x.newName && x.rec.folder === r.folder) taken.add(x.newName.toLowerCase());
    });
    var pick = function (k) { return k in d ? d[k] : r[k]; };
    out.suggested = r.fresh ? freshBase(r, { date: pick("date"), people: pick("people"), desc: pick("desc") }, labels) : "date" in d || "people" in d || "desc" in d ? suggestBase(r, { date: pick("date"), people: pick("people"), desc: pick("desc") }, labels) : r.name.slice(0, r.name.length - ext.length);
    base = out.suggested;
    if (d.own != null) {
      v = d.own.trim();
      if (ext && v.toLowerCase().slice(-ext.length) === ext.toLowerCase()) v = v.slice(0, -ext.length);
      v = v + ext === r.name ? v : safeBase(v.replace(/^(\d{4}(?:-\d\d){0,2}[cs]?|undated)[\s-]+(?=\D)/i, "$1_")); /* "1950 Lake" -> 1950_Lake */
      out.problem = v + ext === r.name ? "" : nameProblem(v, ext, r.folder);
      if (!out.problem) base = v;
    }
    if (base + ext !== r.name) { out.name = freeName(base, ext, taken); out.clash = out.name !== base + ext; }
    return out;
  }

  /* ---------- the pickers: chips with a list of choices ---------- */
  var PICK = {
    people: { label: "Who is in this photo?", one: "a person", hint: "In a group, add names from left to right." },
    places: { label: "Where was it taken?", one: "a place" },
    tags: { label: "Tags", one: "a tag", hint: "Short words for what is in the picture, like christmas or sailboat. If it is from an event or family story, add that as a tag, such as wedding or comet-club." },
  };
  function nameKey(s) { return ascii(s).toLowerCase().replace(/\([^)]*\)|"[^"]*"|\b(dr|capt|captain|mr|mrs)\b\.?/g, " ").replace(/[^a-z]+/g, " ").trim(); }
  function makeChoices() {
    ["people", "places", "tags"].forEach(function (k) {
      var c = new Map();
      ROWS.forEach(function (r) { r[k].forEach(function (x) { if (x !== NOBODY) c.set(x, (c.get(x) || 0) + 1); }); });
      choices[k] = Array.from(c);
    });
    /* Family members the list does not name yet, written the way the archive writes them. No years for anyone who may be living. */
    var have = {};
    choices.people.forEach(function (c) { var w = nameKey(c[0]).split(" "); have[w.join(" ")] = 1; if (bornIn(c[0])) have[w[0] + bornIn(c[0])] = 1; });
    (FH.people || []).forEach(function (p) {
      var k = nameKey(p.name);
      if (have[k] || (p.birthYear && have[k.split(" ")[0] + p.birthYear])) return;
      if (p.birthYear && p.deathYear && choices.people.some(function (c) { return c[0].indexOf("(" + p.birthYear + "–" + p.deathYear + ")") > 0 && nameKey(c[0]).split(" ").indexOf(k.split(" ").pop()) >= 0; })) return; /* same person, other first name */
      choices.people.push([p.name + (p.birthYear && p.deathYear ? " (" + p.birthYear + "–" + p.deathYear + ")" : ""), 0]);
    });
  }
  function split(key, text) {
    var sep = key === "places" ? /\s*;\s*/ : key === "tags" ? /\s*[,;]\s*/ : /\s*(?:;|,(?!\s*(?:Jr|Sr|II|III)\b)|\s&\s|\sand\s)\s*/i;
    return text.split(sep).map(tidy).filter(Boolean);
  }
  function makePicker(box) {
    var key = box.dataset.pick, about = PICK[key], id = "ph-" + key, P = { values: [] }, options = [], on = -1;
    box.innerHTML = '<label for="' + id + '">' + about.label + '</label><ul class="ph-chips"></ul>' +
      '<div class="ph-add"><input type="text" id="' + id + '" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="' + id + '-list" placeholder="Type to add ' + about.one + '"' + (about.hint ? ' aria-describedby="' + id + '-hint"' : "") + ">" +
      '<button type="button" class="btn" aria-label="Add ' + about.one + '">Add</button><ul class="ph-options" id="' + id + '-list" role="listbox" aria-label="Choices" hidden></ul></div>' +
      (about.hint ? '<p class="ph-hint" id="' + id + '-hint">' + about.hint + "</p>" : "");
    var chips = box.querySelector(".ph-chips"), input = box.querySelector("input"), list = box.querySelector(".ph-options");

    function draw() {
      chips.innerHTML = P.values.map(function (v, i) { return '<li class="chip"><span>' + FH.esc(v) + '</span><button type="button" data-i="' + i + '" aria-label="Remove ' + FH.esc(v) + '">×</button></li>'; }).join("");
      chips.hidden = !P.values.length;
    }
    P.set = function (v) { P.values = v.slice(); input.value = ""; close(); draw(); };
    P.commit = function () { if (input.value.trim()) add(split(key, input.value)); };
    function add(names) {
      names.forEach(function (v) {
        if (key === "tags") v = v.toLowerCase().replace(/[^\p{L}\p{N}.]+/gu, "-").replace(/^-+|-+$/g, "");
        if (!v) return;
        var known = choices[key].filter(function (t) { return t[0].toLowerCase() === v.toLowerCase(); })[0];
        if (known) v = known[0];
        if (!P.values.some(function (x) { return x.toLowerCase() === v.toLowerCase(); })) P.values.push(v);
      });
      if (key === "people" && P.values.length) S.nobody = false;
      input.value = ""; close(); draw(); changed();
    }
    function close() { list.hidden = true; on = -1; options = []; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); }
    function look() {
      var q = input.value.trim().toLowerCase(), words = q.split(/[\s-]+/).filter(Boolean);
      if (!words.length) return close();
      options = choices[key].filter(function (t) { var l = t[0].toLowerCase(); return P.values.indexOf(t[0]) < 0 && words.every(function (w) { return l.indexOf(w) >= 0; }); }).map(function (t) {
        var l = t[0].toLowerCase(), starts = words.every(function (w) { var i = l.indexOf(w); return i === 0 || /[^a-z0-9]/.test(l[i - 1]); });
        return [l === q ? 0 : starts ? 1 : 2, t];
      }).sort(function (a, b) { return a[0] - b[0] || b[1][1] - a[1][1]; }).slice(0, 8).map(function (x) { return x[1]; });
      on = -1;
      list.innerHTML = options.map(function (t, i) { return '<li role="option" id="' + id + "-" + i + '" data-i="' + i + '" aria-selected="false">' + FH.esc(t[0]) + "<span>" + (t[1] ? count(t[1], "file", "files") : "family tree") + "</span></li>"; }).join("");
      list.hidden = !options.length;
      input.setAttribute("aria-expanded", String(!!options.length)); input.removeAttribute("aria-activedescendant");
    }
    function move(step) {
      if (list.hidden) look();
      if (!options.length) return;
      on = on < 0 ? (step > 0 ? 0 : options.length - 1) : (on + step + options.length) % options.length;
      Array.from(list.children).forEach(function (li, i) { li.setAttribute("aria-selected", String(i === on)); if (i === on) li.scrollIntoView({ block: "nearest" }); });
      input.setAttribute("aria-activedescendant", id + "-" + on);
    }
    input.addEventListener("input", look);
    /* A name typed but not added still counts, unless they only switched to another window. The short wait keeps the
       page from shifting under a button that is being pressed. */
    input.addEventListener("blur", function () { setTimeout(function () { if (document.activeElement !== input) { P.commit(); close(); } }, 250); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); move(e.key === "ArrowDown" ? 1 : -1); }
      else if (e.key === "Escape" && !list.hidden) { e.preventDefault(); close(); }
      else if (e.key === "Enter") { e.preventDefault(); if (on >= 0) add([options[on][0]]); else P.commit(); }
    });
    list.addEventListener("mousedown", function (e) { e.preventDefault(); });
    list.addEventListener("click", function (e) { var li = e.target.closest("li"); if (li) { add([options[+li.dataset.i][0]]); input.focus(); } });
    box.querySelector(".ph-add button").addEventListener("click", function () { P.commit(); input.focus(); });
    chips.addEventListener("click", function (e) {
      var b = e.target.closest("button"), i = b && +b.dataset.i;
      if (!b) return;
      P.values.splice(i, 1); draw(); changed();
      (chips.querySelectorAll("button")[Math.min(i, P.values.length - 1)] || input).focus();
    });
    pickers[key] = P;
  }
  function commitAll() { if (S.row && STORE.canEdit()) ["people", "places", "tags"].forEach(function (k) { pickers[k].commit(); }); }

  /* ---------- the page ---------- */
  /* What the form says that the list does not. */
  function readForm() {
    var r = S.row, d = {}, typed = $("date").value.trim(), date = typed === r.date ? r.date : readDate(typed);
    if (date && !/^(1[789]|20)/.test(date)) date = null;
    var f = {
      people: pickers.people.values.slice(), places: pickers.places.values.slice(), date: date == null ? r.date : date, desc: tidy($("desc").value),
      tags: pickers.tags.values.concat(S.nobody ? [NOBODY] : []), check: $("settled").checked ? "" : r.check,
    };
    FIELDS.forEach(function (k) { if (!same(k, f[k], k === "desc" ? tidy(r[k]) : r[k])) d[k] = f[k]; });
    if (date == null) d.dateText = typed;
    if (S.unknown) d.unknown = true;
    if ($("note").value.trim()) d.note = $("note").value.trim();
    if (S.own != null) d.own = S.own;
    if ($("type").value !== (r.type || "photo")) d.type = $("type").value;
    var was = r.ex || {}, ex = {};
    document.querySelectorAll("[data-x]").forEach(function (el) { var v = el.value.trim(); if (v !== (was[el.dataset.x] || "")) ex[el.dataset.x] = v; });
    if (Object.keys(ex).length) d.ex = ex;
    if (S.skip) d.skip = true;
    return d;
  }
  /* Runs after every edit: saves it and brings everything on the page up to date. */
  function changed() {
    var r = S.row, d = readForm();
    if (!r || !STORE.canEdit()) return;
    var bare = function (x) { return JSON.stringify(FIELDS.concat(["dateText", "unknown", "note", "own", "type", "ex", "skip"]).map(function (k) { return x && k in x ? x[k] : null; })); };
    if (bare(d) !== bare(draft(r))) {
      S.undone = null;
      var newName = nameFor(r, d).name;
      store(function (s) {
        if (bare(d) === bare(null)) { delete s.photos[r.n]; return; }
        d.when = new Date().toISOString();
        if (newName !== r.name) d.newName = newName;
        d.rec = { name: r.name, folder: r.folder, was: r.was, wasFolder: r.wasFolder };
        if (r.fresh) d.rec.fresh = true;
        FIELDS.forEach(function (k) { if (k in d) d.rec[k] = r[k]; });
        s.photos[r.n] = d;
      });
    }
    refresh();
  }

  function say(el, text) { if (el.textContent !== text) el.textContent = text; }
  function refresh() {
    var r = S.row, all = Object.keys(S.store.photos), i;
    for (i = 0; i < SHOW.length; i++) say($("show").options[i], SHOW[i][1] + " (" + ROWS.filter(SHOW[i][2]).length + ")");
    var kinds = $("kind").options;
    for (i = 1; i < kinds.length; i++) say(kinds[i], TYPES[kinds[i].value].many + " (" + ROWS.filter(function (x) { return typeOf(x) === kinds[i].value; }).length + ")");
    say($("progress"), all.length ? all.length + " filled in so far" : "");
    say($("since"), all.length ? count(all.length, "file", "files") + " filled in and waiting to be applied." : "Nothing filled in yet.");
    document.querySelectorAll(".ph-saved").forEach(function (el) {
      el.classList.toggle("bad", /^Not/.test(STORE.saving));
      say(el, STORE.saving || (r && draft(r) ? "Saved" : ""));
    });
    [$("form"), document.querySelector(".ph-file"), $("reset")].forEach(function (el) { el.inert = !STORE.canEdit(); el.classList.toggle("locked", !STORE.canEdit()); });
    if (!r) return;

    layOut(typeOf(r));
    var g = gaps(r), d = draft(r) || {}, words = { people: "people", unknown: "some of the people", places: "place", date: "date", desc: "what it shows", tags: "tags" };
    Object.keys(EXTRA).forEach(function (k) { words[k] = EXTRA[k].word; $("f-" + k).classList.toggle("missing", g.indexOf(k) >= 0); });
    $("form").classList.toggle("ph-skipped", S.skip); $("skip").setAttribute("aria-pressed", String(S.skip));
    say($("missing"), S.skip ? "Marked as nothing to do with the family" : g.length ? "Missing: " + g.map(function (k) { return words[k]; }).join(", ") : doubt(r) ? "Has an open question" : "Nothing missing");
    $("missing").classList.toggle("done", !g.length && !doubt(r));
    ["people", "places", "date", "desc", "tags"].forEach(function (k) { $("f-" + k).classList.toggle("missing", g.indexOf(k) >= 0); });
    $("question").classList.toggle("settled", $("settled").checked);
    $("unknown").setAttribute("aria-pressed", String(S.unknown)); $("nobody").setAttribute("aria-pressed", String(S.nobody));
    $("nobody").hidden = pickers.people.values.length > 0;

    var typed = $("date").value.trim();
    say($("date-hint"), d.dateText ? "We could not read that as a date, so it will be sent as a note. Dates look like August 2, 1939, or 1939, or about 1939, or 1930s."
      : !typed ? "For example August 2, 1939, or 1939, or about 1939, or 1930s."
        : !now(r).date ? "Saved as no date." : "Saved as " + now(r).date + (/^\d{4}s?$/.test(now(r).date) ? "." : ", which means " + sayDate(now(r).date) + "."));

    var name = nameFor(r, d), own = S.own != null;
    say($("new"), name.name === r.name ? "Stays the same" : name.name);
    $("new").classList.toggle("same", name.name === r.name);
    $("own-box").hidden = !own;
    say($("own-switch"), own ? "Use the suggested name" : "Type my own name");
    say($("new-hint"), name.problem ? name.problem + " Until then, the suggested name is used."
      : name.clash ? "Another file in this folder already has that name, so we added " + /_\d+(?=\.[^.]*$|$)/.exec(name.name)[0] + "."
        : own ? "Names here usually start with the date. Spaces become dashes." : name.name !== r.name ? (r.fresh ? "Made from the details above. It changes as you fill them in." : "Made from the details you filled in.") : "");
    say($("reset"), S.undone ? "Bring my answers back" : "Put this back as it was");
    $("reset").setAttribute("aria-disabled", String(!S.undone && !draft(r)));
  }

  /* Puts the current photo's answers in the form. */
  function fill() {
    var r = S.row, d = draft(r) || {}, o = now(r);
    S.nobody = o.tags.indexOf(NOBODY) >= 0; S.unknown = !!d.unknown; S.own = d.own == null ? null : d.own;
    pickers.people.set(o.people); pickers.places.set(o.places);
    pickers.tags.set(o.tags.filter(function (t) { return t !== NOBODY; }));
    $("question").hidden = !r.check; $("check").textContent = r.check; $("asked").hidden = !ASKED[r.n]; $("asked").firstElementChild.href = "restructure.html#q-" + ASKED[r.n]; $("settled").parentNode.hidden = !!ASKED[r.n]; $("settled").checked = !!r.check && !o.check;
    $("date").value = d.dateText || o.date; $("desc").value = o.desc; $("note").value = d.note || "";
    $("own").value = S.own || "";
    S.skip = o.skip; $("type").value = o.type; $("skip-box").hidden = !r.fresh;
    document.querySelectorAll("[data-x]").forEach(function (el) { el.value = o.ex[el.dataset.x] || ""; });
    refresh();
  }
  function line(label, text) { return "<dt>" + label + "</dt><dd>" + FH.esc(text) + "</dd>"; }
  function show(i) {
    var r = (S.row = S.list[S.at = i] || null);
    S.undone = null;
    $("photo").hidden = !r; $("none").hidden = !!r;
    if (!r) {
      $("none").textContent = $("search").value.trim() ? "Nothing matches. Try another word, or choose “Everything on the list”." : $("show").value === "mine" ? "You have not filled in anything yet." : "Nothing left to do here. Well done!";
      return refresh();
    }
    $("pos").textContent = i + 1 + " of " + S.list.length;
    ["prev", "prev2"].forEach(function (b) { $(b).setAttribute("aria-disabled", String(i === 0)); });
    ["next", "next2"].forEach(function (b) { $(b).setAttribute("aria-disabled", String(i === S.list.length - 1)); });
    if (r.fresh) $("names").innerHTML = line("Name now", r.name) + line("Folder", r.folder) + line("File number", r.n + ", set aside for this file");
    else $("names").innerHTML = line("Name before", r.was) + line("Name now", r.name) + line("Folder before", r.wasFolder || "No folder listed") +
      (r.via ? line("Then it was briefly in", r.via) : "") + line("Folder now", r.folder);
    fill();
    $("pages").hidden = !r.pages;
    $("pages").innerHTML = (r.pages || []).map(function (p, k) { return '<button type="button" class="btn" data-page="' + k + '" aria-pressed="' + !k + '" aria-label="Page ' + (k + 1) + '">' + (k + 1) + "</button>"; }).join("");
    var img = $("img");
    img.style.visibility = "hidden"; img.hidden = false; $("broken").hidden = true; $("open").hidden = false;
    img.alt = r.desc || "File " + r.n;
    img.src = r.src;
    if (img.complete && img.naturalWidth) fit();
    [i + 1, i - 1].forEach(function (k) { if (S.list[k]) new Image().src = S.list[k].src; });
    S.store.last = { n: r.n };
    history.replaceState(null, "", "?show=" + $("show").value + ($("kind").value ? "&type=" + $("kind").value : "") + "&photo=" + r.n); /* so a reload or a bookmark comes back here */
  }
  /* As large as the space allows, but never more than twice its own size. */
  function fit() {
    var img = $("img"), box = $("stage"), k = Math.min(box.clientWidth / img.naturalWidth, box.clientHeight / img.naturalHeight, 2);
    if (!img.naturalWidth) return;
    img.style.width = Math.floor(img.naturalWidth * k) + "px"; img.style.height = Math.floor(img.naturalHeight * k) + "px";
    img.style.visibility = "";
  }
  function go(step, up) {
    var i = S.at + step;
    if (!S.list[i]) return;
    commitAll();
    show(i);
    if (up) $("view").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  /* The line-up is made here and then left alone, so a photo just finished can still be reached with the back arrow. */
  function relist(n) {
    commitAll();
    var test = SHOW.filter(function (s) { return s[0] === $("show").value; })[0][2], kind = $("kind").value, words = $("search").value.toLowerCase().split(/\s+/).filter(Boolean), from = 0;
    S.list = ROWS.filter(function (r) {
      if (!test(r) || kind && typeOf(r) !== kind) return false;
      if (!words.length) return true;
      var o = now(r), hay = [r.name, r.folder, r.was, r.wasFolder, o.date, o.people.join(" "), o.places.join(" "), o.tags.join(" "), o.desc, o.check, r.n].concat(Object.keys(o.ex).map(function (k) { return o.ex[k]; })).join(" ").toLowerCase();
      return words.every(function (w) { return hay.indexOf(w) >= 0; });
    });
    /* the same photo again, or the next one after it that is still on the list */
    if (byN[n]) { from = ROWS.indexOf(byN[n]); from = S.list.findIndex(function (r) { return ROWS.indexOf(r) >= from; }); }
    show(Math.max(0, from));
  }

  /* ---------- export ---------- */
  function record(n) {
    var d = S.store.photos[n], r = Object.assign({ n: +n }, d.rec, byN[n] || {}), changes = {}, note = [d.note || ""];
    FIELDS.forEach(function (k) { if (k in d) changes[k] = { from: r[k], to: d[k] }; });
    if (d.dateText) note.push("Date, as typed: " + d.dateText);
    return { n: r.n, name: r.name, folder: r.folder, was: r.was, wasFolder: r.wasFolder, changes: changes, nobody: (d.tags || r.tags || []).indexOf(NOBODY) >= 0,
      type: d.type || r.type || "photo", extra: Object.assign({}, r.ex, d.ex), notFamily: !!d.skip, fresh: !!r.fresh,
      unknown: !!d.unknown, note: note.filter(Boolean).join("\n"), newName: d.newName || r.name, when: d.when };
  }
  function exportAll() {
    commitAll();
    if (!Object.keys(S.store.photos).length) { $("export-note").textContent = "There is nothing to download yet. Fill something in first."; return; }
    var at = new Date().toISOString();
    store(function (s) {
      Object.keys(s.photos).forEach(function (n) { /* the list may have changed since these names were worked out */
        var d = s.photos[n], r = byN[n], x = r ? nameFor(r, d).name : d.newName;
        if (r && x === r.name) delete d.newName; else if (x) d.newName = x;
      });
    });
    var photos = Object.keys(S.store.photos).map(record), a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ kind: "mueller-photo-updates", exported: at, photos: photos }, null, 2)], { type: "application/json" }));
    a.download = "photo-updates.json";
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    $("export-note").textContent = "Saved photo-updates.json with " + count(photos.length, "file", "files") + ". Look for it in your Downloads folder.";
    refresh();
  }

  /* Also counted on the Progress page. Call read() first. */
  FH.addContext = { rows: ROWS, types: TYPES, typeOf: typeOf, gaps: gaps, filled: function (r) { return !!draft(r); }, read: function () { S.store = readStore(); } };

  document.addEventListener("DOMContentLoaded", function () {
    if (!$("work")) return;
    if (!ROWS.length) { $("alert").textContent = "The list of files did not load. Please reload the page."; $("alert").hidden = false; return; }
    S.store = readStore();
    makeExtras();
    labels = learnLabels(ROWS.filter(function (r) { return !r.fresh; }));
    makeChoices();
    document.querySelectorAll("[data-pick]").forEach(makePicker);
    SHOW.forEach(function (s) { $("show").add(new Option(s[1], s[0])); });
    $("work").hidden = false;
    var last = { show: FH.param("show"), n: FH.param("photo") }, wait, fresh = true;
    if (SHOW.some(function (s) { return s[0] === last.show; })) $("show").value = last.show;
    if (TYPES[FH.param("type")]) $("kind").value = FH.param("type");
    relist(last.n);

    $("img").addEventListener("load", fit);
    $("img").addEventListener("error", function () { $("open").hidden = true; $("broken").hidden = false; });
    window.addEventListener("resize", fit);
    $("prev").addEventListener("click", function () { go(-1); }); $("next").addEventListener("click", function () { go(1); });
    $("prev2").addEventListener("click", function () { go(-1, true); }); $("next2").addEventListener("click", function () { go(1, true); });
    ["show", "kind"].forEach(function (id) { $(id).addEventListener("change", function () { relist(S.row && S.row.n); }); });
    $("pages").addEventListener("click", function (e) {
      var b = e.target.closest("[data-page]");
      if (!b) return;
      $("pages").querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      $("img").src = S.row.pages[+b.dataset.page];
    });
    $("search").addEventListener("input", function () { clearTimeout(wait); wait = setTimeout(function () { relist(S.store.last && S.store.last.n); }, 300); });

    document.addEventListener("keydown", function (e) {
      if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || $("big").open || !S.row) return;
      if (e.target.closest && e.target.closest("input:not([type=checkbox]), textarea, select, [contenteditable]")) return;
      e.preventDefault(); go(e.key === "ArrowRight" ? 1 : -1);
    });
    var touch = null, swiped = 0;
    $("stage").addEventListener("touchstart", function (e) { var t = e.touches[0]; touch = e.touches.length === 1 && !(window.visualViewport && visualViewport.scale > 1.05) ? [t.clientX, t.clientY] : null; }, { passive: true });
    $("stage").addEventListener("touchend", function (e) {
      if (!touch || e.touches.length) return;
      var t = e.changedTouches[0], dx = t.clientX - touch[0], dy = t.clientY - touch[1];
      touch = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > 1.5 * Math.abs(dy)) { swiped = Date.now(); go(dx < 0 ? 1 : -1); }
    });

    $("open").addEventListener("click", function () {
      if (Date.now() - swiped < 500) return;
      var img = $("img"), big = $("big-img"), box = $("big-scroll");
      big.src = img.src; big.alt = img.alt;
      $("big").showModal();
      var k = Math.max(1, Math.min(box.clientWidth / img.naturalWidth, box.clientHeight / img.naturalHeight, 2));
      big.style.width = Math.floor(img.naturalWidth * k) + "px"; big.style.height = "auto";
      box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2; box.scrollTop = (box.scrollHeight - box.clientHeight) / 2;
    });
    $("big").addEventListener("click", function () { $("big").close(); });

    $("form").addEventListener("submit", function (e) { e.preventDefault(); });
    ["date", "desc", "note"].forEach(function (id) { $(id).addEventListener("input", changed); });
    $("settled").addEventListener("change", changed);
    $("extra").addEventListener("input", changed);
    $("type").addEventListener("change", changed);
    $("skip").addEventListener("click", function () { S.skip = !S.skip; changed(); });
    $("unknown").addEventListener("click", function () { S.unknown = !S.unknown; if (S.unknown) S.nobody = false; changed(); });
    $("nobody").addEventListener("click", function () { S.nobody = !S.nobody; if (S.nobody) S.unknown = false; changed(); });
    $("own").addEventListener("input", function () { S.own = $("own").value; changed(); });
    $("own-switch").addEventListener("click", function () {
      if (S.own != null) { S.own = null; changed(); return; }
      var name = nameFor(S.row, draft(S.row) || {}).name;
      S.own = $("own").value = name.slice(0, name.length - extOf(name).length);
      changed(); $("own").focus();
    });
    $("reset").addEventListener("click", function () {
      commitAll();
      var n = S.row.n, back = S.undone, had = draft(S.row);
      if (!back && !had) return;
      store(function (s) { if (back) s.photos[n] = back; else delete s.photos[n]; });
      S.undone = back ? null : had;
      fill();
    });
    $("export-form").addEventListener("submit", function (e) { e.preventDefault(); exportAll(); });

    document.addEventListener("fh-saving", refresh);
    document.addEventListener("fh-store", function () {
      S.store = readStore();
      if (fresh && STORE.canEdit()) { fresh = false; return relist(FH.param("photo")); } /* the line-up depends on what is already filled in */
      if (S.row && !document.activeElement.closest("#ph-form, .ph-file")) fill(); else refresh();
    });
    window.addEventListener("pagehide", commitAll);
  });
})();
