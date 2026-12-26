// Nachgestellt: die Merkliste. Gehört dem Baustein «grafiken» (132).

export function seed(state) {
  state.shelves = { "beispiel-g": ["vorschlag:K7M2QX"] };
}

export const handlers = {
  getShelf: ({ state, member }) => ({ items: state.shelves[member.id] ?? [] }),
  saveShelf({ state, member, body }) {
    state.shelves[member.id] = [...new Set(body.items)];
  },
};
