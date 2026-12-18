/**
 * Zips the built game for an itch.io HTML5 upload, with index.html at the root of the zip.
 * Run it with `npm run package`, which builds first.
 * Writes release/<name>-<version>.zip. Each run takes the next patch version past both
 * package.json's and the newest zip's in release/, so no package overwrites another, and writes
 * it to package.json and package-lock.json for the owner to commit. `npm run package -- --again`
 * repackages package.json's version instead, overwriting its zip. Uses only Node, so it needs no zip tool.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const { name, version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

function fail(message) {
  console.error(`package: ${message}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const again = args.includes('--again');
const unknown = args.find((a) => a !== '--again');
if (unknown) fail(`unknown option ${unknown}; the one option is --again, to repackage package.json's version.`);

/** A version x.y.z as three numbers, or null. */
const parse = (v) => /^(\d+)\.(\d+)\.(\d+)$/.exec(v)?.slice(1).map(Number) ?? null;
const byVersion = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const releaseDir = join(root, 'release');
const zipName = new RegExp(`^${name}-(\\d+\\.\\d+\\.\\d+)\\.zip$`);
const current = parse(version) ?? fail(`package.json's version "${version}" is not x.y.z.`);
const packaged = (existsSync(releaseDir) ? readdirSync(releaseDir) : []).flatMap((f) => {
  const m = zipName.exec(f);
  return m ? [parse(m[1])] : [];
});
const newest = [current, ...packaged].sort(byVersion).at(-1);
const nextVersion = (again ? current : [newest[0], newest[1], newest[2] + 1]).join('.');

/** Set the version in one of the npm files, keeping its layout (two-space JSON). */
function writeVersion(file, set) {
  const path = join(root, file);
  const data = JSON.parse(readFileSync(path, 'utf8'));
  set(data);
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
}

// itch.io serves the game from a subfolder, so the page must load its files by relative paths.
let index;
try {
  index = readFileSync(join(dist, 'index.html'), 'utf8');
} catch {
  fail('dist/index.html is missing. Run `npm run build` first.');
}
if (/(?:src|href)="\//.test(index)) fail('dist/index.html loads files by absolute paths; keep base: "./" in vite.config.ts.');

const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
const files = walk(dist).sort();

const now = new Date();
const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
const UTF8_NAMES = 0x0800;
const DEFLATE = 8;

const parts = [];
const entries = [];
let offset = 0;
for (const file of files) {
  const path = Buffer.from(relative(dist, file).split(sep).join('/'));
  const data = readFileSync(file);
  const packed = deflateRawSync(data, { level: 9 });
  const crc = crc32(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(UTF8_NAMES, 6);
  local.writeUInt16LE(DEFLATE, 8);
  local.writeUInt16LE(dosTime, 10);
  local.writeUInt16LE(dosDate, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(packed.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(path.length, 26);
  parts.push(local, path, packed);
  entries.push({ path, crc, packedSize: packed.length, size: data.length, offset });
  offset += local.length + path.length + packed.length;
}

const directoryStart = offset;
for (const e of entries) {
  const header = Buffer.alloc(46);
  header.writeUInt32LE(0x02014b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(20, 6);
  header.writeUInt16LE(UTF8_NAMES, 8);
  header.writeUInt16LE(DEFLATE, 10);
  header.writeUInt16LE(dosTime, 12);
  header.writeUInt16LE(dosDate, 14);
  header.writeUInt32LE(e.crc, 16);
  header.writeUInt32LE(e.packedSize, 20);
  header.writeUInt32LE(e.size, 24);
  header.writeUInt16LE(e.path.length, 28);
  header.writeUInt32LE(e.offset, 42);
  parts.push(header, e.path);
  offset += header.length + e.path.length;
}
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(entries.length, 8);
end.writeUInt16LE(entries.length, 10);
end.writeUInt32LE(offset - directoryStart, 12);
end.writeUInt32LE(directoryStart, 16);
parts.push(end);

const out = join(releaseDir, `${name}-${nextVersion}.zip`);
if (!again && existsSync(out)) fail(`${relative(root, out)} already exists.`);
mkdirSync(dirname(out), { recursive: true });
const zip = Buffer.concat(parts);
writeFileSync(out, zip);
const kb = (n) => `${Math.round(n / 1024)} kB`;
const unpacked = entries.reduce((a, e) => a + e.size, 0);
console.log(`package: ${relative(root, out)}: ${entries.length} files, ${kb(unpacked)} unpacked, ${kb(zip.length)} zipped.`);
for (const e of entries) console.log(`  ${e.path}`);
if (again) {
  console.log(`package: repackaged version ${nextVersion}, over its zip.`);
} else {
  writeVersion('package.json', (p) => (p.version = nextVersion));
  writeVersion('package-lock.json', (l) => {
    l.version = nextVersion;
    if (l.packages?.['']) l.packages[''].version = nextVersion;
  });
  console.log(`package: version ${nextVersion}, written to package.json and package-lock.json. Commit them:`);
  console.log(`  git commit -m "Version ${nextVersion}" package.json package-lock.json`);
}
