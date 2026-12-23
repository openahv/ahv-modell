// Was ein Baustein zurückgeben kann.
//
//   return { items: [] };                                Inhalt, Status aus der Schnittstelle (200, 201 …)
//   return;                                              kein Inhalt, 204
//   return reply(409, document);                         anderer Status, der in der Schnittstelle steht
//   return reply(200, session, { cookies: ["…"] });      mit Cookie, nur «konten»
//   return events(source);                               Strom von Ereignissen, nur «chat»

class Reply {
  constructor(status, body, headers, cookies) {
    Object.assign(this, { status, body, headers, cookies });
  }
}

class Events {
  constructor(source) {
    this.source = source;
  }
}

export const reply = (status, body = null, { headers = {}, cookies = [] } = {}) => new Reply(status, body, headers, cookies);

/** @param {AsyncIterable<object>} source ein Ereignis nach dem anderen, Form ChatEvent */
export const events = (source) => new Events(source);

export const isReply = (value) => value instanceof Reply;
export const isEvents = (value) => value instanceof Events;
