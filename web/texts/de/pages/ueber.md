---
title: Über OpenAHV
description: Wer OpenAHV herausgibt, wie das Modell gebaut und geprüft ist, unter welchen Lizenzen es steht und wie die Webseite mit Daten umgeht.
script: seite
begriffe: ja
abschnitte: zu
---

# Über OpenAHV

@offen <p class="vorspann">OpenAHV ist ein offenes, prüfbares Modell der AHV-Finanzen von [[j base_year]] bis [[j last_year]]. Jede Zahl lässt sich bis zu ihrer Quelle zurückverfolgen, jede Annahme ist begründet und veränderbar, und der ganze Code ist öffentlich.</p>
@zu <p class="vorspann">OpenAHV ist ein offenes, prüfbares Modell der AHV-Finanzen von [[j base_year]] bis [[j last_year]]. Jede Zahl lässt sich bis zu ihrer Quelle zurückverfolgen, jede Annahme ist begründet und veränderbar, und der Quellcode wird mit der Veröffentlichung des Repos offengelegt.</p>

@mit <ul class="kacheln">
@mit <li class="kachel"><p class="p-tile-title">Unabhängig</p><p>Keine Bindung an eine Partei, einen Verband oder eine Firma. Keine Seite der Bundesverwaltung. Niemand kann einen besseren Platz für einen Vorschlag kaufen.</p></li>
@mit <li class="kachel"><p class="p-tile-title">Was wir nicht tun</p><p>Wir empfehlen keinen Vorschlag, vergeben keine Noten und zeigen keine Rangliste. Wir beraten niemanden zur eigenen Rente.</p></li>
@mit <li class="kachel"><p class="p-tile-title">Wie wir arbeiten</p><p>Das Modell und die Seite entstehen mit Hilfe von KI. Ein Mensch entscheidet, was erscheint. Meldungen liest immer ein Mensch.</p></li>
@mit </ul>

## Herausgeber und Kontakt

Herausgeberin ist die Organisation OpenAHV auf GitHub: ein unabhängiges Projekt ohne Bindung an eine Partei, einen Verband oder eine Firma ([[d G-1.3]]). OpenAHV ist keine Stelle der Bundesverwaltung und diese Seite keine amtliche Seite.

@mit Wer verantwortlich ist und wie man uns erreicht, steht im [Impressum](/impressum). Etwas stimmt nicht, fehlt oder gefällt? Oben rechts unter «Hilfe» geht das ohne Konto, auf jeder Seite.

@offen Das Projekt nimmt <a href="[[u contact_url]]" rel="noopener">Fragen, Fehlermeldungen und Einwände über GitHub</a> entgegen. So ist jede Frage mit ihrer Antwort öffentlich nachlesbar. Der Code, die Parameter, die Daten und alle Entscheide liegen im Repo <a href="[[u repo_url]]" rel="noopener">[[u repo_url]]</a>.
@zu Das Projekt nimmt Fragen, Fehlermeldungen und Einwände über GitHub entgegen, sobald das Repo öffentlich ist. So ist jede Frage mit ihrer Antwort öffentlich nachlesbar. Der Quellcode wird mit der Veröffentlichung des Repos offengelegt, ebenso die Parameter, die Daten und alle Entscheide.

@mit ## Wer bezahlt das?
@mit [[u finanzierung]]

## Was OpenAHV ist und was nicht

- **Ein Rechenmodell der geltenden Ordnung.** Es rechnet Bevölkerung, Erwerb und Beiträge, Renten und den Fonds Jahr für Jahr, nach dem Recht der Finanzperspektiven des BSV vom 2.7.2026 ([[d L-1.2]]).
- **Keine amtliche Rechnung.** Die amtlichen Zahlen veröffentlichen das BSV und das BFS. OpenAHV baut auf ihren Daten auf und zeigt offen, wo es abweicht ([Grenzen und Prüfung](grenzen.html)).
- **Keine Empfehlung.** Die Seite sagt nicht, welche Reform richtig ist. Sie zeigt, was die Annahmen bewirken, auf der Seite der Einnahmen wie der Ausgaben.
- **Kein Rentenrechner.** Wie hoch Ihre eigene Rente wird, sagt Ihnen Ihre Ausgleichskasse.

