// Cinderquill Duel card pool: four suits of the burning library.
// Ember strikes fast, Tide draws and heals, Thorn guards, Star shines late.
export const SUITS = {
  ember: { name: "Ember", color: "#ff7a45", dark: "#7a2d16", glyph: "flame" },
  tide: { name: "Tide", color: "#4fc3e8", dark: "#164e63", glyph: "drop" },
  thorn: { name: "Thorn", color: "#7ed957", dark: "#2c5a1e", glyph: "leaf" },
  star: { name: "Star", color: "#ffd166", dark: "#7a5a12", glyph: "star" },
};

// cost, power, health, ability: spark = 2 damage to the rival,
// mend = heal 3, draw = draw a card, guard = must be attacked first,
// swift = may attack the turn it is played.
export const CARD_POOL = [
  { id: "spark-imp", name: "Spark Imp", suit: "ember", cost: 1, power: 2, health: 1, ability: "swift", text: "Swift." },
  { id: "cinder-fox", name: "Cinder Fox", suit: "ember", cost: 2, power: 3, health: 2, ability: "spark", text: "Spark: 2 dmg." },
  { id: "ash-knight", name: "Ash Knight", suit: "ember", cost: 3, power: 4, health: 3, ability: "", text: "Oathbound." },
  { id: "pyre-drake", name: "Pyre Drake", suit: "ember", cost: 5, power: 6, health: 5, ability: "spark", text: "Spark: 2 dmg." },
  { id: "ink-sprite", name: "Ink Sprite", suit: "tide", cost: 1, power: 1, health: 2, ability: "draw", text: "Draw a card." },
  { id: "tide-scribe", name: "Tide Scribe", suit: "tide", cost: 2, power: 2, health: 3, ability: "mend", text: "Mend: heal 3." },
  { id: "glass-eel", name: "Glass Eel", suit: "tide", cost: 3, power: 3, health: 4, ability: "draw", text: "Draw a card." },
  { id: "drowned-oracle", name: "Drowned Oracle", suit: "tide", cost: 4, power: 4, health: 5, ability: "mend", text: "Mend: heal 3." },
  { id: "bramble-pup", name: "Bramble Pup", suit: "thorn", cost: 1, power: 1, health: 3, ability: "guard", text: "Guard." },
  { id: "thorn-warden", name: "Thorn Warden", suit: "thorn", cost: 3, power: 2, health: 6, ability: "guard", text: "Guard." },
  { id: "moss-golem", name: "Moss Golem", suit: "thorn", cost: 4, power: 4, health: 7, ability: "guard", text: "Guard." },
  { id: "elder-yew", name: "Elder Yew", suit: "thorn", cost: 5, power: 5, health: 8, ability: "mend", text: "Mend: heal 3." },
  { id: "paper-comet", name: "Paper Comet", suit: "star", cost: 2, power: 3, health: 2, ability: "swift", text: "Swift." },
  { id: "star-cartographer", name: "Star Cartographer", suit: "star", cost: 3, power: 3, health: 3, ability: "draw", text: "Draw a card." },
  { id: "gilded-owl", name: "Gilded Owl", suit: "star", cost: 4, power: 5, health: 4, ability: "swift", text: "Swift." },
  { id: "last-librarian", name: "The Last Librarian", suit: "star", cost: 6, power: 7, health: 7, ability: "draw", text: "Draw a card." },
];

export function buildDeck(rng) {
  const deck = [];
  for (const card of CARD_POOL) deck.push({ ...card }, { ...card });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function cardById(id) {
  return { ...CARD_POOL.find((c) => c.id === id) };
}
