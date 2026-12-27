#!/usr/bin/env node
/** Write the parity check's moments, with the web's SVG of each, to cases.json in the folder given. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { avatarFrame, renderAvatarSvg } from 'open-bot-avatar';
import { digest, moments } from './moments.ts';

const dir = process.argv[2];
if (!dir) throw new Error('Which folder should the cases go to?');
mkdirSync(dir, { recursive: true });
writeFileSync(`${dir}/cases.json`, JSON.stringify(moments.map(({ name, definition, options }) => ({
  name, options: { ...options, shape: definition.id }, svg: renderAvatarSvg(definition, options), digest: digest(avatarFrame(definition, options)),
}))));
console.log(moments.length, 'moments');
