/* Notes, approvals, answers and photo details, kept in the family database (see api/data.mjs) and never in this browser.
   Signed-in pages ask for changes every few seconds, so every device shows the same thing.
   S.all(kind) reads, S.sync(kind, map) saves the differences, and "fh-store" fires when something arrives. */
(function () {
  var FH = window.FH, S = (FH.store = { status: "loading", me: null, saving: "" });
  var KINDS = ["note", "approval", "answer", "photo"], ID = /^[\w:.-]{1,100}$/;
  var rows = {}, waiting = {}, flying = null, rev = 0, clientId = null, sendTimer, pollTimer, polling = false, active = Date.now(), tries = 0, turn = 0;
  var EVERY = 4000, REST = 10 * 60 * 1000; // a page nobody is using stops asking, so the free database can sleep
  function clear() { KINDS.forEach(function (k) { rows[k] = {}; }); rev = 0; }
  clear();
  /* The database may hand fields back in another order, so compare with them sorted. */
  function text(x) { return JSON.stringify(x, function (k, v) { return v && typeof v === "object" && !Array.isArray(v) ? Object.keys(v).sort().reduce(function (o, n) { o[n] = v[n]; return o; }, {}) : v; }); }
  function copy(x) { return x == null ? x : JSON.parse(JSON.stringify(x)); }
  function tell() { drawAccounts(); document.dispatchEvent(new CustomEvent("fh-store")); }
  function saving(text) { S.saving = text; document.querySelectorAll("[data-saving]").forEach(function (el) { if (el.textContent !== text) el.textContent = text; }); document.dispatchEvent(new CustomEvent("fh-saving")); }

  S.canEdit = function () { return S.status === "in"; };
  S.all = function (kind) { return copy(rows[kind]); };
  /* Makes this kind match `map`, saving only what is different. False if nobody is signed in. */
  S.sync = function (kind, map, was) {
    if (!S.canEdit()) return false;
    was = was || rows[kind];
    Object.keys(was).forEach(function (id) { if (!(id in map)) put(kind, id, null); });
    Object.keys(map).forEach(function (id) { if (text(map[id]) !== text(was[id])) put(kind, id, map[id]); });
    return true;
  };
  function put(kind, id, body) {
    if (body === null) delete rows[kind][id]; else rows[kind][id] = copy(body);
    waiting[kind + " " + id] = copy(body);
    saving("Saving…");
    clearTimeout(sendTimer);
    sendTimer = setTimeout(push, kind === "note" || kind === "approval" ? 0 : 600); // typing is saved after a short pause
  }
  function items(map) { return Object.keys(map).map(function (k) { var i = k.indexOf(" "); return { kind: k.slice(0, i), id: k.slice(i + 1), body: map[k] }; }); }
  function post(list, extra) {
    return fetch("/api/data", Object.assign({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ items: list }, extra)) }));
  }
  function push() {
    var keys = Object.keys(waiting).slice(0, 100);
    if (flying || !keys.length) return;
    flying = {};
    keys.forEach(function (k) { flying[k] = waiting[k]; delete waiting[k]; });
    post(items(flying)).then(function (r) {
      if (r.status === 401) signedOut();
      if (!r.ok) throw new Error(r.status);
      flying = null; tries = 0; turn++;
      if (Object.keys(waiting).length) push(); else saving("Saved");
    }).catch(function () {
      waiting = Object.assign({}, flying, waiting); flying = null; tries++;
      saving(S.canEdit() ? "Not saved yet. Trying again…" : "Not saved. Please sign in again.");
      clearTimeout(sendTimer);
      if (S.canEdit()) sendTimer = setTimeout(push, Math.min(30000, 2000 * tries));
    });
  }
  function signedOut(id) {
    var was = S.status;
    S.status = "out"; S.me = null; if (id) clientId = id;
    clear();
    if (was !== "out") tell();
  }

  function poll() {
    clearTimeout(pollTimer);
    if (polling) return;
    polling = true;
    var asked = turn;
    fetch("/api/data?since=" + rev, { cache: "no-store" }).then(function (r) {
      return r.json().then(function (d) {
        if (r.status === 401) return signedOut(d.clientId);
        if (!r.ok) throw new Error(r.status);
        var news = S.status !== "in", first = news;
        if (flying || asked !== turn) d.rows = null; // a save crossed this answer, so ask again
        S.status = "in"; S.me = d.me;
        (d.rows || []).forEach(function (x) {
          rev = Math.max(rev, x.rev);
          if (x.kind + " " + x.id in waiting || !rows[x.kind]) return; // what is being typed here wins
          if (text(rows[x.kind][x.id] || null) === text(x.body)) return;
          if (x.body === null) delete rows[x.kind][x.id]; else rows[x.kind][x.id] = x.body;
          news = true;
        });
        if (first && Object.keys(waiting).length) push();
        if (first) moveOld();
        if (news) tell();
      });
    }).catch(function () { if (S.status === "loading") { S.status = "down"; tell(); } }).then(function () {
      polling = false;
      if ((S.status === "in" || S.status === "down") && !document.hidden && Date.now() - active < REST) pollTimer = setTimeout(poll, EVERY);
    });
  }
  function wake() {
    var slept = Date.now() - active >= REST;
    active = Date.now();
    if (slept && !document.hidden) poll();
  }
  ["pointerdown", "keydown", "scroll"].forEach(function (e) { window.addEventListener(e, wake, { passive: true }); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) { active = Date.now(); if (S.status !== "out") poll(); } });
  window.addEventListener("pageshow", function (e) { if (e.persisted) poll(); });
  /* Leaving the page sends whatever is still waiting. */
  window.addEventListener("pagehide", function () {
    var list = items(Object.assign({}, flying, waiting));
    if (list.length && S.canEdit()) fetch("/api/data", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: list }) }).catch(function () { });
  });
  window.addEventListener("beforeunload", function (e) { if (Object.keys(waiting).length && (tries || !S.canEdit())) { e.preventDefault(); e.returnValue = ""; } });

  /* Before the database, answers were kept in each browser. Send any that are still there, then clear them out. */
  function moveOld() {
    var KEYS = ["fh-reviews", "fh-photos", "fh-family-questions", "fh-family-picks"], old = {}, list = [];
    try { KEYS.forEach(function (k) { old[k] = JSON.parse(localStorage.getItem(k) || "null"); }); } catch (e) { return; }
    if (!KEYS.some(function (k) { return old[k]; })) return;
    var add = function (kind, id, body) { if (body && typeof body === "object" && ID.test(id)) list.push({ kind: kind, id: String(id), body: body }); };
    var rv = old["fh-reviews"] || {}, ph = (old["fh-photos"] || {}).photos || {}, text = old["fh-family-questions"] || {}, pick = old["fh-family-picks"] || {};
    Object.keys(rv.approved || {}).forEach(function (k) { add("approval", k, rv.approved[k]); });
    (rv.notes || []).forEach(function (n) { add("note", n.id, n); });
    Object.keys(ph).forEach(function (n) { add("photo", n, ph[n]); });
    Object.keys(Object.assign({}, text, pick)).forEach(function (q) { if (pick[q] || String(text[q] || "").trim()) add("answer", q, { pick: pick[q] || null, text: text[q] || "" }); });
    var next = function () {
      if (!list.length) { KEYS.forEach(function (k) { localStorage.removeItem(k); }); poll(); return; }
      return post(list.slice(0, 100), { import: true }).then(function (r) { if (!r.ok) throw new Error(r.status); list = list.slice(100); return next(); });
    };
    Promise.resolve(next()).catch(function () { /* still in this browser; the next visit tries again */ });
  }

  /* ---------- signing in ---------- */
  function google(box) {
    var go = function () {
      window.google.accounts.id.initialize({ client_id: clientId, callback: signIn });
      window.google.accounts.id.renderButton(box, { theme: "outline", size: "large", text: "signin_with" });
    };
    if (window.google && window.google.accounts) return go();
    var s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client"; s.onload = go;
    s.onerror = function () { box.textContent = "Google sign-in did not load. Please reload the page."; };
    document.head.appendChild(s);
  }
  function signIn(answer) {
    fetch("/api/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ credential: answer.credential }) }).then(function (r) {
      return r.json().then(function (d) {
        if (r.ok) { S.status = "loading"; active = Date.now(); return poll(); }
        problem(d.error === "not_on_list" ? d.email + " is not on the family list yet." : "That sign-in did not work. Please try again.");
      });
    }).catch(function () { problem("That sign-in did not work. Please try again."); });
  }
  function problem(text) { document.querySelectorAll("[data-problem]").forEach(function (p) { p.textContent = text; }); }

  /* <div data-account="add notes"> becomes a sign-in prompt, or who is signed in. data-now shows Google's button at once. */
  function drawAccounts() {
    document.querySelectorAll("[data-account]").forEach(function (el) {
      var state = S.status + (S.me || "") + (clientId ? 1 : 0);
      if (el.dataset.state === state) return;
      el.dataset.state = state;
      el.classList.add("account");
      if (S.status === "loading") el.innerHTML = '<span class="muted small">Loading the family’s notes…</span>';
      else if (S.status === "in") el.innerHTML = '<span class="small">Signed in as ' + FH.esc(S.me) + '. Changes save for everyone.</span> <span class="small muted" data-saving role="status">' + S.saving + '</span> <button type="button" class="linkish" data-sign-out>Sign out</button>';
      else if (S.status === "down" || !clientId) el.innerHTML = '<span class="small">Saved notes can’t be reached right now. You can still read the site.</span>';
      else {
        el.innerHTML = '<button type="button" class="btn" data-sign-in>Sign in to ' + FH.esc(el.dataset.account) + '</button><p class="small" data-problem role="alert"></p>';
        if ("now" in el.dataset) show(el);
      }
    });
  }
  function show(el) {
    var b = el.querySelector("[data-sign-in]"), box = document.createElement("div");
    b.insertAdjacentHTML("beforebegin", '<span class="small">' + FH.esc(b.textContent) + ":</span>");
    b.replaceWith(box); google(box);
  }
  S.draw = drawAccounts;
  document.addEventListener("click", function (e) {
    if (e.target.closest("[data-sign-in]")) show(e.target.closest("[data-account]"));
    if (e.target.closest("[data-sign-out]")) fetch("/api/session", { method: "DELETE" }).then(function () { location.reload(); });
  });
  document.addEventListener("DOMContentLoaded", drawAccounts);
  poll();
})();
