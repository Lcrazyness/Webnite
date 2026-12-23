// Short-lived marks of a gunfight: tracers, muzzle flashes and chips. Everything is pooled.
import * as THREE from 'three';

const TRACERS = 24, CHIPS = 96, FLASHES = 6;
const UP = new THREE.Vector3(0, 0, 1), v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), m = new THREE.Matrix4();
const COLOURS = { wall: new THREE.Color('#D8CBAE'), armor: new THREE.Color('#7FC4CC'), body: new THREE.Color('#EDE3CC'), head: new THREE.Color('#F2A93B') };

export class Effects {
  constructor() {
    this.group = new THREE.Group();
    this.tracers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#FFD98A' }), TRACERS);
    this.chips = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), new THREE.MeshBasicMaterial(), CHIPS);
    for (let i = 0; i < CHIPS; i++) this.chips.setColorAt(i, COLOURS.wall);
    this.tracers.frustumCulled = this.chips.frustumCulled = false;
    const star = new THREE.Shape();
    for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, r = i % 2 ? 0.05 : i % 4 ? 0.12 : 0.18; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    const shape = new THREE.ShapeGeometry(star), glow = new THREE.MeshBasicMaterial({ color: '#FFC766', side: THREE.DoubleSide });
    this.flashes = Array.from({ length: FLASHES }, () => { const f = new THREE.Mesh(shape, glow); f.visible = false; f.userData.life = 0; this.group.add(f); return f; });
    this.lines = Array.from({ length: TRACERS }, () => ({ from: new THREE.Vector3(), dir: new THREE.Vector3(), length: 0, at: 1e9 }));
    this.bits = Array.from({ length: CHIPS }, () => ({ at: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, size: 0, spin: 0 }));
    this.group.add(this.tracers, this.chips);
    this.nextLine = this.nextBit = this.nextFlash = 0;
  }

  shot(muzzle, to) {
    const l = this.lines[this.nextLine++ % TRACERS];
    l.from.copy(muzzle); l.dir.subVectors(to, muzzle); l.length = l.dir.length(); l.dir.normalize(); l.at = 0;
    const f = this.flashes[this.nextFlash++ % FLASHES];
    f.position.copy(muzzle); f.userData.life = 0.05; f.rotation.z = this.nextFlash * 1.9; f.visible = true;
  }

  chip(at, normal, kind, count = 5) {
    for (let i = 0; i < count; i++) {
      const index = this.nextBit++ % CHIPS, b = this.bits[index], a = this.nextBit * 2.4;
      b.at.copy(at);
      b.v.set(normal.x * 2.2 + Math.cos(a) * 1.3, normal.y * 2.2 + 1.2 + (i % 3) * 0.5, normal.z * 2.2 + Math.sin(a) * 1.3);
      b.life = 0.45; b.size = kind === 'wall' ? 0.028 : 0.042; b.spin = a;
      this.chips.setColorAt(index, COLOURS[kind]);
    }
    this.chips.instanceColor.needsUpdate = true;
  }

  update(dt, camera) {
    this.lines.forEach((l, i) => {
      // A short streak that races along the line of the shot.
      const head = Math.min(l.at * 260, l.length), tail = Math.max(0, head - 5), long = l.at * 260 > l.length + 5 ? 0 : head - tail;
      if (long > 0.05) { q.setFromUnitVectors(UP, l.dir); v.copy(l.from).addScaledVector(l.dir, (head + tail) / 2); m.compose(v, q, s.set(0.022, 0.022, long)); } else m.makeScale(0, 0, 0);
      this.tracers.setMatrixAt(i, m);
      l.at += dt;
    });
    this.tracers.instanceMatrix.needsUpdate = true;
    this.bits.forEach((b, i) => {
      if (b.life > 0) { b.life -= dt; b.v.y -= 12 * dt; b.at.addScaledVector(b.v, dt); b.spin += dt * 14; }
      const k = b.life > 0 ? b.size * Math.min(1, b.life * 5) : 0;
      this.chips.setMatrixAt(i, m.compose(b.at, q.setFromAxisAngle(v.set(0.6, 0.64, 0.48), b.spin), s.setScalar(k)));
    });
    this.chips.instanceMatrix.needsUpdate = true;
    for (const f of this.flashes) if (f.visible) { f.userData.life -= dt; f.visible = f.userData.life > 0; const spin = f.rotation.z; f.quaternion.copy(camera.quaternion); f.rotateZ(spin); }
  }
}
