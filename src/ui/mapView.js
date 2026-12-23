// The minimap and full map: one drawing of the island with the live storm, airship, team and markers on top.
import { HALF, SIZE } from '../../shared/world/island/terrain.js';

/**
 * @param {CanvasRenderingContext2D} g
 * @param {{w: number, x: number, z: number, meters: number}} view w is the canvas size, meters how much of the world fits across it
 */
export function drawMap(g, view, { picture, match, player, subject, marker, pings, names = 0, time = 0 }) {
  const { w, x: cx, z: cz, meters } = view, k = w / meters, X = (x) => w / 2 + (cx - x) * k, Y = (z) => w / 2 + (cz - z) * k;
  g.fillStyle = '#1F6A9A'; g.fillRect(0, 0, w, w);
  g.drawImage(picture, X(HALF), Y(HALF), SIZE * k, SIZE * k);
  const { storm } = match;
  if (match.phase !== 'wait') {
    // Everything outside the circle is under the storm.
    g.fillStyle = 'rgba(110,40,190,.45)'; g.beginPath(); g.rect(0, 0, w, w); g.arc(X(storm.x), Y(storm.z), Math.max(0, storm.radius * k), 0, Math.PI * 2, true); g.fill();
    g.lineWidth = Math.max(1.5, w / 260); g.strokeStyle = '#C58BFF'; g.beginPath(); g.arc(X(storm.x), Y(storm.z), Math.max(0, storm.radius * k), 0, Math.PI * 2); g.stroke();
    if (!storm.done) {
      const n = storm.next; g.strokeStyle = '#FFFFFF'; g.beginPath(); g.arc(X(n.x), Y(n.z), Math.max(1, n.radius * k), 0, Math.PI * 2); g.stroke();
      const p = subject.position, d = Math.hypot(p.x - n.x, p.z - n.z);
      if (d > n.radius && !player.aboard) { g.setLineDash([w / 60, w / 80]); g.beginPath(); g.moveTo(X(p.x), Y(p.z)); g.lineTo(X(n.x + ((p.x - n.x) / d) * n.radius), Y(n.z + ((p.z - n.z) / d) * n.radius)); g.stroke(); g.setLineDash([]); }
    }
  }
  const s = match.ship;
  if (s && !s.gone) {
    const l = s.length / 2; g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = w / 130; g.setLineDash([w / 36, w / 50]); g.beginPath(); g.moveTo(X(s.x - s.dx * l), Y(s.z - s.dz * l)); g.lineTo(X(s.x + s.dx * l), Y(s.z + s.dz * l)); g.stroke(); g.setLineDash([]);
    const at = match.shipAt(s.time); arrow(g, X(at.x), Y(at.z), at.yaw, w / (names ? 38 : 26), '#FFE14D');
  }
  for (const c of match.supplies) if (c.falling || !c.open) dot(g, X(c.x), Y(c.z), w / 46, '#3FA9FF');
  for (const v of match.vehicles.all) if (!v.broken) { g.fillStyle = v.riders.includes(player) ? '#FFE14D' : '#FFFFFF'; g.strokeStyle = 'rgba(8,20,45,.9)'; g.lineWidth = w / 300; const a = w / (names ? 130 : 95); g.fillRect(X(v.x) - a, Y(v.z) - a * 0.6, a * 2, a * 1.2); g.strokeRect(X(v.x) - a, Y(v.z) - a * 0.6, a * 2, a * 1.2); }
  for (const t of match.towers) { g.save(); g.translate(X(t.x), Y(t.z)); g.rotate(Math.PI / 4); g.fillStyle = t.cool > match.time ? '#7C8AA5' : '#7FE0F2'; g.strokeStyle = 'rgba(8,20,45,.9)'; g.lineWidth = w / 200; g.fillRect(-w / 80, -w / 80, w / 40, w / 40); g.strokeRect(-w / 80, -w / 80, w / 40, w / 40); g.restore(); }
  if (names) {
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${w / names}px "Archivo", sans-serif`; g.lineWidth = w / 170; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(8,20,45,.85)'; g.fillStyle = '#FFFFFF';
    for (const [name, x, y] of labels(g, match.island.places, X, Y, w / names * 1.05)) { g.strokeText(name, x, y); g.fillText(name, x, y); }
  }
  if (marker) pin(g, X(marker.x), Y(marker.z), w / 30, '#FFE14D');
  for (const p of pings) dot(g, X(p.x), Y(p.z), (w / 60) * (1 + 0.25 * Math.sin(time * 8)), p.enemy ? '#FF4B3E' : '#FFE14D');
  for (const p of match.living) if (p !== player && p.team === player.team) arrow(g, X(p.position.x), Y(p.position.z), p.lookYaw, w / (names ? 44 : 30), p.knocked ? '#FF6B5C' : '#7CFF9B');
  if (!player.aboard) arrow(g, X(subject.position.x), Y(subject.position.z), subject.lookYaw, w / (names ? 36 : 24), '#FFFFFF');
}

/** Place names, each moved up or down to the nearest line where it covers no other. */
function labels(g, places, X, Y, line) {
  const put = [];
  for (const p of places) {
    const x = X(p.x), y = Y(p.z), half = g.measureText(p.name).width / 2 + line * 0.25, free = (at) => put.every((o) => Math.abs(o[2] - at) >= line || Math.abs(o[1] - x) >= o[3] + half);
    const step = [0, 1, -1, 1.6, -1.6, 2.2, -2.2, 3, -3].find((n) => free(y + n * line)) ?? 0;
    put.push([p.name, x, y + step * line, half]);
  }
  return put;
}

function dot(g, x, y, r, color) { g.fillStyle = color; g.strokeStyle = 'rgba(8,20,45,.9)'; g.lineWidth = r / 3; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); }
/** Yaw 0 looks north, which is up; turning toward west (+X) goes left. */
function arrow(g, x, y, yaw, r, color) { g.save(); g.translate(x, y); g.rotate(-yaw); g.fillStyle = color; g.strokeStyle = 'rgba(8,20,45,.9)'; g.lineWidth = r / 5; g.lineJoin = 'round'; g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.72, r * 0.8); g.lineTo(0, r * 0.4); g.lineTo(-r * 0.72, r * 0.8); g.closePath(); g.stroke(); g.fill(); g.restore(); }
function pin(g, x, y, r, color) { g.fillStyle = color; g.strokeStyle = 'rgba(8,20,45,.9)'; g.lineWidth = r / 6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - r, y - r, x - r * 0.6, y - r * 1.5); g.arc(x, y - r * 1.4, r * 0.62, Math.PI * 1.05, -0.05 * Math.PI); g.quadraticCurveTo(x + r, y - r, x, y); g.closePath(); g.stroke(); g.fill(); }
export const heading = (yaw) => ((-yaw * 180) / Math.PI + 7200) % 360;
