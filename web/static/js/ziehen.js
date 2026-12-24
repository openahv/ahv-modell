// Anfassen und Ziehen in einem Diagramm, mit Maus oder Finger. Diese Datei zeichnet nichts, darum lässt sie sich mit node prüfen
// (tests/test_web_ziehen.py).

// So nah an einem Punkt, in Bildpunkten, fasst man ihn an. Ein Finger trifft selten genau.
export const reachOf = (pointerType) => (pointerType === "mouse" ? 9 : 24);

// Der nächste Punkt in Reichweite oder undefined. handles: [{ at: [x, y], … }]
export function nearest(handles, [px, py], reach) {
  const away = ({ at: [x, y] }) => Math.hypot(x - px, y - py);
  return handles.filter((one) => away(one) <= reach).sort((a, b) => away(a) - away(b))[0];
}

// Folgt dem Zeiger, der «start» ausgelöst hat: move bei jeder seiner Bewegungen, done genau einmal, wenn er loslässt oder der Browser
// abbricht. Ein zweiter Finger zählt nicht mit.
export function dragFrom(start, move, done, page = globalThis) {
  const mine = (event) => event.pointerId === start.pointerId;
  const step = (event) => mine(event) && move(event);
  const end = (event) => {
    if (!mine(event)) return;
    page.removeEventListener("pointermove", step);
    for (const name of ["pointerup", "pointercancel"]) page.removeEventListener(name, end);
    done();
  };
  page.addEventListener("pointermove", step);
  for (const name of ["pointerup", "pointercancel"]) page.addEventListener(name, end);
}