## Warum nicht einfach der Code des BSV?

Das BSV hat Methodenbeschrieb und Code seines Basismodells der AHV-Ausgaben veröffentlicht. OpenAHV übernimmt daraus begründete Rechenregeln, rechnet aber mit einem eigenen Rechenweg: Der Code des BSV rechnet nur die Ausgaben bis 2040, einige Teile kommen darin als fertige Zahlenreihen, und das Paket nennt keine Erlaubnis zur Weitergabe. Vor allem prüft ein eigener Rechenweg die amtliche Projektion unabhängig, statt ihre allfälligen Fehler zu übernehmen ([[d G-3.7]]).

## Mit KI gebaut, von KI geprüft

OpenAHV ist mit der KI Claude gebaut. Jede Änderung braucht bestandene Tests und die Freigabe durch einen Menschen, bevor sie ins Modell kommt ([[d G-4.1]]). Die wichtigsten Änderungen prüft zudem ein anderes KI-Modell als beim Bau, nicht jede ([[d G-4.2]]). Diese Freigabe ersetzt keine fachliche Prüfung: Im Einzelnen geprüft haben den Code bisher nur KI-Modelle. Wo es für eine Frage keine amtliche Zahl gibt, hat die KI eine Annahme nach Forschung und Fachpraxis festgelegt und im Entscheidkatalog begründet; solche Werte sind als «Annahme, festgelegt von der KI (Claude)» bezeichnet ([[d Q-2.9]]).

