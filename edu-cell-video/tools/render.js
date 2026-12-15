// usage: node tools/render.js <outSegment.mp4> <startFrame> <endFrameExclusive> [fps]
// Renders frames at 2160x3840 and pipes PNGs straight into x264 (no frames on disk).
const { chromium } = require('playwright');
const { spawn } = require('child_process');
(async () => {
  const [out, s, e, fpsArg] = process.argv.slice(2); const fps = +(fpsArg || 30);
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '5.2', '-r', String(fps), out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 2 });
  p.on('pageerror', er => console.log('PAGEERR', er.message));
  await p.goto('http://localhost:8765/src/index.html?pr=2');
  await p.waitForFunction('window.ready||window.loadError', null, { timeout: 300000 });
  const t0 = Date.now();
  for (let f = +s; f < +e; f++) {
    await p.evaluate(t => renderAt(t), f / fps);
    const buf = await p.screenshot({ type: 'png' });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if ((f - s) % 30 === 0) console.log(`${out}: frame ${f} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await b.close(); console.log('DONE', out);
})();
