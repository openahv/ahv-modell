// Bleibt eine Seite beim Laden stehen, kommt ein Knopf «Neu laden». Das ist selten: in den Sekunden, in denen eine neue Fassung der Seite
// aufgeschaltet wird und der Browser alte und neue Dateien mischt, oder wenn die Leitung abbricht. Dann läuft vielleicht gar kein anderes
// Skript. Diese Datei hängt darum von keinem ab; ihre Worte stehen im Rahmen der Seite. Was lädt, trägt «data-laedt».
(() => {
  const PATIENCE = 20000; // so lange ist Laden nichts Besonderes
  const AFTER_ERROR = 2000; // hat der Browser schon einen Fehler gemeldet, kürzer
  const { laedtLange: text, neuLaden: label } = document.body.dataset;

  function offer() {
    const waiting = document.querySelector("[data-laedt]");
    if (!waiting || document.getElementById("neu-laden")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "knopf";
    button.textContent = label;
    button.addEventListener("click", () => location.reload());
    const box = document.createElement("p");
    box.id = "neu-laden";
    box.className = "meldung";
    box.setAttribute("role", "status");
    box.append(`${text} `, button);
    waiting.after(box);
  }
  setTimeout(offer, PATIENCE);
  // «true»: Fehler beim Holen eines Skripts steigen nicht auf, sie sind nur auf dem Weg nach unten zu sehen.
  addEventListener("error", () => setTimeout(offer, AFTER_ERROR), true);
})();
