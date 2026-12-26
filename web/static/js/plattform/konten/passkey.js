// Passkeys im Browser: Der Server schickt und bekommt JSON, der Browser will Bytes. Beides steht im Standard WebAuthn, hier wird nur umgerechnet.
//
//   if (canPasskey()) …
//   await call("POST", "/session/passkey", { response: await showPasskey(), own_device: true });
//   await call("POST", "/account/factors/passkey", { name: "", response: await makePasskey() });
//
// Bricht die Person ab, wirft beides einen PasskeyError. Den Satz dazu gibt es unter «passkey.<reason>» in konten.yaml.

import { call, isPreview } from "../api.js";

export class PasskeyError extends Error {
  /** @param {"cancelled" | "known" | "impossible"} reason known: Dieses Gerät ist schon eingerichtet */
  constructor(reason) {
    super(reason);
    this.name = "PasskeyError";
    this.reason = reason;
  }
}

/** Kann dieser Browser das? In der Vorschau tut die Seite so, als hätte das Gerät gefragt. */
export const canPasskey = () => isPreview() || typeof globalThis.PublicKeyCredential === "function";

const toBytes = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (sign) => sign.charCodeAt(0));
const toText = (buffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const withBytes = (list) => (list ?? []).map((entry) => ({ ...entry, id: toBytes(entry.id) }));

const REASONS = { NotAllowedError: "cancelled", AbortError: "cancelled", InvalidStateError: "known" };
async function askDevice(run) {
  let credential;
  try {
    credential = await run();
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
    throw new PasskeyError(REASONS[error.name] ?? "impossible");
  }
  if (!credential) throw new PasskeyError("cancelled");
  const { id, rawId, type, response, authenticatorAttachment } = credential;
  const fields = ["clientDataJSON", "attestationObject", "authenticatorData", "signature", "userHandle"];
  return {
    id,
    rawId: toText(rawId),
    type,
    authenticatorAttachment: authenticatorAttachment ?? undefined,
    clientExtensionResults: credential.getClientExtensionResults(),
    response: {
      ...Object.fromEntries(fields.filter((name) => response[name]).map((name) => [name, toText(response[name])])),
      ...(response.getTransports ? { transports: response.getTransports() } : {}),
    },
  };
}

/** Richtet auf diesem Gerät einen Passkey ein. Das Gerät fragt nach Fingerabdruck, Gesicht oder PIN. */
export async function makePasskey() {
  const options = await call("POST", "/account/factors/passkey/start");
  if (isPreview()) return { preview: true };
  const publicKey = {
    ...options,
    challenge: toBytes(options.challenge),
    user: { ...options.user, id: toBytes(options.user.id) },
    excludeCredentials: withBytes(options.excludeCredentials),
  };
  return askDevice(() => navigator.credentials.create({ publicKey }));
}

/** Zeigt einen Passkey, zum Anmelden oder als frischer Nachweis. */
export async function showPasskey() {
  const options = await call("POST", "/session/passkey/start");
  if (isPreview()) return { preview: true };
  const publicKey = { ...options, challenge: toBytes(options.challenge), allowCredentials: withBytes(options.allowCredentials) };
  return askDevice(() => navigator.credentials.get({ publicKey }));
}
