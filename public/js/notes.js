/* Notes on what is wrong. On a person, story or place page: highlight some words, choose Revise or
   Incorrect, and say what should change. Notes wait in this browser until they are exported from
   approvals.html; once dealt with, they come back in data/reviews.js with what the page said and what it says now. */
(function () {
  var FH = window.FH, R = FH.reviews, SENT = (FH.reviewed || {}).notes || [];
  var KIND = { revise: "Revise", incorrect: "Incorrect" };
  var STATUS = { open: "Waiting for an update", updated: "Updated", kept: "Kept as it was", question: "Needs your answer" };
  R.NOTE_STATUS = STATUS;

  R.saveNotes = function (change) {
    var s = R.load();
    s.notes = change(s.notes || [], s) || s.notes;
    var ok = R.save(s);
    document.dispatchEvent(new CustomEvent("fh-notes"));
    return ok;
  };

  /* One note, the same on its page and in the log. */
  R.noteHtml = function (n) {
    var said = n.was || n.quote;
    return '<li class="rv-item" data-note="' + FH.esc(n.id) + '"><p class="rv-top"><span class="rv-kind ' + n.kind + '">' + KIND[n.kind] + '</span><span class="rv-status ' + n.status + '">' + STATUS[n.status] + "</span>" +
      '<span class="muted small">' + FH.esc(n.by) + ", " + R.day(n.when) + (n.section ? " · " + FH.esc(n.section) : "") + "</span></p>" +
      (n.now ? '<dl><dt>It said</dt><dd class="was">' + FH.esc(said) + '</dd><dt>Now it says</dt><dd class="now">' + FH.esc(n.now) + "</dd></dl>"
        : n.quote ? "<blockquote>" + FH.esc(n.quote) + "</blockquote>" : '<p class="muted small">About the whole page</p>') +
      '<p class="rv-text"><b>' + FH.esc(n.by) + " wrote:</b> " + FH.esc(n.note) + "</p>" +
      (n.reply ? '<p class="rv-text"><b>Reply' + (n.updated ? ", " + R.day(n.updated) : "") + ":</b> " + FH.esc(n.reply) + "</p>" : "") +
      '<p class="rv-acts">' + (n.quote || n.now ? '<button type="button" class="linkish" data-note-show>Show it on the page</button>' : "") +
      (n.sent ? "" : '<button type="button" class="linkish" data-note-edit>Edit</button><button type="button" class="linkish" data-note-delete>Delete</button>') + "</p></li>";
  };

  function noteFor(el) {
    var id = el.closest("[data-note]").dataset.note;
    return R.notes().filter(function (n) { return n.id === id; })[0];
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-note-edit], [data-note-delete], [data-note-cancel], [data-note-show]"), li, n;
    if (!b || !(n = noteFor(b))) return;
    li = b.closest("[data-note]");
    if (b.hasAttribute("data-note-show")) {
      var pg = R.pageOf(n.page);
      if (here && here.key === n.page) return showOnPage(n, b);
      if (pg) location.href = pg.href + "&note=" + encodeURIComponent(n.id);
    } else if (b.hasAttribute("data-note-edit")) {
      li.querySelector(".rv-acts").hidden = true;
      li.insertAdjacentHTML("beforeend", '<form class="rv-edit"><label for="edit-' + n.id + '">Your note</label><textarea id="edit-' + n.id + '" rows="5" required>' + FH.esc(n.note) +
        '</textarea><button type="submit" class="btn primary">Save</button><button type="button" class="btn" data-note-cancel>Cancel</button></form>');
      li.querySelector("textarea").focus();
    } else if (b.hasAttribute("data-note-cancel")) { li.querySelector(".rv-edit").remove(); li.querySelector(".rv-acts").hidden = false; }
    else if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Yes, delete this note"; }
    else R.saveNotes(function (list) { return list.filter(function (x) { return x.id !== n.id; }); });
  });
  document.addEventListener("submit", function (e) {
    if (!e.target.matches(".rv-edit")) return;
    e.preventDefault();
    var n = noteFor(e.target), text = e.target.querySelector("textarea").value.trim();
    if (text) R.saveNotes(function (list) { list.forEach(function (x) { if (x.id === n.id) { x.note = text; x.edited = new Date().toISOString(); } }); });
  });

  /* ---------- finding words on the page ---------- */
  var here = null, main = null;
  var SKIP = ".conf, .rv-bar, .rv-notes, script, style", BLOCK = "p, li, tr, td, th, h1, h2, h3, h4, figcaption, .title, .sub, .yrs, .chip";
  /* The page's words as one line of text, and where on the page each letter sits. */
  function read() {
    var walk = document.createTreeWalker(main, NodeFilter.SHOW_TEXT), text = "", at = [], node, last = null;
    while ((node = walk.nextNode())) {
      if (node.parentElement.closest(SKIP)) continue;
      var block = node.parentElement.closest(BLOCK), v = node.nodeValue;
      if (block !== last && text && !/ $/.test(text)) { text += " "; at.push(null); }
      last = block;
      for (var i = 0; i < v.length; i++) {
        var c = /\s/.test(v[i]) ? " " : v[i];
        if (c === " " && (!text || / $/.test(text))) continue;
        text += c; at.push([node, i]);
      }
    }
    return { text: text, at: at };
  }
  function rangeOf(words, nth) {
    var page = read(), i = -1, k = 0;
    if (!words) return null;
    do { i = page.text.indexOf(words, i + 1); } while (i >= 0 && k++ < (nth || 0));
    if (i < 0) i = page.text.indexOf(words);
    if (i < 0) return null;
    var a = page.at[i], b = page.at[i + words.length - 1], r = document.createRange();
    if (!a || !b) return null;
    r.setStart(a[0], a[1]); r.setEnd(b[0], b[1] + 1);
    return r;
  }
  function picked() {
    var sel = window.getSelection();
    if (!sel.rangeCount || sel.isCollapsed) return null;
    var r = sel.getRangeAt(0), page = read(), i = -1, j = -1;
    if (!main.contains(r.commonAncestorContainer) && !r.intersectsNode(main)) return null;
    page.at.forEach(function (p, x) {
      if (!p || !r.intersectsNode(p[0])) return;
      if (p[0] === r.startContainer && p[1] < r.startOffset || p[0] === r.endContainer && p[1] >= r.endOffset) return;
      if (i < 0) i = x;
      j = x;
    });
    if (i < 0) return null;
    while (page.text[i] === " " && i < j) i++;
    while (page.text[j] === " " && j > i) j--;
    if (page.text.slice(i, j + 1).trim().length < 2) return null;
    var letter = /[\p{L}\p{N}’']/u; // a highlight that stops inside a word takes the whole word
    while (i > 0 && letter.test(page.text[i]) && letter.test(page.text[i - 1])) i--;
    while (j < page.text.length - 1 && letter.test(page.text[j]) && letter.test(page.text[j + 1])) j++;
    var words = page.text.slice(i, j + 1);
    if (words.trim().length < 2 || words.length > 3000) return null;
    var nth = 0, at = page.text.indexOf(words);
    while (at >= 0 && at < i) { nth++; at = page.text.indexOf(words, at + 1); }
    var block = page.at[i][0].parentElement.closest("p, li, tr, figcaption, h1, h2, h3") || page.at[i][0].parentElement, head = "";
    main.querySelectorAll("h1, h2, h3").forEach(function (h) { if (!h.closest(SKIP) && h.compareDocumentPosition(page.at[i][0]) & 4) head = h.textContent.trim(); });
    return { quote: words, nth: nth, section: head === here.title ? "" : head, context: around(block), range: rangeOf(words, nth), rect: r.getBoundingClientRect() };
  }
  function around(block) {
    var c = block.cloneNode(true);
    c.querySelectorAll(".conf").forEach(function (x) { x.remove(); });
    return c.textContent.replace(/\s+/g, " ").trim().slice(0, 900);
  }

  /* Colour the words without touching the page itself. Older browsers simply do not show the colour. */
  function paint(name, ranges) {
    if (!window.Highlight || !CSS.highlights) return;
    ranges = ranges.filter(Boolean);
    if (ranges.length) CSS.highlights.set(name, new (Function.prototype.bind.apply(Highlight, [null].concat(ranges)))());
    else CSS.highlights.delete(name);
  }
  function paintNotes() {
    var list = R.notes(here.key);
    paint("fh-open", list.filter(function (n) { return n.status === "open" || n.status === "question"; }).map(function (n) { return rangeOf(n.quote, n.nth); }));
    paint("fh-new", list.filter(function (n) { return n.status === "updated"; }).map(function (n) { return rangeOf(n.now); }));
  }
  function showOnPage(n, btn) {
    var r = rangeOf(n.now) || rangeOf(n.quote, n.nth);
    if (!r) { if (btn) btn.outerHTML = '<span class="muted small">Those words are no longer on the page.</span>'; return; }
    var y = r.getBoundingClientRect().top + window.scrollY - window.innerHeight / 3;
    window.scrollTo({ top: Math.max(0, y), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    paint("fh-now", [r]);
    setTimeout(function () { paint("fh-now", []); }, 3500);
  }

  /* ---------- the notes on this page ---------- */
  var panel;
  function drawPanel() {
    var list = R.notes(here.key), fresh = list.some(function (n) { return R.isNews(here, n); }), open = panel.querySelector("details");
    var keepOpen = open ? open.open : fresh || list.some(function (n) { return n.id === FH.param("note"); });
    panel.innerHTML = '<p class="rv-how"><span>See something wrong? Highlight the words and choose <b>Revise</b> or <b>Incorrect</b>.</span> <button type="button" class="linkish" data-whole>Add a note about the whole page</button></p>' +
      (list.length ? "<details" + (keepOpen ? " open" : "") + "><summary>" + "Notes and updates on this page (" + list.length + ")</summary><ul>" +
        list.map(R.noteHtml).join("") + "</ul></details>" : "") + '<p class="rv-note small" role="status"></p>';
    paintNotes();
  }

  /* ---------- the popup ---------- */
  var pop, pick, mouse = false, timer, writing = false;
  function closePop() { if (pop) pop.remove(); pop = pick = null; writing = false; paint("fh-now", []); }
  function place(rect) {
    var w = pop.offsetWidth, h = pop.offsetHeight, wide = document.documentElement.clientWidth;
    var top = rect.bottom + 10;
    if (top + h > window.innerHeight - 8) top = rect.top - h - 10 > 70 ? rect.top - h - 10 : Math.max(8, window.innerHeight - h - 8);
    pop.style.left = Math.max(8, Math.min(rect.left, wide - w - 8)) + window.scrollX + "px";
    pop.style.top = top + window.scrollY + "px";
  }
  function start(p) {
    closePop();
    pick = p;
    pop = document.createElement("div");
    pop.className = "rv-pop"; pop.dataset.noNames = "";
    pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "Note about these words");
    pop.innerHTML = '<div class="rv-choose"><button type="button" class="btn" data-kind="revise">Revise</button><button type="button" class="btn" data-kind="incorrect">Incorrect</button></div>';
    document.body.appendChild(pop);
    place(p.rect);
  }
  function write(kind) {
    var name = R.load().name;
    if (!writing) {
      writing = true;
      pop.classList.add("writing");
      pop.insertAdjacentHTML("beforeend", "<form>" + (pick.quote ? "<blockquote>" + FH.esc(pick.quote.length > 260 ? pick.quote.slice(0, 260) + "…" : pick.quote) + "</blockquote>" : "") +
        '<label for="rv-words"></label><textarea id="rv-words" rows="7"></textarea>' +
        (name ? "" : '<label for="rv-who">Your name</label><input type="text" id="rv-who" maxlength="40" autocomplete="given-name">') +
        '<p class="rv-note small" role="alert"></p><div class="rv-choose"><button type="submit" class="btn primary">Save note</button><button type="button" class="btn" data-close>Cancel</button></div></form>');
      if (pick.range) paint("fh-now", [pick.range]);
    }
    pick.kind = kind;
    pop.querySelectorAll("[data-kind]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.kind === kind)); });
    pop.querySelector("label").textContent = kind === "revise" ? "How should this read, or what should be added?" : "What is wrong, and what is right? If you are not sure, say so.";
    place(pick.rect);
    pop.querySelector("textarea").focus({ preventScroll: true });
  }
  function keep() {
    var text = pop.querySelector("textarea").value.trim(), who = pop.querySelector("#rv-who"), name = who ? who.value.trim() : R.load().name, err = pop.querySelector(".rv-note");
    if (!text) { err.textContent = "Please type a note first."; pop.querySelector("textarea").focus(); return; }
    if (!name) { err.textContent = "Please type your name."; who.focus(); return; }
    var n = { id: "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), page: here.key, title: here.title, kind: pick.kind, quote: pick.quote || "", nth: pick.nth || 0,
      section: pick.section || "", context: pick.context || "", note: text, by: name, when: new Date().toISOString() };
    closePop();
    window.getSelection().removeAllRanges();
    var ok = R.saveNotes(function (list, s) { s.name = name; return list.concat(n); });
    var d = panel.querySelector("details"); if (d) d.open = true;
    panel.querySelector(".rv-note").textContent = ok ? "" : "This browser can’t keep this note after you close the page. Export it from Approvals first.";
    toast(ok ? "Note saved." : "Note saved for now. Export it before you close the page.");
  }
  function toast(text) {
    var t = document.createElement("p");
    t.className = "rv-toast"; t.setAttribute("role", "status"); t.innerHTML = FH.esc(text) + ' <a href="approvals.html#notes">See all notes</a>';
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 6000);
  }
  function look() {
    if (writing || mouse) return;
    var p = picked();
    if (p) start(p); else closePop();
  }

  document.addEventListener("DOMContentLoaded", function () {
    var kind = document.body.dataset.wiki, bar = document.querySelector(".rv-bar");
    here = kind && R.page(kind, FH.param("id"));
    if (!here || !bar) { here = null; return; }
    main = document.querySelector("main");
    panel = document.createElement("section");
    panel.className = "rv-notes"; panel.dataset.noNames = ""; panel.setAttribute("aria-label", "Notes on this page");
    bar.after(panel);
    drawPanel();
    document.addEventListener("fh-notes", drawPanel);
    window.addEventListener("storage", drawPanel);
    var wanted = R.notes(here.key).filter(function (n) { return n.id === FH.param("note"); })[0];
    if (wanted) window.addEventListener("load", function () { setTimeout(function () { showOnPage(wanted); }, 250); });

    document.addEventListener("pointerdown", function (e) {
      mouse = e.pointerType === "mouse" && !(pop && pop.contains(e.target));
      if (pop && !pop.contains(e.target) && !writing) closePop();
    });
    document.addEventListener("pointerup", function () { if (mouse) { mouse = false; clearTimeout(timer); timer = setTimeout(look, 10); } });
    document.addEventListener("pointercancel", function () { mouse = false; });
    document.addEventListener("selectionchange", function () {
      if (writing || mouse || pop && pop.contains(document.activeElement)) return;
      clearTimeout(timer); timer = setTimeout(look, 450);
    });
    document.addEventListener("click", function (e) {
      if (e.target.closest("[data-whole]")) { start({ rect: e.target.getBoundingClientRect() }); return write("revise"); }
      if (!pop || !pop.contains(e.target)) return;
      var k = e.target.closest("[data-kind]");
      if (k) write(k.dataset.kind);
      else if (e.target.closest("[data-close]")) closePop();
    });
    document.addEventListener("submit", function (e) { if (pop && pop.contains(e.target)) { e.preventDefault(); keep(); } });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && pop && !(writing && pop.querySelector("textarea").value.trim())) closePop(); });
    window.addEventListener("beforeunload", function (e) { if (writing && pop.querySelector("textarea").value.trim()) e.preventDefault(); });
  });
})();
