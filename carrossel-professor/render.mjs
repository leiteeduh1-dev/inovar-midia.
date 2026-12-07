// Gera os 3 slides do carrossel (1080x1350) a partir de dados.json.
// Uso: node render.mjs            -> slide-1.jpg, slide-2.jpg, slide-3.jpg
// Foto: PNG com fundo transparente (recortada), caminho em "foto" no dados.json.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const d = JSON.parse(readFileSync(resolve(dir, 'dados.json'), 'utf8'));
const font = (f) => `data:font/${f.endsWith('otf') ? 'otf' : 'ttf'};base64,` + readFileSync(resolve(dir, 'fonts', f)).toString('base64');
const img = (f) => 'data:image/png;base64,' + readFileSync(resolve(dir, f)).toString('base64');
const inicial = d.nome.trim().charAt(0).toUpperCase();

const css = `
@font-face{font-family:Instrument;src:url(${font('InstrumentSerif-Regular.ttf')})}
@font-face{font-family:Instrument;font-style:italic;src:url(${font('InstrumentSerif-Italic.ttf')})}
@font-face{font-family:PlayfairI;font-style:normal;src:url(${font('PlayfairDisplay-Italic.ttf')})}
@font-face{font-family:Pinyon;src:url(${font('PinyonScript-Regular.ttf')})}
@font-face{font-family:Sans;src:url(${font('Inter-Medium.otf')})}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1080px;height:1350px}
body{position:relative;overflow:hidden;color:#efe6d6;
  background:radial-gradient(120% 80% at 50% 42%,#2a1c14 0%,#1a110c 55%,#110b08 100%)}
body::after{content:"";position:absolute;inset:0;pointer-events:none;opacity:.07;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='200' height='200' filter='url(%23n)'/%3E%3C/svg%3E")}
.corner{position:absolute;font-family:Sans;font-size:17px;letter-spacing:.32em;text-transform:uppercase;color:#bfa77a;line-height:1.7}
.tl{top:64px;left:72px}.tr{top:64px;right:72px;text-align:right}
.bl{bottom:64px;left:72px}.br{bottom:64px;right:72px;text-align:right}
.rule{position:absolute;left:72px;right:72px;height:1px;background:rgba(191,167,122,.22)}
.letter{position:absolute;left:0;right:0;text-align:center;font-family:Pinyon;color:#c9a45c;
  opacity:.17;line-height:1;pointer-events:none}
.serif{font-family:Instrument;font-style:italic;font-weight:400}
em{font-style:italic;color:#d4b06a}
`;

const silhueta = `
<svg viewBox="0 0 600 760" width="880" height="1114" xmlns="http://www.w3.org/2000/svg">
 <defs>
  <linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2a1f"/><stop offset="1" stop-color="#1c130d"/></linearGradient>
  <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset=".72" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
  <mask id="m"><rect width="600" height="760" fill="url(#fade)"/></mask>
 </defs>
 <g mask="url(#m)" stroke="rgba(201,164,92,.35)" stroke-width="1.5">
  <path d="M40 760 C40 560 120 470 300 450 C480 470 560 560 560 760Z" fill="url(#g)"/>
  <path d="M300 452 L250 470 L300 640 L350 470Z" fill="#d9cfbf" stroke="none" opacity=".85"/>
  <path d="M300 500 L285 520 L300 660 L315 520Z" fill="#5a1f1a" stroke="none"/>
  <path d="M250 470 L215 480 L280 700 L300 640Z M350 470 L385 480 L320 700 L300 640Z" fill="#2a1d15"/>
  <rect x="262" y="370" width="76" height="90" rx="30" fill="#3a2a1f"/>
  <ellipse cx="300" cy="275" rx="108" ry="128" fill="url(#g)"/>
 </g>
</svg>`;

const pessoa = d.foto
  ? `<img src="${img(d.foto)}" style="height:1050px;width:auto;display:block">`
  : silhueta;

const slides = [
// 1 — Professor confirmado
`<div class="letter" style="top:40px;font-size:1150px">${inicial}</div>
 <div style="position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:center;
   -webkit-mask-image:linear-gradient(#000 70%,transparent 100%);mask-image:linear-gradient(#000 70%,transparent 100%)">${pessoa}</div>
 <div style="position:absolute;left:0;right:0;bottom:0;height:520px;background:linear-gradient(transparent,#110b08 78%)"></div>
 <div class="corner tl">${d.marca}</div><div class="corner tr">01 / 03</div>
 <div style="position:absolute;left:0;right:0;bottom:150px;text-align:center">
   <div class="serif" style="font-size:44px;color:#d4b06a;margin-bottom:6px">Professor confirmado</div>
   <div style="font-family:PlayfairI;font-size:112px;line-height:1;letter-spacing:-.01em">${d.nome}</div>
 </div>
 <div class="corner bl">Anúncio</div>
 <div class="corner br">${d.curso}</div>`,

// 2 — Frase
`<div class="letter" style="top:120px;font-size:1000px;opacity:.09">I</div>
 <div class="corner tl">${d.marca}</div><div class="corner tr">02 / 03</div>
 <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:0 130px">
   <p class="serif" style="font-size:92px;line-height:1.08;text-align:center;letter-spacing:-.005em">${d.frase}</p>
 </div>
 <div class="corner bl">— ${d.nome}</div><div class="corner br">Professor confirmado</div>`,

// 3 — Chamada
`<div class="letter" style="top:100px;font-size:1050px;opacity:.10">${inicial}</div>
 <div class="corner tl">${d.marca}</div><div class="corner tr">03 / 03</div>
 <div style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;text-align:center">
   <div class="corner" style="position:static;margin-bottom:34px">${d.curso}</div>
   <div class="serif" style="font-size:96px;line-height:1.05">${d.chamada}</div>
   <div style="width:60px;height:1px;background:#bfa77a;margin:70px auto 60px"></div>
   <div style="font-family:PlayfairI;font-size:200px;line-height:.9;color:#d4b06a">${d.data_dia}</div>
   <div class="serif" style="font-size:54px;margin-top:10px">${d.data_mes}</div>
   <div class="corner" style="position:static;margin-top:34px;color:#8f7d5f">${d.data_extra}</div>
 </div>
 <div class="corner bl">com ${d.nome}</div>
 <div class="corner br" style="color:#efe6d6">${d.link} &rarr;</div>`,
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
for (const [i, body] of slides.entries()) {
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${body}</body></html>`);
  await page.evaluate(async () => { await Promise.all(['Pinyon','Instrument','PlayfairI','Sans'].map(f => document.fonts.load(`80px ${f}`))); await Promise.all(['Instrument'].map(f => document.fonts.load(`italic 80px ${f}`))); await document.fonts.ready; });
  await page.waitForTimeout(150);
  await page.screenshot({ path: resolve(dir, `slide-${i + 1}.jpg`), type: 'jpeg', quality: 93 });
  console.log(`slide-${i + 1}.jpg`);
}
await browser.close();
