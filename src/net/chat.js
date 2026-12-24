// What players may say to each other. Friends in a room can type. Strangers found by the search only get ready-made lines and emotes.
import { itemOf } from '../../shared/rules/profile.js';

export const PHRASES = ['Hello!', 'Good luck!', 'Nice shot!', 'Good game!', 'Help me!', 'Wait', 'Go go go!', 'Oops', 'Thanks!', 'One more?'];
export const LONGEST = 120, KEEP = 60;
const MANY = 6, WITHIN = 5000;

/** Printable, one line, no invisible or direction-changing characters. */
// eslint-disable-next-line no-control-regex
export const plain = (v, most) => String(v ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, most);

/** @returns {null | {text: string} | {emote: string}} what may be shown of something another player sent */
export function cleanSaying(d, stranger) {
  if (Number.isInteger(d?.phrase) && PHRASES[d.phrase]) return { text: PHRASES[d.phrase] };
  if (typeof d?.emote === 'string' && itemOf(d.emote)?.type === 'emote') return { emote: d.emote };
  const text = stranger || typeof d?.text !== 'string' ? '' : plain(d.text, LONGEST);
  return text ? { text } : null;
}

/** A few at once is fine, a flood is not. */
export class Pace {
  constructor() { this.times = []; }
  ok(now = performance.now()) { this.times = this.times.filter((t) => now - t < WITHIN); if (this.times.length >= MANY) return false; this.times.push(now); return true; }
}