**Bisher nur von KI geprüft; eine Prüfung durch Fachleute steht aus.** Was geprüft ist und wo das Modell seine Ziele verfehlt, steht unter [Grenzen und Prüfung](grenzen.html#pruefung).

<h2 id="lizenz">Lizenzen und Zitieren</h2>

- **Code:** AGPL-3.0-or-later. Wer eine veränderte Fassung öffentlich betreibt, auch als Webseite, muss deren Code offenlegen (<a href="[[u license_code_url]]" rel="noopener">Lizenztext der AGPL</a>).
- **Texte, Grafiken und aufbereitete Daten:** CC BY 4.0. Sie dürfen mit Quellenangabe weiterverwendet werden, zum Beispiel «Quelle: OpenAHV, Version [[s version]], Datenstand [[s sources_until]]» (<a href="[[u license_docs_url]]" rel="noopener">Lizenztext von CC BY 4.0</a>).
- **Rohdaten:** Sie behalten die Nutzungsbedingungen ihrer Quelle; diese stehen bei jeder Quelle im [Quellenverzeichnis](annahmen.html#quellen).
- **Name:** Veränderte Fassungen dürfen nicht unter dem Namen OpenAHV auftreten ([[d G-1.1]], [[d G-1.2]]).

Wer eine Zahl zitiert, nennt die Version und den Datenstand (im Fuss jeder Seite: «Quellen abgerufen bis»); dort steht auch der Stand des Codes ([[d G-1.7]]).

<h2 id="datenschutz">Datenschutz</h2>

@ohne - Die Seite setzt **keine Cookies** und verwendet **keine Tracker** und keine Besucherzählung.
@mit - **Ohne Konto** setzt die Seite **keine Cookies**. Tracker und eine Besucherzählung gibt es auch mit Konto nicht.
@mit - Was die Seite über Personen mit einem Konto speichert und was mit einer Frage an die KI geschieht, steht unter [Datenschutz](/datenschutz). <!--wenn datenschutz-->
- Sie lädt **nichts von fremden Servern**: keine Schriften, keine Skripte, keine Bilder. Eine Sicherheitsregel in jeder Seite (Content Security Policy) verbietet dem Browser, etwas von anderen Adressen zu laden.
@ohne - Der Rechner läuft **in Ihrem Browser**. Ihre Reglerwerte werden nicht gesendet. Sie stehen in der Adresse der Seite, damit Sie eine Einstellung als Link weitergeben können.
@mit - Der Rechner läuft **in Ihrem Browser**. Beim Rechnen wird nichts gesendet. Ihre Einstellung steht in der Adresse der Seite, damit Sie sie als Link weitergeben können. Mitgeschickt wird sie nur, wenn Sie etwas im Konto speichern, einen Vorschlag einreichen oder eine Frage an die KI senden.
@ohne - Varianten, die Sie speichern, und Ihr letzter Stand liegen **nur auf Ihrem Gerät**, im Speicher Ihres Browsers. Niemand sonst sieht sie. Sie verschwinden, wenn Sie die Variante löschen oder die Daten dieser Webseite im Browser löschen.
@mit - Ohne Konto liegen Varianten, die Sie speichern, und Ihr letzter Stand **nur auf Ihrem Gerät**, im Speicher Ihres Browsers. Niemand sonst sieht sie. Sie verschwinden, wenn Sie die Variante löschen oder die Daten dieser Webseite im Browser löschen.
- Wie jeder Webserver sieht der Server, der diese Dateien ausliefert, die technischen Angaben eines Abrufs (zum Beispiel die IP-Adresse). Was er davon aufbewahrt, hängt vom Betreiber des Servers ab.
@offen - Links zu den Quellen führen auf die Seiten der Herausgeber, Links zum Code auf GitHub. Dort gelten deren Regeln.
@zu - Links zu den Quellen führen auf die Seiten der Herausgeber. Dort gelten deren Regeln.

<h2 id="technik">Wie die Seite rechnet</h2>

Die Seite hat keine eigenen Formeln ([[d G-3.1]], [[d G-3.6]]):

1. **Veröffentlichte Läufe.** Beim Bau der Seite rechnet das Modell die drei Szenarien und [[n scenario_files]] zusätzliche Parametersätze. Die Seite zeigt diese Zahlen; ein Test stellt sicher, dass sie Bit für Bit die Zahlen des Modells sind. Auch fast alle Ergebnisse und Werte der Parameter in den Texten setzt der Bau aus dem Modell ein. Von Hand stehen nur ein paar gerundete Zahlen und Jahre, die sagen, welcher Wert gemeint ist, oder die ein Gesetz oder ein Entscheid nennt.
2. **Rechner.** Für eigene Annahmen lädt der Browser den unveränderten Python-Code des Modells und rechnet damit selbst, mit der Laufzeit Pyodide (Python als WebAssembly, Version [[s runtime]]). Ein Selbsttest vergleicht nach dem Start den Basisfall mit den veröffentlichten Zahlen.
@offen 3. **Nachrechnen ohne diese Seite.** Wer das Repo lädt, erhält dieselben Zahlen mit `uv run ahv run`. Jede Jahrestabelle steht zudem als CSV-Datei bereit, mit allen Zwischengrössen.
@zu 3. **Nachrechnen ohne diese Seite.** Wer das Repo lädt, sobald es öffentlich ist, erhält dieselben Zahlen mit `uv run ahv run`. Jede Jahrestabelle steht zudem als CSV-Datei bereit, mit allen Zwischengrössen.

Die Rechnung im Browser trifft die veröffentlichten Zahlen auf mindestens neun Stellen genau, aber nicht immer bis zur letzten Stelle, weil die Laufzeit im Browser andere Fassungen der Rechenbibliotheken enthält als das Repo. Massgebend sind die Zahlen aus dem Repo.

## Barrierefreiheit

Die Seite ist mit der Tastatur bedienbar; jede Grafik hat eine Zusammenfassung und dieselben Zahlen als Tabelle, und keine Aussage hängt allein an einer Farbe. Mit Bildschirmlesern und mit Personen ohne Vorwissen ist sie noch nicht getestet.
@mit Stossen Sie auf eine Hürde, melden Sie es unter «Hilfe», ohne Konto.
@offen <a href="[[u contact_url]]" rel="noopener">Hinweise auf Hürden über GitHub</a> sind willkommen.
@zu Hinweise auf Hürden über GitHub, sobald das Repo öffentlich ist, sind willkommen.

## Mitmachen

Neues hinzufügen und Bestehendes überprüfen ist ausdrücklich erwünscht, auch durch Fachleute von aussen. Jede Änderung kommt als Vorschlag mit Prüfung ins Repo und ist dort nachvollziehbar ([[d G-1.8]]).
