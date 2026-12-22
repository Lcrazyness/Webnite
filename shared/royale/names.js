// Made-up bot names. They never pose as real players: the game says who is a bot.
const A = ['Salty', 'Brass', 'Foggy', 'Lucky', 'Rusty', 'Copper', 'Stormy', 'Quiet', 'Tidal', 'Grim', 'Sunny', 'Wobbly', 'Neon', 'Turbo', 'Mossy', 'Velvet', 'Cosmic', 'Pickled', 'Noble', 'Feral'];
const B = ['Gull', 'Anchor', 'Barnacle', 'Otter', 'Lantern', 'Kraken', 'Pelican', 'Rivet', 'Walrus', 'Compass', 'Heron', 'Bosun', 'Limpet', 'Cutlass', 'Marlin', 'Puffin', 'Trawler', 'Eel', 'Skipper', 'Conch'];
export function names(count, random) {
  const all = A.flatMap((a) => B.map((b) => a + b));
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  return all.slice(0, count).map((n, i) => (i % 3 ? n : n + Math.floor(random() * 90 + 10)));
}
