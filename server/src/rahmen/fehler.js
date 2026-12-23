// Fehler, die eine Antwort werden. Jeder Baustein wirft dasselbe, und die Seite macht aus dem Wort einen Satz.
//
//   throw new ApiError("not_found");
//   throw new ApiError("invalid", { field: "title" });
//   throw new ApiError("too_many", { retryAfter: 3600 });

import { STATUS } from "./aufrufe.js";

export class ApiError extends Error {
  /**
   * @param {keyof typeof STATUS} code Wort aus der Schnittstelle (Schema Error)
   * @param {{ field?: string | null, retryAfter?: number | null, task?: string | null, headers?: Record<string, string> }} [more]
   */
  constructor(code, { field = null, retryAfter = null, task = null, headers = {} } = {}) {
    super(field ? `${code} (${field})` : code);
    if (!(code in STATUS)) throw new TypeError(`Dieses Wort gibt es in der Schnittstelle nicht: ${code}`);
    this.name = "ApiError";
    this.code = code;
    this.status = STATUS[code];
    this.field = field;
    this.retryAfter = retryAfter;
    this.task = task;
    this.headers = headers;
  }

  body() {
    return { error: { code: this.code, field: this.field, retry_after: this.retryAfter, task: this.task } };
  }
}
