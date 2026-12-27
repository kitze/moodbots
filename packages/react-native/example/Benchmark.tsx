import { Skia } from '@shopify/react-native-skia';
import { avatarFrame, examples, liveFrame, type AvatarState } from 'open-bot-avatar';
import { gallery } from 'open-bot-avatar/gallery';
import { useEffect, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { createPainter } from '../src/draw';
import { digest, moments } from '../../../tools/parity/moments';

/** Times the engine and the drawing on this device, and logs a digest of the parity check's frames. */
export function Benchmark({ ink }: { ink: string }) {
  const [lines, setLines] = useState<string[]>(['Running…']);
  useEffect(() => {
    const timer = setTimeout(() => {
      const report: string[] = [];
      const painter = createPainter(Skia);
      const shapes = [...examples, ...gallery].slice(0, 12);
      let start = performance.now();
      // Under another id each is new to the core, whatever the other pages have shown.
      for (const shape of shapes) liveFrame({ ...shape, id: `${shape.id}-new` }, { size: 96 });
      report.push(`first frame of a shape: ${((performance.now() - start) / shapes.length).toFixed(1)} ms`);
      for (const shape of shapes) liveFrame(shape, { size: 96 });
      for (const [state, size] of [['idle', 96], ['furious', 96], ['celebrating', 96], ['idle', 256]] as [AvatarState, number][]) {
        const frames = [];
        start = performance.now();
        for (let i = 0; i < 20; i++) for (const shape of shapes) frames.push(liveFrame(shape, { size, state, time: i / 60, stateAge: i / 60 }));
        const engine = (performance.now() - start) / frames.length;
        start = performance.now();
        for (const frame of frames) {
          const recorder = Skia.PictureRecorder();
          painter.draw(recorder.beginRecording(Skia.XYWHRect(0, 0, 160, 160)), frame);
          recorder.finishRecordingAsPicture();
        }
        report.push(`${state} at ${size}: engine ${engine.toFixed(2)} ms, recording ${((performance.now() - start) / frames.length).toFixed(2)} ms`);
      }
      for (const [from, to] of [['idle', 'thinking'], ['celebrating', 'furious']] as [AvatarState, AvatarState][]) {
        const runs = [0, 1, 2, 3, 4, 5].map(() => Array.from({ length: 32 }, (_, i) => {
          const began = performance.now(), time = 3 + i / 60;
          const frame = liveFrame(examples[0], { size: 96, state: to, time, stateAge: i / 60, motionBlend: { from: { state: from, mood: 'neutral', age: time }, t: i / 32 } });
          const recorder = Skia.PictureRecorder();
          painter.draw(recorder.beginRecording(Skia.XYWHRect(0, 0, 160, 160)), frame);
          recorder.finishRecordingAsPicture();
          return performance.now() - began;
        }).sort((a, b) => a - b));
        const later = runs.slice(1).flat().sort((a, b) => a - b);
        report.push(`${from} to ${to}: first ${runs[0][16].toFixed(1)} ms (longest ${runs[0][31].toFixed(1)}), later ${later[80].toFixed(1)} ms (longest ${later[159].toFixed(1)})`);
      }
      const digests = moments.map(({ definition, options }) => digest(avatarFrame(definition, options)));
      for (let i = 0; i < digests.length; i += 50) console.log(`DIGEST ${JSON.stringify(digests.slice(i, i + 50))}`);
      console.log(`BENCHMARK ${JSON.stringify(report)}`);
      setLines(report);
    }, 300);
    return () => clearTimeout(timer);
  }, []);
  return <ScrollView contentContainerStyle={{ padding: 20, gap: 10 }}>{lines.map((line) => <Text key={line} style={{ color: ink, fontVariant: ['tabular-nums'] }}>{line}</Text>)}</ScrollView>;
}
