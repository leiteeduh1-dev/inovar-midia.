// Exporta a animação para MP4 1920×1080 capturando quadro a quadro.
// Uso (de dentro de ourocard-motion/):
//   node tools/render-mp4.mjs                 -> video/ourocard-colecione-momentos.mp4 (30 fps)
//   node tools/render-mp4.mjs --fps 60
//   node tools/render-mp4.mjs --stills 3,9,20  -> out/still-*.png (conferência)
// O áudio (narração + efeitos) vem de assets/audio/trilha.m4a — gere antes com tools/gerar_audio.py.
// Requer: Playwright (com Chromium) e ffmpeg no PATH.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const fps = Number(arg('--fps', 30));
const stills = arg('--stills', null);
const out = resolve(root, arg('--out', 'video/ourocard-colecione-momentos.mp4'));
mkdirSync(resolve(root, 'out'), { recursive: true });
mkdirSync(dirname(out), { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on('pageerror', e => console.error('pageerror:', e.message));
await page.goto(pathToFileURL(resolve(root, 'index.html')).href + '?render=1');
await page.evaluate(() => window.assetsReady);
const duration = await page.evaluate(() => window.DURATION);
const stage = page.locator('#stage');

if (stills) {
  for (const s of stills.split(',').map(Number)) {
    await page.evaluate(t => window.seek(t), s);
    await stage.screenshot({ path: resolve(root, `out/still-${String(s).replace('.', '_')}.png`) });
  }
  await browser.close();
  process.exit(0);
}

const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
  '-i', resolve(root, 'assets/audio/trilha.m4a'), '-map', '0:v', '-map', '1:a', '-c:a', 'copy', '-shortest',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });

const total = Math.round(duration * fps);
for (let f = 0; f < total; f++) {
  await page.evaluate(t => window.seek(t), f / fps);
  const buf = await stage.screenshot({ type: 'jpeg', quality: 95 });
  if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  if (f % fps === 0) process.stdout.write(`\r${(f / fps).toFixed(0)}/${duration} s`);
}
ff.stdin.end();
await new Promise(r => ff.on('close', r));
await browser.close();
console.log(`\nOK: ${out}`);
