#!/usr/bin/env node
/**
 * Draw the parity check's moments with the React Native package's own code on CanvasKit, Skia's
 * build for JavaScript, into skia.rgba. Uses the Skia the Expo example has installed.
 */
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { avatarFrame, liveFrame } from 'open-bot-avatar';
import { createPainter } from '../../packages/react-native/src/draw.ts';
import { moments } from './moments.ts';

const dir = process.argv[2];
const require = createRequire(new URL('../../packages/react-native/example/package.json', import.meta.url));
globalThis.CanvasKit = await require('canvaskit-wasm/bin/full/canvaskit')();
const { JsiSkApi } = require('@shopify/react-native-skia/lib/commonjs/skia/web');
const Skia = JsiSkApi(globalThis.CanvasKit);
const painter = createPainter(Skia);
const SIDE = 320, out = [];
for (const [i, { definition, options }] of moments.entries()) {
  const surface = Skia.Surface.Make(SIDE, SIDE);
  const canvas = surface.getCanvas();
  canvas.clear(Skia.Color('#ffffff'));
  canvas.translate(60, 60);
  canvas.scale(2, 2);
  // A live frame at a great size skips nothing, but gives ribbons as numbers: draw both kinds.
  painter.draw(canvas, i % 2 ? avatarFrame(definition, options) : liveFrame(definition, { ...options, size: 1e6 }));
  surface.flush();
  out.push(Buffer.from(surface.makeImageSnapshot().readPixels(0, 0, { width: SIDE, height: SIDE, colorType: 4, alphaType: 3 })));
  surface.dispose();
}
writeFileSync(`${dir}/skia.rgba`, Buffer.concat(out));
