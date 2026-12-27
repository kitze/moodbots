#!/usr/bin/env node
/**
 * Compare a renderer's pictures with the web's: `compare.ts <folder> <name>` reads <name>.rgba.
 * Two rasterizers never agree on every edge pixel, so it reports the average difference, and how
 * many pixels are off by more than a quarter of the range, which an edge can only be if it moved.
 */
import { readFileSync } from 'node:fs';

const [dir, name] = process.argv.slice(2);
const SIDE = 320, BYTES = SIDE * SIDE * 4;
const cases = JSON.parse(readFileSync(`${dir}/cases.json`, 'utf8')) as { name: string }[];
const web = readFileSync(`${dir}/web.rgba`), other = readFileSync(`${dir}/${name}.rgba`);
if (web.length !== cases.length * BYTES || other.length !== web.length) throw new Error(`Sizes differ: ${web.length}, ${other.length}`);

const rows = cases.map(({ name }, i) => {
  let sum = 0, off = 0, drawn = 0, core = 0;
  const at = (x: number, y: number) => i * BYTES + (y * SIDE + x) * 4;
  const difference = (p: number) => Math.max(...[0, 1, 2].map((c) => Math.abs(web[p + c] - other[p + c])));
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
    const p = at(x, y), d = difference(p);
    if (web[p] + web[p + 1] + web[p + 2] < 765 || other[p] + other[p + 1] + other[p + 2] < 765) drawn++;
    sum += d;
    if (d <= 64) continue;
    off++;
    // Off with all of its neighbours: an area that differs, not an edge.
    if (x && y && x < SIDE - 1 && y < SIDE - 1 && [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].every((q) => difference(q) > 64)) core++;
  }
  return { name, mean: sum / Math.max(1, drawn), off: (100 * off) / Math.max(1, drawn), core };
});
const average = (pick: (r: (typeof rows)[number]) => number) => rows.reduce((sum, r) => sum + pick(r), 0) / rows.length;
console.log(`${name} against web, ${rows.length} pictures`);
console.log(`  average difference over drawn pixels: ${average((r) => r.mean).toFixed(3)} of 255`);
console.log(`  pixels off by more than 64: ${average((r) => r.off).toFixed(4)}% on average, ${Math.max(...rows.map((r) => r.off)).toFixed(3)}% at worst`);
console.log(`  pixels inside an area that differs: ${rows.reduce((sum, r) => sum + r.core, 0)} in all`);
for (const r of [...rows].sort((a, b) => b.off - a.off).slice(0, 6)) console.log(`  ${r.off.toFixed(3)}%  mean ${r.mean.toFixed(2)}  area ${r.core}  ${r.name}`);
if (rows.some((r) => r.core > 0 || r.off > 1)) process.exitCode = 1;
