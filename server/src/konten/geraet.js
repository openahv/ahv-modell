// «Firefox auf Windows»: das Gerät in Worten, wie es in der Liste der Anmeldungen steht. Mehr merkt sich der Server vom Browser nicht.

const BROWSERS = [
  [/\bEdgA?(?:iOS)?\//, "Edge"],
  [/\bOPR\/|\bOPiOS\//, "Opera"],
  [/\bSamsungBrowser\//, "Samsung Internet"],
  [/\bFirefox\/|\bFxiOS\//, "Firefox"],
  [/\bCriOS\/|\bChrome\//, "Chrome"],
  [/\bSafari\//, "Safari"],
];
const SYSTEMS = [
  [/\biPhone\b/, "iPhone"],
  [/\biPad\b/, "iPad"],
  [/\bAndroid\b/, "Android"],
  [/\bWindows NT\b/, "Windows"],
  [/\bCrOS\b/, "ChromeOS"],
  [/\bMac OS X\b/, "Mac"],
  [/\bLinux\b/, "Linux"],
];
const first = (list, text) => list.find(([pattern]) => pattern.test(text))?.[1];

/** @param {string | null} userAgent Kopfzeile User-Agent */
export function deviceOf(userAgent) {
  const text = String(userAgent ?? "");
  const [browser, system] = [first(BROWSERS, text), first(SYSTEMS, text)];
  return browser && system ? `${browser} auf ${system}` : (browser ?? system ?? "Unbekannter Browser");
}
