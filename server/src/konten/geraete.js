// Angemeldete Geräte, Ereignisse im eigenen Konto und gesehene Hinweise.

import { noCookie } from "../kern/sitzung.js";
import { clock, db } from "../plattform/index.js";
import { reply } from "../rahmen/antwort.js";
import { noticesOf } from "../rahmen/bausteine.js";
import { ApiError } from "../rahmen/fehler.js";
import { event } from "./ereignisse.js";
import { noticeKey } from "./stand.js";

const PAGE = 50;

export const routes = {
  async listSessions({ member }) {
    const items = await db.all(
      `SELECT id, coalesce(userAgent, '') AS device, createdAt AS since, id = ?1 AS current FROM auth_session
       WHERE userId = ?2 AND factorAt IS NOT NULL AND expiresAt > ?3 ORDER BY current DESC, updatedAt DESC LIMIT ?4`,
      member.session,
      member.id,
      clock.now(),
      PAGE,
    );
    return { items: items.map((item) => ({ ...item, current: item.current === 1 })), next: null };
  },

  async endSession({ path: { id }, member }) {
    const [row] = await db.all("DELETE FROM auth_session WHERE id = ? AND userId = ? RETURNING userAgent AS device", id, member.id);
    if (!row) throw new ApiError("not_found");
    await db.batch([event(member.id, "sessions_ended", row.device)]);
    return reply(204, null, { cookies: id === member.session ? [noCookie()] : [] });
  },

  async listSecurityEvents({ query: { cursor = null }, member }) {
    if (cursor !== null && !/^\d{1,15}$/.test(cursor)) throw new ApiError("invalid", { field: "cursor" });
    const rows = await db.all(
      "SELECT id, kind, at, device FROM security_event WHERE member_id = ? AND (? IS NULL OR id < ?) ORDER BY id DESC LIMIT ?",
      member.id,
      cursor === null ? null : Number(cursor),
      cursor === null ? null : Number(cursor),
      PAGE + 1,
    );
    const items = rows.slice(0, PAGE);
    return { items: items.map(({ kind, at, device }) => ({ kind, at, device })), next: rows.length > PAGE ? String(items.at(-1).id) : null };
  },

  /** Merkt sich nur Hinweise, die es gerade gibt. So wächst die Liste nie. */
  async seeNotices({ body, member }) {
    const known = JSON.parse(await db.value("SELECT notice_seen FROM member WHERE id = ?", member.id));
    const now = new Set(body.seen.map(noticeKey));
    const keys = (await noticesOf(member.id)).map(noticeKey).filter((key) => known[key] || now.has(key));
    await db.run("UPDATE member SET notice_seen = ? WHERE id = ?", JSON.stringify(Object.fromEntries(keys.map((key) => [key, 1]))), member.id);
  },
};
