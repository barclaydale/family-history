/* The Review changes page: open family questions, answered in the browser and exported as a file. */
(function () {
  var FH = window.FH, KEY = "fh-family-questions", saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* private browsing: answers last until the page closes */ }
  document.addEventListener("DOMContentLoaded", function () {
    var list = document.getElementById("question-list"), note = document.getElementById("export-note");
    list.innerHTML = FH.questions.map(function (q) {
      return '<div class="question"><label for="q-' + q.id + '">' + FH.esc(q.q) + '</label><p class="muted small">' + FH.esc(q.why) +
        (q.link ? ' <a href="' + FH.esc(q.link) + '">See the page</a>' : "") + '</p><textarea id="q-' + q.id + '" data-q="' + q.id + '" rows="2">' +
        FH.esc(saved[q.id] || "") + "</textarea></div>";
    }).join("");
    list.addEventListener("input", function (e) {
      saved[e.target.dataset.q] = e.target.value;
      try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (err) { note.textContent = "This browser can’t save answers. Export before you close the page."; }
    });
    document.getElementById("export-btn").addEventListener("click", function () {
      var out = FH.questions.filter(function (q) { return (saved[q.id] || "").trim(); })
        .map(function (q) { return { id: q.id, question: q.q, answer: saved[q.id].trim() }; });
      if (!out.length) { note.textContent = "Nothing to export yet. Answer at least one question first."; return; }
      var a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify({ exported: new Date().toISOString(), answers: out }, null, 2)], { type: "application/json" }));
      a.download = "family-answers.json";
      a.click();
      note.textContent = "Saved family-answers.json with " + out.length + (out.length === 1 ? " answer." : " answers.");
    });
  });
})();
