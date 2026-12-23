// Compress tools/models-raw/*.glb into public/assets/models with Meshopt.
import { readdir, mkdir, stat } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const from = new URL('./models-raw/', import.meta.url);
const to = new URL('../public/assets/models/', import.meta.url);

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
await mkdir(to, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

for (const file of (await readdir(from)).filter((f) => f.endsWith('.glb'))) {
  const doc = await io.read(new URL(file, from).pathname);
  // Keep the style UVs and empty bones: the game reads both at runtime.
  await doc.transform(dedup(), weld(), prune({ keepAttributes: true, keepLeaves: true }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 15, quantizeTexcoord: 12, quantizeColor: 8 }));
  const out = new URL(file, to).pathname;
  await io.write(out, doc);
  const triangles = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())
    .reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
  console.log(`${file}: ${triangles} triangles, ${Math.round((await stat(out)).size / 1024)} KB`);
}
