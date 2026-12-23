// Packs the built game into one HTML file that runs by double-clicking it: node tools/make-single-file.mjs
import fs from 'node:fs';
import path from 'node:path';

const dist = 'dist', out = 'playable/WEBNITE.html';
let html = fs.readFileSync(`${dist}/index.html`, 'utf8');
const models = Object.fromEntries(fs.readdirSync(`${dist}/assets/models`).map((f) => [path.parse(f).name, `data:model/gltf-binary;base64,${fs.readFileSync(`${dist}/assets/models/${f}`).toString('base64')}`]));
if (fs.readdirSync(`${dist}/assets`).filter((f) => f.endsWith('.js')).length !== 1) throw new Error('The build has more than one script, so one file could not run alone.');
let script = '';
html = html.replace(/<script type="module"[^>]*src="\.\/([^"]+)"[^>]*><\/script>/, (_, f) => { script = fs.readFileSync(`${dist}/${f}`, 'utf8').replaceAll('</script', '<\\/script'); return ''; });
html = html.replace(/<link rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/, (_, f) => `<style>${fs.readFileSync(`${dist}/${f}`, 'utf8').replace(/url\(["']?([^"')]+\.woff2)["']?\)/g, (__, u) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(dist, path.dirname(f), u)).toString('base64')})`)}</style>`);
if (/url\(["']?\.{0,2}\//.test(html)) throw new Error('The styles still point at a separate file.');
if (!script || /(?:src|href)="\.\//.test(html)) throw new Error('The build has files this script does not know how to pack.');
html = html.replace('</body>', () => `<script>window.WEBNITE_MODELS=${JSON.stringify(models)}</script>\n<script type="module">${script}</script>\n</body>`);
fs.mkdirSync('playable', { recursive: true });
fs.writeFileSync(out, html);
console.log(`${out}  ${(html.length / 1e6).toFixed(1)} MB`);
