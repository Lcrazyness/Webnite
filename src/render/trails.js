// Puffs that hang in the air: contrails behind divers, dust, sparks of light when someone is eliminated.
import * as THREE from 'three';

const MOST = 260, m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3(), c = new THREE.Color();

export class Trails {
  constructor() {
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false }), MOST);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.setColorAt(0, c);
    this.bits = Array.from({ length: MOST }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, full: 1, size: 0 }));
    this.next = 0;
  }

  add(x, y, z, { color = '#ffffff', size = 0.15, life = 0.9, vx = 0, vy = 0, vz = 0 } = {}) {
    const i = this.next++ % MOST;
    Object.assign(this.bits[i], { x, y, z, vx, vy, vz, life, full: life, size });
    this.mesh.setColorAt(i, c.set(color)); this.mesh.instanceColor.needsUpdate = true;
  }

  ring(x, y, z, n, spread, options) { for (let i = 0; i < n; i++) { const a = i * 2.4, k = 0.5 + (i % 5) * 0.14; this.add(x + Math.cos(a) * 0.3 * k, y + (i % 7) * 0.2 * (options.tall ?? 0.2), z + Math.sin(a) * 0.3 * k, { ...options, vx: Math.cos(a) * spread * k, vz: Math.sin(a) * spread * k, vy: (options.vy ?? 0) * k }); } }

  update(dt) {
    this.bits.forEach((b, i) => {
      if (b.life > 0) { b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; }
      const k = Math.max(0, b.life / b.full);
      this.mesh.setMatrixAt(i, m.compose(v.set(b.x, b.y, b.z), q, s.setScalar(b.size * Math.sqrt(k))));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
