// Neu zeichnen, ohne einen Klick zu verlieren: Ein Klick zählt nur, wenn der Knopf beim Drücken und beim Loslassen derselbe ist.
// Zeichnet die Seite ihn dazwischen neu (weil ein Ergebnis fertig ist oder ein Textfeld den Fokus verliert), geht der Klick ins
// Leere. Darum wartet das Zeichnen, solange eine Taste der Maus oder ein Finger gedrückt ist.

const PRESS = 3000; // Millisekunden; danach gilt die Taste als losgelassen (etwa ausserhalb des Fensters)
const AFTER = 30; // so lange nach dem Loslassen ist auch der Klick angekommen
const waiting = new Set();
let pressed = 0;

const isPressing = () => Date.now() < pressed + PRESS;

function catchUp() {
  if (isPressing()) return;
  const list = [...waiting];
  waiting.clear();
  for (const draw of list) draw();
}

addEventListener(
  "pointerdown",
  () => {
    pressed = Date.now();
    setTimeout(catchUp, PRESS + AFTER);
  },
  true,
);
for (const name of ["pointerup", "pointercancel"]) {
  addEventListener(
    name,
    () => {
      pressed = 0;
      setTimeout(catchUp, AFTER);
    },
    true,
  );
}

// Macht aus einer Funktion, die zeichnet, eine, die damit wartet, bis nichts mehr gedrückt ist. Mehrere Aufrufe werden zu einem.
export const calm = (draw) => () => {
  if (isPressing()) waiting.add(draw);
  else draw();
};
