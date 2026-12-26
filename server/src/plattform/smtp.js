// Eine Mail über SMTP verschicken (RFC 5321), mit dem Postfach zur eigenen Domain. Immer verschlüsselt ab der ersten Zeile, darum Port 465.
// Das Gespräch besteht aus acht Zeilen. Ein fremdes Paket dafür wäre grösser als der ganze Baustein.

const encoder = new TextEncoder();
const PATIENCE = 20_000; // Millisekunden für das ganze Gespräch
const LONGEST = 64_000; // Zeichen, die ein Server antworten darf

const base64 = (bytes) => btoa(String.fromCharCode(...bytes));

/** Betreff mit Umlauten in der Schreibweise, die alle Programme verstehen (RFC 2047). Jede Zeile hat höchstens 76 Zeichen, und nie wird eines getrennt. */
export function encodedSubject(text) {
  if (/^[\x20-\x7e]*$/.test(text)) return text;
  const pieces = [[]];
  for (const sign of text) {
    const bytes = encoder.encode(sign);
    if (pieces.at(-1).length + bytes.length > 39) pieces.push([]);
    pieces.at(-1).push(...bytes);
  }
  return pieces.map((bytes) => `=?UTF-8?B?${base64(bytes)}?=`).join("\r\n ");
}

/** Text in «quoted-printable» (RFC 2045): Zeilen bis 76 Zeichen, alles ausser einfachen Zeichen als «=C3=A4». */
export function quotedPrintable(text) {
  const line = (content) => {
    const bytes = encoder.encode(content);
    let [result, width] = ["", 0];
    bytes.forEach((byte, index) => {
      const plain = (byte > 32 && byte < 127 && byte !== 61) || (byte === 32 && index < bytes.length - 1);
      const piece = plain ? String.fromCharCode(byte) : `=${byte.toString(16).toUpperCase().padStart(2, "0")}`;
      if (width + piece.length > 75) [result, width] = [`${result}=\r\n`, 0];
      result += piece;
      width += piece.length;
    });
    return result;
  };
  return text.split(/\r?\n/).map(line).join("\r\n");
}

/** Die ganze Mail als Text. Reiner Text, kein Bild, keine Zählung. */
export function composeMail({ from, to, subject, text, id, at }) {
  return [
    `From: OpenAHV <${from}>`,
    `To: <${to}>`,
    `Subject: ${encodedSubject(subject)}`,
    `Date: ${new Date(at).toUTCString().replace("GMT", "+0000")}`,
    `Message-ID: <${id}@${from.split("@")[1]}>`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: quoted-printable",
    "Auto-Submitted: auto-generated",
    "",
    quotedPrintable(text),
  ].join("\r\n");
}

/**
 * @param {(address: { hostname: string, port: number }, options: { secureTransport: "on" | "off" }) => { readable: ReadableStream, writable: WritableStream, close: () => Promise<void> }} connect
 *   wie in cloudflare:sockets
 * @param {{ host: string, port: number, account: string, password: string }} mailbox
 * @param {{ to: string, message: string }} mail Scheitert es, sagt `onItsWay` am Fehler, ob sie trotzdem ankommen kann
 */
export async function sendOverSmtp(connect, { host, port, account, password }, { to, message }) {
  // Ein Zeilenwechsel in einer Adresse wäre ein eigener Befehl an den Mailserver.
  for (const address of [account, to]) if (!/^[^\s<>\p{Cc}]+@[^\s<>\p{Cc}]+$/u.test(address)) throw new TypeError("Keine gültige Mail-Adresse");
  const socket = connect({ hostname: host, port }, { secureTransport: host === "localhost" ? "off" : "on" });
  const [reader, writer] = [socket.readable.getReader(), socket.writable.getWriter()];
  const decoder = new TextDecoder();
  let received = "";
  let onItsWay = false; // Ab dem Text kann die Mail ankommen, auch wenn die Bestätigung ausbleibt. Das muss wissen, wer sie verschickt

  // Eine Antwort endet mit der ersten Zeile, die nach der Zahl ein Leerzeichen hat: «250-…», «250-…», «250 …»
  async function expect(status, step) {
    for (;;) {
      const [whole, code] = /^(?:\d{3}-.*\r?\n)*(\d{3})(?: .*)?\r?\n/.exec(received) ?? [];
      if (whole) {
        received = received.slice(whole.length);
        if (code !== status) {
          onItsWay = false;
          throw new Error(`Mailserver, ${step}: ${whole.trim().slice(0, 200)}`);
        }
        return;
      }
      const { value, done } = await reader.read();
      if (done || received.length > LONGEST) throw new Error(`Mailserver, ${step}: Verbindung abgebrochen`);
      received += decoder.decode(value, { stream: true });
    }
  }
  const say = async (line, status, step) => {
    await writer.write(encoder.encode(`${line}\r\n`));
    await expect(status, step);
  };
  async function talk() {
    await expect("220", "Begrüssung");
    await say(`EHLO ${account.split("@")[1]}`, "250", "Vorstellen");
    await say(`AUTH PLAIN ${base64(encoder.encode(`\0${account}\0${password}`))}`, "235", "Anmelden");
    await say(`MAIL FROM:<${account}>`, "250", "Absender");
    await say(`RCPT TO:<${to}>`, "250", "Empfänger");
    await say("DATA", "354", "Beginn");
    onItsWay = true;
    await say(`${message.replace(/^\./gm, "..")}\r\n.`, "250", "Text"); // Ein Punkt allein auf einer Zeile hiesse «Ende»
    await writer.write(encoder.encode("QUIT\r\n")).catch(() => {});
  }

  let timer;
  const tooLong = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("Mailserver: keine Antwort")), PATIENCE);
  });
  try {
    await Promise.race([talk(), tooLong]);
  } catch (error) {
    throw Object.assign(error, { onItsWay });
  } finally {
    clearTimeout(timer);
    await Promise.resolve(socket.close()).catch(() => {});
  }
}
