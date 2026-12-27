#!/usr/bin/env node
/**
 * Write src/gallery.ts, the package's `open-bot-avatar/gallery` entry, from the repo's gallery/
 * folder. Run it after adding or editing a gallery avatar (a test compares the two):
 *
 *   node packages/core/scripts/build-gallery.ts
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = fileURLToPath(new URL('../../../gallery/', import.meta.url));
const out = fileURLToPath(new URL('../src/gallery.ts', import.meta.url));

export function gallerySource(): string {
  const read = (file: string) => JSON.parse(readFileSync(dir + file, 'utf8'));
  const defs = readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'colors.json').sort().map(read);
  const quote = (s: string) => `'${s.replace(/[\\']/g, '\\$&')}'`;
  const rows = defs.map(({ id, name, body, eyes: e }) =>
    `  { version: 1, id: ${quote(id)}, name: ${quote(name)}, body: { path: ${quote(body.path)} }, eyes: { x: ${e.x}, y: ${e.y}, spacing: ${e.spacing}, scale: ${e.scale} } },`);
  const colors = Object.entries(read('colors.json') as Record<string, string>).map(([id, color]) => `  ${quote(id)}: ${quote(color)},`);
  return `// Generated from gallery/ by scripts/build-gallery.ts. Edit the JSON there, then run it again.
import type { AvatarDefinition } from './types.ts';

/** Every avatar of the gallery, in the order of their ids. The starters are in \`examples\`. */
export const gallery: readonly AvatarDefinition[] = [
${rows.join('\n')}
];

/** The suggested body color of every starter and gallery avatar, by id. */
export const avatarColors: Readonly<Record<string, string>> = {
${colors.join('\n')}
};

export function getGalleryAvatar(id: string): AvatarDefinition | undefined {
  return gallery.find((d) => d.id === id);
}
`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) writeFileSync(out, gallerySource());
