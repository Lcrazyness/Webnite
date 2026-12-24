// Small helpers for building pages in code, and the icon set (drawn for this game).
export const $ = (id) => document.getElementById(id);

/** h('button#go.big', { onclick }, 'Text', child) */
export function h(spec, props, ...children) {
  if (props instanceof Node || typeof props === 'string' || typeof props === 'number' || Array.isArray(props)) { children.unshift(props); props = null; }
  const [start, ...classes] = spec.split('.'), [tag, id] = start.split('#'), el = document.createElement(tag || 'div');
  if (id) el.id = id;
  if (classes.length) el.className = classes.join(' ');
  if (tag === 'button') el.type = 'button';
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'style') for (const s in v) el.style.setProperty(s, v[s]); else if (k === 'html') el.innerHTML = v; else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v; else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(3).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

/** One figure, moved and scaled, for the mode icons. */
const figure = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><circle cx="0" cy="-6.200" r="3.900"/><path d="M-6.800 8.500v-3.500c0-4.200 2.800-6.600 6.800-6.600s6.800 2.400 6.800 6.600v3.500z"/></g>`;
const SWORDS = '<path d="M2 2l5 1 9.500 9.500 2.200-2.200 2 2-2.500 2.600 3.600 3.700-2.900 2.900-3.700-3.600-2.600 2.500-2-2 2.200-2.200L3 6.700z"/><path d="M22 2l-5 1-3.400 3.400 3.700 3.700L21 6.700zM10.200 13.200L6.500 9.500 5.700 13.700l-2.400-2.400-2 2 2.500 2.600-2.700 2.800 2.900 2.900 2.800-2.700 2.600 2.500 2-2-2.300-2.300z" opacity=".75"/>';
const P = {
  solo: figure(12, 13, 1.1), duos: figure(7.300, 13, 0.82) + figure(16.700, 13, 0.82), trios: figure(5, 14.500, 0.62) + figure(19, 14.500, 0.62) + figure(12, 11.500, 0.8), squads: figure(6.800, 6.800, 0.58) + figure(17.200, 6.800, 0.58) + figure(6.800, 18, 0.58) + figure(17.200, 18, 0.58),
  ranked: '<path d="M6 2h12v2h4v3.500c0 3-2 5-4.800 5.300A6 6 0 0 1 13.500 16v2.500H17V22H7v-3.500h3.500V16a6 6 0 0 1-3.700-3.200C4 12.500 2 10.500 2 7.500V4h4zM4.200 6.200v1.300c0 1.400.7 2.400 1.900 2.800L6 6.200zm15.600 0H18l-.1 4.100c1.200-.4 1.900-1.400 1.900-2.800z"/>',
  casual: SWORDS, rankedDuel: `<g transform="translate(0 5) scale(.79)">${SWORDS}</g><path d="M18 0l1.800 3.700 4.200.6-3 2.900.7 4.100L18 9.400l-3.700 1.900.7-4.100-3-2.900 4.200-.6z"/>`,
  custom: `${figure(4.600, 7, 0.5)}${figure(4.600, 18.500, 0.5)}${figure(19.400, 7, 0.5)}${figure(19.400, 18.500, 0.5)}<path d="M10.300 6.500h3.400v3.800H17v3.400h-3.300v3.800h-3.400v-3.800H7v-3.400h3.300z"/>`,
  onlineRoyale: figure(4.800, 15, 0.62) + figure(12, 15, 0.62) + figure(19.200, 15, 0.62) + '<path d="M12 .8a7 7 0 0 1 5 2.100l-1.500 1.500a5 5 0 0 0-7 0L7 2.900A7 7 0 0 1 12 .8zM12 4.600a3.200 3.200 0 0 1 2.300 1L12 8 9.700 5.600a3.200 3.200 0 0 1 2.300-1z"/>',
  online: figure(5.500, 14, 0.7) + figure(18.500, 14, 0.7) + '<path d="M9.500 4.500L13 1.500v2h4v2.200h-4v2zM14.500 8.500L11 11.500v-2H7V7.300h4v-2z" transform="translate(0 .5)"/>',
  explore: '<path fill-rule="evenodd" d="M12 1.500a3.300 3.300 0 0 1 1.700 6.100V13a5.500 5.500 0 1 1-9.200-4.100L2 6.500h7.500V14l-2.800-2.700A2.500 2.500 0 1 0 10.300 13V7.600A3.300 3.300 0 0 1 12 1.500zm0 2.200a1.100 1.100 0 1 0 0 2.200 1.100 1.100 0 0 0 0-2.200zM15.500 10H22l-3 3 3 3-6.500-.500z"/>',
  person: '<path d="M12 3a4.2 4.2 0 1 1 0 8.4A4.2 4.2 0 0 1 12 3zM3.8 21c0-5 3.6-8 8.2-8s8.2 3 8.2 8z"/>',
  target: '<path d="M12 2.5A9.5 9.5 0 1 0 21.5 12 9.5 9.5 0 0 0 12 2.5zm0 3.2A6.3 6.3 0 1 1 5.7 12 6.3 6.3 0 0 1 12 5.7zm0 3.4A2.9 2.9 0 1 0 14.9 12 2.9 2.9 0 0 0 12 9.1z"/>',
  storm: '<path d="M7 14a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18 6.4 3.9 3.9 0 0 1 17.500 14h-3l2-0-4.500 8 1-5.500H9.500L11 14z"/>',
  clock: '<path d="M12 2.500A9.500 9.500 0 1 0 21.500 12 9.500 9.500 0 0 0 12 2.500zM13.500 6v5.300l3.800 2.300-1.400 2.400L10.700 13V6z"/>',
  heart: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  shield: '<path d="M12 2l8.500 3v6.500c0 5-3.600 8.700-8.500 10.500-4.900-1.800-8.500-5.500-8.500-10.500V5z"/>',
  cog: '<path fill-rule="evenodd" d="M10.200 2h3.600l.6 2.700 2 .8 2.300-1.500 2.500 2.500L19.700 8.900l.8 2 2.500.5v3.500l-2.500.6-.8 2 1.500 2.300-2.500 2.500-2.300-1.500-2 .8-.6 2.400h-3.600l-.6-2.400-2-.8-2.300 1.500-2.500-2.500 1.500-2.300-.8-2L1 14.900v-3.500l2.500-.5.8-2L2.800 6.500 5.300 4l2.300 1.500 2-.8zM12 8.500a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/>',
  star: '<path d="M12 1.800l3.100 6.700 7.300.8-5.400 5 1.500 7.200L12 17.900l-6.500 3.600L7 14.300l-5.400-5 7.300-.8z"/>',
  crown: '<path d="M2 6.500l5 4 5-7.500 5 7.500 5-4-2 13H4z"/>',
  fruit: '<path d="M16.500 1l3 1-.6 3.600c2.600 5.200 1.600 10.400-2 13.700-3.700 3.400-9 4.200-14.100 2.200l-.8-2.600c5.800-.3 10-2.500 12-6.200 1.300-2.500 1.900-5 2-7.500z"/>',
  bolt: '<path d="M14 1.500L4 13.500h6.500L9 22.500l11-13h-7z"/>',
  skull: '<path fill-rule="evenodd" d="M12 2a9 9 0 0 0-9 9c0 3.200 1.600 5.700 4 7.200V22h10v-3.800c2.400-1.500 4-4 4-7.200a9 9 0 0 0-9-9zM8.300 9.500a2.200 2.200 0 1 1 0 4.400 2.200 2.200 0 0 1 0-4.400zm7.400 0a2.200 2.200 0 1 1 0 4.400 2.200 2.200 0 0 1 0-4.400z"/>',
  anchor: '<path fill-rule="evenodd" d="M12 1.500a3.300 3.300 0 0 0-1.600 6.200V9H7v2.800h3.400v7.100C7.500 18.300 5.500 16.400 5.200 14l1.600.9L7 12.500 2.700 10 2 15c.8 4 4.800 7 10 7s9.200-3 10-7l-.7-5L17 12.500l.2 2.400 1.600-.9c-.3 2.400-2.300 4.300-5.200 4.900v-7.100H17V9h-3.400V7.700A3.300 3.300 0 0 0 12 1.500zm0 2.200a1.100 1.100 0 1 1 0 2.300 1.100 1.100 0 0 1 0-2.300z"/>',
  lock: '<path fill-rule="evenodd" d="M7 10V7a5 5 0 0 1 10 0v3h2v11H5V10zm2.500 0h5V7a2.500 2.500 0 0 0-5 0z"/>',
  check: '<path d="M9.300 19.500L2.500 12.700l2.700-2.700 4.100 4.100L18.800 4.600l2.700 2.700z"/>',
  shirt: '<path d="M8 3L2 6.500l2 5 2.500-1V21h11V10.500l2.500 1 2-5L16 3a4 4 0 0 1-8 0z"/>',
  plus: '<path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z"/>',
  wall: '<path fill-rule="evenodd" d="M2.500 4h19v16h-19zM4.500 6v3h6V6zm8 0v3h7V6zm-8 5v3h9v-3zm11 0v3h4v-3zm-11 5v2h4v-2zm6 0v2h9v-2z"/>', ramp: '<path d="M2 20L20 4h2v16z"/>', floor: '<path d="M7 7h13.500L17 17.500H1.500z"/>', roof: '<path d="M12 4l10.500 14h-21z"/>',
  pause: '<path d="M5 3h5v18H5zM14 3h5v18h-5z"/>',
  up: '<path d="M12 3l9 10h-5.500v8h-7v-8H3z"/>', down: '<path d="M12 21l9-10h-5.500V3h-7v8H3z"/>', sprint: '<path d="M12 3l8 8h-5l5 9h-5l-3-6-3 6H4l5-9H4z"/>',
  bullet: '<path d="M8 21h8v-3H8zM8 16h8V9c0-3-2-5.500-4-7-2 1.500-4 4-4 7z"/>',
  scope: '<path fill-rule="evenodd" d="M10.800 1.500h2.400v2.700a8 8 0 0 1 6.600 6.600h2.700v2.400h-2.700a8 8 0 0 1-6.600 6.600v2.700h-2.400v-2.700a8 8 0 0 1-6.600-6.600H1.500v-2.400h2.700a8 8 0 0 1 6.600-6.600zM12 6.600a5.400 5.400 0 1 0 0 10.800 5.400 5.400 0 0 0 0-10.800zm0 3.800a1.600 1.600 0 1 1 0 3.200 1.600 1.600 0 0 1 0-3.200z"/>',
  reload: '<path d="M12 3.500a8.500 8.500 0 0 1 7.200 4L22 5.500V13h-7.500l2.300-2.900A5.500 5.500 0 1 0 17.300 14h3.100A8.500 8.500 0 1 1 12 3.500z"/>',
  hammer: '<path d="M3 7l5-5h8l3 3-3 1.500-3-1-1.500 1.500L21 16.500 17.500 20 8 10.500 6 12.500z"/>',
  bag: '<path fill-rule="evenodd" d="M8 7V5a4 4 0 0 1 8 0v2h4v14H4V7zm2.500 0h3V5a1.500 1.500 0 0 0-3 0zM7 12v3h10v-3z"/>',
  smile: '<path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM8.500 8a1.700 1.700 0 1 1 0 3.400 1.700 1.700 0 0 1 0-3.400zm7 0a1.700 1.700 0 1 1 0 3.400 1.700 1.700 0 0 1 0-3.400zM6.500 13.500h11a5.600 5.600 0 0 1-11 0z"/>',
  pencil: '<path d="M3 21l1.200-5.200L15.500 4.500l4 4L8.200 19.800zM16.800 3.200l1.700-1.700 4 4-1.700 1.700z"/>',
  phone: '<path fill-rule="evenodd" d="M1.500 6h21v12h-21zM5 8v8h13V8zm14.700 3v2h1.300v-2z"/>',
  sliders: '<path d="M3 7h7v-2.500h3V7h8v2.500h-8V12h-3V9.500H3zM3 15.500h11V13h3v2.500h4V18h-4v2.500h-3V18H3z"/>',
  box: '<path d="M3 8.500l2-4h14l2 4V20H3zM10 11v3h4v-3z"/>', dice: '<path fill-rule="evenodd" d="M3 3h18v18H3zm4.500 3a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zm9 9a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zM12 10.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3z"/>',
};
export const icon = (name, cls = '') => { const s = document.createElement('span'); s.className = `icon ${cls}`; s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">${P[name] ?? P.star}</svg>`; return s; };
export const clock = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const ordinal = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
