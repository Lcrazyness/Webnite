// Questions, short messages and the full-screen loading picture.
import { play } from '../core/audio.js';
import { h } from './dom.js';

/** @returns {Promise<boolean>} true when the player agreed */
export function ask({ title, text, yes = 'OK', no = 'Cancel', art = null }) {
  return new Promise((done) => {
    const before = document.activeElement, finish = (v) => { box.remove(); before?.focus?.({ preventScroll: true }); if (!v) play('back', { bus: 'interface' }); done(v); };
    const box = h('div.modal', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title, onclick: (e) => { if (e.target === box) finish(false); }, onkeydown: (e) => { if (e.key === 'Escape') { e.stopPropagation(); finish(false); } } },
      h('div.panel', art, h('h2', title), h('p', text), h('footer', no ? h('button.btn', { onclick: () => finish(false), 'data-back': true }, no) : null, h('button.btn.yellow', { onclick: () => finish(true) }, yes))));
    document.body.append(box); box.querySelector('.yellow').focus();
  });
}

let tray;
export function toast(text, kind = '') {
  if (!tray) document.body.append(tray = h('div.toasts', { role: 'status' }));
  const t = h('p', { class: kind }, text); tray.append(t);
  setTimeout(() => { t.classList.add('gone'); setTimeout(() => t.remove(), 300); }, 3200);
}

/** A drawn picture for loading screens: sky, sun, airship and the island, in the item's three colours. */
export function loadingArt([deep, mid, light]) {
  const id = `g${deep.slice(1)}`;
  return `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${deep}"/><stop offset=".62" stop-color="${mid}"/><stop offset="1" stop-color="${light}"/></linearGradient></defs>
  <rect width="1600" height="900" fill="url(#${id})"/><circle cx="1130" cy="560" r="150" fill="${light}" opacity=".85"/><g fill="${light}" opacity=".16"><path d="M1130 560L0 60v170zM1130 560L300 0h260zM1130 560L960 0h210zM1130 560L1600 60v200z"/></g>
  <g fill="#fff" opacity=".28"><path d="M80 300q60-50 120-10 50-60 120-10 60-20 80 30H60zM1220 210q50-46 110-8 60-50 130 4 70-10 80 34h-330z"/></g>
  <g fill="${deep}"><path d="M560 210c120-60 330-60 440 0-20 60-120 84-220 84s-200-24-220-84z"/><path d="M700 300h170l-22 46H724zM560 210l-70-50v96zM716 288v20M850 288v20" stroke="${deep}" stroke-width="7"/></g><path d="M590 206c110-44 270-46 370 0" fill="none" stroke="${light}" stroke-width="8" opacity=".7"/>
  <path d="M0 760l170-60 90-120 70 70 110-190 80 150 90-40 60 90 130-30 50-130h26l14-90 14 90h26l44 120 150 20 110-90 90 110 276 60v180H0z" fill="${deep}" opacity=".78"/><path d="M0 830q200-50 400-10t420 0 400-6 380 10v76H0z" fill="${deep}"/></svg>`;
}

let screen;
export function curtain(title, text, colors) {
  liftCurtain();
  const bar = h('i');
  screen = h('div.curtain', { html: loadingArt(colors) }); screen.append(h('div.words', h('h1', title), h('p', text), h('div.track', bar)));
  document.body.append(screen);
  return (k) => { bar.style.transform = `scaleX(${k})`; };
}
export function liftCurtain() { const s = screen; screen = null; if (s) { s.classList.add('gone'); setTimeout(() => s.remove(), 350); } }
