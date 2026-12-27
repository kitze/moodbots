#!/usr/bin/env node
/**
 * Draw the cases' SVGs in Chromium, the web's own result, into web.rgba. Needs playwright-core
 * (PLAYWRIGHT_FROM: a package.json that has it) and a Chromium (CHROMIUM).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const dir = process.argv[2];
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)('playwright-core');
const cases = JSON.parse(readFileSync(`${dir}/cases.json`, 'utf8'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium' });
const page = await browser.newPage();
const out = [];
for (const { svg } of cases) {
  const base64 = await page.evaluate(async (svg) => {
    const image = new Image();
    // The avatar and the room its props take, two pixels a unit.
    image.src = `data:image/svg+xml,${encodeURIComponent(svg.replace('viewBox="0 0 100 100"', 'viewBox="-30 -30 160 160" width="320" height="320"'))}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: 320, height: 320 });
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.fillStyle = '#fff';
    context.fillRect(0, 0, 320, 320);
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, 320, 320);
    let text = '';
    for (let i = 0; i < data.length; i += 8192) text += String.fromCharCode(...data.subarray(i, i + 8192));
    return btoa(text);
  }, svg);
  out.push(Buffer.from(base64, 'base64'));
}
await browser.close();
writeFileSync(`${dir}/web.rgba`, Buffer.concat(out));
