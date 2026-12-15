// EDU CELL — 3D motion graphics commercial. Deterministic: renderAt(t) draws frame at time t (seconds).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { TTFLoader } from 'three/addons/loaders/TTFLoader.js';
import { Font } from 'three/addons/loaders/FontLoader.js';

// ---------- timeline (synced to the voice-over word timings) ----------
const T = {
  crack: 1.42, rebuild: 3.55, logo: 4.08, assist: 6.24, esp: 7.24, cel: 8.5, tab: 9.36,
  dive: 10.25, sv: [10.84, 11.82, 12.86, 13.72, 15.82], lab: 17.62, q: [19.24, 20.32, 21.38],
  s6a: 23.2, k: [23.58, 24.40, 25.14], conte: 26.44, logoF: 27.94, f1: 29.64, f2: 31.26, f3: 33.0, end: 36,
};
const DUR = T.end;

// ---------- helpers ----------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const lerp = (a, b, x) => a + (b - a) * x;
const eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const eo = x => 1 - Math.pow(1 - x, 3);
const eo5 = x => 1 - Math.pow(1 - x, 5);
const ei = x => x * x * x;
const back = x => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const pulse = (t, a, b) => seg(t, a, a + .001) * (1 - seg(t, b - .001, b)); // 1 inside [a,b)
const win = (t, a, b, fi = .3, fo = .3) => seg(t, a, a + fi) * (1 - seg(t, b - fo, b));
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const noise1 = (t, s = 0) => Math.sin(t * 1.7 + s) * .5 + Math.sin(t * 3.1 + s * 2.3) * .3 + Math.sin(t * 7.3 + s * 4.1) * .2;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- renderer ----------
const W = 1080, H = 1920;
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
const PR = +(new URLSearchParams(location.search).get('pr') || 2);
renderer.setPixelRatio(PR);
renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
const camera = new THREE.PerspectiveCamera(35, W / H, .05, 200);
scene.add(camera);

// environment: dark studio with blue + white softboxes (premium reflections)
{
  const env = new THREE.Scene();
  const panel = (w, h, c, k, p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.copy(p); m.lookAt(0, 0, 0); env.add(m); };
  panel(8, 2.5, 0xffffff, 2.2, V3(0, 6, 3));
  panel(1.5, 9, 0x2a7bff, 5, V3(-6, 0, 1.5));
  panel(1.5, 9, 0x1f6bff, 4, V3(6, 1, -1));
  panel(5, .8, 0xffffff, 2.5, V3(2, -3, 5));
  panel(3, 3, 0x88c4ff, 1.5, V3(-2, 2, 6));
  panel(10, 10, 0x041634, 1, V3(0, 0, -7));
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(env, .02).texture;
}
const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(3, 5, 6); scene.add(key);
const rimL = new THREE.PointLight(0x2a8bff, 30, 30, 1.6); rimL.position.set(-4, 2, -2); scene.add(rimL);
const rimR = new THREE.PointLight(0x1a6dff, 30, 30, 1.6); rimR.position.set(4, -1, -2); scene.add(rimR);

// ---------- backdrop sphere ----------
const backdropMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: { uGlow: { value: .5 }, uTime: { value: 0 } },
  vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `varying vec3 vP; uniform float uGlow; uniform float uTime;
    void main(){
      float g = pow(max(0., -vP.z), 3.0);
      float band = smoothstep(.0,.9, 1.-abs(vP.y+.1));
      vec3 c = vec3(.002,.005,.014) + vec3(.004,.028,.11)*g*uGlow*band;
      // faint perspective grid lines
      float gx = abs(fract(atan(vP.x, -vP.z)*12.)-.5);
      float gy = abs(fract(vP.y*10.)-.5);
      float grid = (smoothstep(.49,.5,gx)+smoothstep(.49,.5,gy))*.035*uGlow*g;
      gl_FragColor = vec4(c + vec3(.05,.2,.7)*grid, 1.);
    }`,
});
const backdrop = new THREE.Mesh(new THREE.SphereGeometry(80, 48, 32), backdropMat);
scene.add(backdrop);

// ---------- dust particles ----------
const NP = 1400;
const pGeo = new THREE.BufferGeometry();
{
  const r = rng(11), pos = new Float32Array(NP * 3), sd = new Float32Array(NP);
  for (let i = 0; i < NP; i++) { pos[i * 3] = (r() - .5) * 18; pos[i * 3 + 1] = (r() - .5) * 30; pos[i * 3 + 2] = -r() * 26 + 6; sd[i] = r(); }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pGeo.setAttribute('seed', new THREE.BufferAttribute(sd, 1));
}
const pMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uTime: { value: 0 }, uAmt: { value: 1 }, uBurst: { value: 0 } },
  vertexShader: `attribute float seed; uniform float uTime; uniform float uBurst; varying float vA; varying float vS;
    void main(){ vec3 p = position; p.y = mod(p.y + uTime*(.15+seed*.35) + 15., 30.) - 15.;
      p.x += sin(uTime*.5 + seed*40.)*.3; p += normalize(p+vec3(.0,.0,.001))*uBurst*(2.+seed*6.);
      vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv;
      gl_PointSize = (2.5+seed*7.)*(14./-mv.z); vA = .35+.65*fract(seed*91.7); vS = seed; }`,
  fragmentShader: `uniform float uAmt; varying float vA; varying float vS; void main(){ float d = length(gl_PointCoord-.5); float a = smoothstep(.5,.0,d);
      vec3 c = mix(vec3(.2,.55,1.), vec3(.85,.95,1.), step(.8, vS)); gl_FragColor = vec4(c*1.3, a*vA*uAmt*.8); }`,
});
const dust = new THREE.Points(pGeo, pMat); scene.add(dust);

// ---------- light streaks (warp lines, attached to camera space) ----------
const NS = 170;
const streakMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3a9bff).multiplyScalar(4), transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
const streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), streakMat, NS);
streaks.frustumCulled = false;
const streakData = [];
{
  const r = rng(5);
  for (let i = 0; i < NS; i++) {
    const a = r() * Math.PI * 2, rad = .6 + Math.pow(r(), .7) * 5.5;
    streakData.push({ x: Math.cos(a) * rad * .8, y: Math.sin(a) * rad * 1.4, z0: r() * 60, sp: 30 + r() * 50, len: 1.5 + r() * 5, th: .006 + r() * .018, white: r() > .75 });
    streaks.setColorAt(i, streakData[i].white ? new THREE.Color(1.2, 1.3, 1.6) : new THREE.Color(.5, .8, 1.2));
  }
}
camera.add(streaks);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
function updateStreaks(t, amt, speed = 1) {
  streaks.visible = amt > .002;
  streakMat.opacity = amt;
  for (let i = 0; i < NS; i++) {
    const d = streakData[i];
    const z = -((d.z0 + t * d.sp * speed) % 60) - 1;
    _p.set(d.x, d.y, z); _s.set(d.th, d.th, d.len * (.4 + speed * .6)); _m.compose(_p, _q, _s);
    streaks.setMatrixAt(i, _m);
  }
  streaks.instanceMatrix.needsUpdate = true;
}

// ---------- shape helpers ----------
function rrShape(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
}
function rrPath(w, h, r) { const p = new THREE.Path(), x = -w / 2, y = -h / 2;
  p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.quadraticCurveTo(x + w, y, x + w, y + r);
  p.lineTo(x + w, y + h - r); p.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  p.lineTo(x + r, y + h); p.quadraticCurveTo(x, y + h, x, y + h - r);
  p.lineTo(x, y + r); p.quadraticCurveTo(x, y, x + r, y); return p; }
function planeUV(geo, w, h) { const p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5); uv.needsUpdate = true; return geo; }
function edgeTube(w, h, r, rad) {
  const pts = rrShape(w, h, r).getSpacedPoints(260).map(p => V3(p.x, p.y, 0));
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 520, rad, 6, true);
}

// ---------- materials ----------
const M = {
  body: new THREE.MeshPhysicalMaterial({ color: 0x0c1220, metalness: .9, roughness: .26, clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: 1.4 }),
  bodyBlue: new THREE.MeshPhysicalMaterial({ color: 0x0b2a66, metalness: .85, roughness: .22, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.6 }),
  black: new THREE.MeshPhysicalMaterial({ color: 0x010203, metalness: .2, roughness: .08, clearcoat: 1, envMapIntensity: 1.2 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xdfe8f5, metalness: 1, roughness: .16, envMapIntensity: 1.6 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x9aa6b8, metalness: 1, roughness: .32, envMapIntensity: 1.3 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0x000000, metalness: 0, roughness: .03, transparent: true, opacity: .22, envMapIntensity: 2.2, depthWrite: false }),
  lens: new THREE.MeshPhysicalMaterial({ color: 0x02040a, metalness: .5, roughness: .05, clearcoat: 1, envMapIntensity: 2.5 }),
  neon: new THREE.MeshBasicMaterial({ color: new THREE.Color(0x2f8fff).multiplyScalar(2.2) }),
  neonW: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xbfe2ff).multiplyScalar(1.5) }),
  holo: new THREE.MeshBasicMaterial({ color: new THREE.Color(0x2f8fff).multiplyScalar(2), transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  glove: new THREE.MeshPhysicalMaterial({ color: 0x2a3140, metalness: 0, roughness: .34, clearcoat: .7, clearcoatRoughness: .2, sheen: .7, sheenColor: new THREE.Color(0x4a86ff), sheenRoughness: .45, envMapIntensity: 1.3 }),
  pcb: null,
};

// ---------- screen canvas ----------
const SW = 640, SH = 1372;
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const heroCanvas = makeCanvas(SW, SH), hctx = heroCanvas.getContext('2d');
const heroTex = new THREE.CanvasTexture(heroCanvas); heroTex.colorSpace = THREE.SRGBColorSpace; heroTex.anisotropy = 8;

function drawWallpaper(ctx, w, h, t, opt = {}) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#01040c'); g.addColorStop(.55, '#04173f'); g.addColorStop(1, '#0a3f9c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const rg = ctx.createRadialGradient(w * .5, h * .78, 10, w * .5, h * .78, w * .9);
  rg.addColorStop(0, 'rgba(60,160,255,.55)'); rg.addColorStop(1, 'rgba(0,40,140,0)');
  ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 7; k++) {
    ctx.beginPath();
    for (let x = -10; x <= w + 10; x += 8) {
      const y = h * .62 + k * h * .035 + Math.sin(x * .011 + t * 1.3 + k * .8) * h * .045 * (1 + k * .15) + Math.sin(x * .023 - t * .9 + k) * h * .012;
      x < 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.strokeStyle = `rgba(${70 + k * 20},${160 + k * 10},255,${.55 - k * .05})`; ctx.lineWidth = w * .006; ctx.shadowColor = '#2a8cff'; ctx.shadowBlur = 18; ctx.stroke();
  }
  ctx.restore();
  if (!opt.noClock) {
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.font = `700 ${w * .22}px Orbitron`; ctx.shadowColor = 'rgba(80,170,255,.8)'; ctx.shadowBlur = 20;
    ctx.fillText('10:08', w / 2, h * .25);
    ctx.font = `500 ${w * .052}px Rajdhani`; ctx.shadowBlur = 0; ctx.fillStyle = '#bcdcff';
    ctx.fillText('TERÇA-FEIRA, 15 DE DEZEMBRO', w / 2, h * .295);
    ctx.font = `900 ${w * .07}px Orbitron`; ctx.fillStyle = '#ffffff'; ctx.shadowColor = '#2a8cff'; ctx.shadowBlur = 24;
    ctx.fillText('EDU CELL', w / 2, h * .93); ctx.shadowBlur = 0;
  }
  // dynamic island
  ctx.fillStyle = '#000'; ctx.beginPath(); ctx.roundRect(w * .36, h * .018, w * .28, h * .028, h * .014); ctx.fill();
}
// crack pattern (precomputed)
const crack = (() => {
  const r = rng(77), P = [SW * .63, SH * .37], segs = [];
  const rays = 17;
  const rayPts = [];
  for (let i = 0; i < rays; i++) {
    let a = i / rays * Math.PI * 2 + (r() - .5) * .3, x = P[0], y = P[1], d = 0; const pts = [[x, y, 0]];
    while (x > -20 && x < SW + 20 && y > -20 && y < SH + 20 && d < 1500) {
      const l = 18 + r() * 46; a += (r() - .5) * .38; const nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l; d += l;
      segs.push([x, y, nx, ny, d, 1]); pts.push([nx, ny, d]);
      if (r() < .16) { let ba = a + (r() < .5 ? 1 : -1) * (.5 + r() * .6), bx = nx, by = ny, bd = d; for (let k = 0; k < 4 + r() * 5; k++) { const bl = 14 + r() * 30; ba += (r() - .5) * .5; const ex = bx + Math.cos(ba) * bl, ey = by + Math.sin(ba) * bl; bd += bl; segs.push([bx, by, ex, ey, bd, .6]); bx = ex; by = ey; } }
      x = nx; y = ny;
    }
    rayPts.push(pts);
  }
  for (const R of [34, 80, 150, 250]) {
    for (let i = 0; i < rays; i++) {
      if (r() < .3) continue;
      const A = rayPts[i], B = rayPts[(i + 1) % rays];
      const pa = A.find(p => Math.hypot(p[0] - P[0], p[1] - P[1]) > R * (0.85 + r() * .3)), pb = B.find(p => Math.hypot(p[0] - P[0], p[1] - P[1]) > R * (0.85 + r() * .3));
      if (pa && pb) segs.push([pa[0], pa[1], pb[0], pb[1], R * 1.2, .8]);
    }
  }
  return { P, segs };
})();
function drawCrack(ctx, amt, sc = 1) {
  if (amt <= 0) return;
  const maxD = 1500 * amt, [px, py] = crack.P;
  ctx.save(); ctx.scale(sc, sc);
  const rg = ctx.createRadialGradient(px, py, 0, px, py, 120); rg.addColorStop(0, `rgba(255,255,255,${.5 * Math.min(1, amt * 3)})`); rg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = rg; ctx.fillRect(px - 130, py - 130, 260, 260);
  ctx.lineCap = 'round';
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass ? 'rgba(235,245,255,.95)' : 'rgba(0,0,0,.6)'; ctx.lineWidth = pass ? 2.2 : 5;
    ctx.beginPath();
    for (const s of crack.segs) { if (s[4] > maxD) continue; ctx.moveTo(s[0] + (pass ? 0 : 1.5), s[1] + (pass ? 0 : 1.5)); ctx.lineTo(s[2] + (pass ? 0 : 1.5), s[3] + (pass ? 0 : 1.5)); }
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(160,210,255,.35)'; ctx.lineWidth = 6; ctx.beginPath();
  for (const s of crack.segs) { if (s[4] > maxD * .5 || s[5] < 1) continue; ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); } ctx.stroke();
  ctx.restore();
}
function drawGlitch(ctx, w, h, g, t) {
  if (g <= 0) return;
  const r = rng(Math.floor(t * 18) * 13 + 7), n = Math.floor(3 + g * 14);
  for (let i = 0; i < n; i++) { const y = r() * h, hh = 6 + r() * 80 * g, dx = (r() - .5) * 220 * g; ctx.drawImage(ctx.canvas, 0, y, w, hh, dx, y, w, hh); }
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const cols = ['rgba(0,160,255,.55)', 'rgba(255,255,255,.55)', 'rgba(0,255,255,.35)', 'rgba(40,80,255,.6)'];
  for (let i = 0; i < n; i++) { ctx.fillStyle = cols[i % 4]; ctx.fillRect(r() * w - 100, r() * h, 80 + r() * 420 * g, 2 + r() * 16 * g); }
  ctx.restore();
  for (let i = 0; i < n * 2 * g; i++) { ctx.fillStyle = r() < .5 ? '#000' : '#cfe6ff'; ctx.fillRect(Math.floor(r() * 20) * w / 20, Math.floor(r() * 40) * h / 40, w / 20, h / 40); }
}
function drawFrozen(ctx, w, h, a) {
  ctx.fillStyle = `rgba(0,0,0,${.55 * a})`; ctx.fillRect(0, 0, w, h);
  ctx.save(); ctx.globalAlpha = a; ctx.translate(w / 2, h * .5);
  for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.fillStyle = `rgba(255,255,255,${.15 + i / 14})`; ctx.beginPath(); ctx.roundRect(-5, -60, 10, 28, 5); ctx.fill(); }
  ctx.restore();
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#e8f3ff'; ctx.textAlign = 'center'; ctx.font = `600 ${w * .05}px Montserrat`;
  ctx.fillText('O sistema não está respondendo', w / 2, h * .58); ctx.restore();
}
function drawScan(ctx, w, h, y) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(0, y - 90, 0, y + 10); g.addColorStop(0, 'rgba(40,140,255,0)'); g.addColorStop(.9, 'rgba(80,180,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,1)');
  ctx.fillStyle = g; ctx.fillRect(0, y - 90, w, 100);
  ctx.strokeStyle = 'rgba(120,200,255,.25)'; ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 32) { ctx.beginPath(); ctx.moveTo(x, y - 300); ctx.lineTo(x, y); ctx.stroke(); }
  for (let yy = y - 300; yy < y; yy += 32) { ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(w, yy); ctx.stroke(); }
  ctx.restore();
}

// hero screen state machine (purely a function of t)
const scratch = makeCanvas(SW, SH), sctx = scratch.getContext('2d');
function updateHeroScreen(t) {
  const ctx = hctx, w = SW, h = SH;
  let crackAmt = 0, glitch = 0, frozen = 0, off = 0, scanY = -1;
  if (t < T.rebuild) {
    crackAmt = eo(seg(t, T.crack, T.crack + .22));
    glitch = seg(t, 1.85, 2.5) * (1 - seg(t, 2.7, 2.9)) + .25 * seg(t, 3.05, 3.1);
    frozen = seg(t, 2.65, 2.85);
    off = seg(t, 3.25, 3.5);
  } else if (t < T.s6a) {
    scanY = lerp(-60, h + 120, eio(seg(t, 3.62, 4.35)));
  } else {
    crackAmt = eo(seg(t, T.k[0], T.k[0] + .12)) * (1 - seg(t, T.conte, T.conte + .01));
    glitch = (seg(t, T.k[1], T.k[1] + .05) * (1 - seg(t, T.k[2] - .05, T.k[2]))) * (t < T.conte ? 1 : 0);
    frozen = seg(t, T.k[1] + .15, T.k[1] + .3) * (1 - seg(t, T.k[2], T.k[2] + .01));
    off = seg(t, T.k[2] + .1, T.k[2] + .5) * (1 - seg(t, T.conte, T.conte + .01));
    if (t >= T.conte) { scanY = lerp(-60, h + 120, eo(seg(t, T.conte, T.conte + .5))); }
  }
  const tw = t < T.crack ? t : (t < T.rebuild ? T.crack + (t - T.crack) * .15 : t);
  if (scanY >= 0) {
    // clean wallpaper above scan line, damaged below
    drawWallpaper(ctx, w, h, t);
    sctx.drawImage(heroCanvas, 0, 0);
    drawCrack(sctx, 1); drawFrozen(sctx, w, h, .8); sctx.fillStyle = 'rgba(0,0,0,.55)'; sctx.fillRect(0, 0, w, h);
    ctx.drawImage(scratch, 0, Math.max(0, scanY), w, h, 0, Math.max(0, scanY), w, h);
    drawScan(ctx, w, h, scanY);
  } else {
    drawWallpaper(ctx, w, h, tw);
    drawCrack(ctx, crackAmt);
    if (frozen > 0) drawFrozen(ctx, w, h, frozen);
    drawGlitch(ctx, w, h, glitch, t);
    if (off > 0) { ctx.fillStyle = `rgba(0,0,0,${off})`; ctx.fillRect(0, 0, w, h); }
  }
  heroTex.needsUpdate = true;
}

// ---------- phone / tablet builders ----------
function makeDevice({ w = 1.5, h = 3.1, d = .12, r = .2, tex = null, bodyMat = M.body, bezel = .045, cams = 3, neonEdge = true } = {}) {
  const g = new THREE.Group();
  const geo = new THREE.ExtrudeGeometry(rrShape(w, h, r), { depth: d, bevelEnabled: true, bevelThickness: .02, bevelSize: .02, bevelSegments: 5, curveSegments: 24 });
  geo.translate(0, 0, -d / 2);
  const body = new THREE.Mesh(geo, bodyMat); g.add(body);
  const zf = d / 2 + .02;
  const bez = new THREE.Mesh(new THREE.ShapeGeometry(rrShape(w + .02, h + .02, r + .01), 24), M.black); bez.position.z = zf + .0005; g.add(bez);
  const sw = w - bezel * 2, sh = h - bezel * 2;
  const scrMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: 0xffffff });
  if (!tex) scrMat.color.set(0x000000);
  const scr = new THREE.Mesh(planeUV(new THREE.ShapeGeometry(rrShape(sw, sh, r - bezel * .6), 24), sw, sh), scrMat); scr.position.z = zf + .001; g.add(scr);
  const gl = new THREE.Mesh(new THREE.ShapeGeometry(rrShape(w + .02, h + .02, r + .01), 24), M.glass); gl.position.z = zf + .002; g.add(gl);
  // back camera module
  if (cams) {
    const plate = new THREE.Mesh(new THREE.ExtrudeGeometry(rrShape(w * .4, w * .4, .1), { depth: .025, bevelEnabled: true, bevelThickness: .008, bevelSize: .008, bevelSegments: 3 }), M.black);
    plate.position.set(-w * .26, h * .36, -zf - .03); g.add(plate);
    const lp = [[-.07, .07], [-.07, -.08], [.08, 0]];
    for (let i = 0; i < cams; i++) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, .05, 40), M.chrome); ring.rotation.x = Math.PI / 2;
      ring.position.set(-w * .26 + lp[i][0] * w / 1.5, h * .36 + lp[i][1] * w / 1.5, -zf - .045); g.add(ring);
      const lens = new THREE.Mesh(new THREE.SphereGeometry(.058, 32, 16), M.lens); lens.scale.z = .35; lens.position.copy(ring.position); lens.position.z -= .02; g.add(lens);
    }
  }
  // side buttons
  const bt = new THREE.Mesh(new THREE.BoxGeometry(.03, .38, .05), M.chrome); bt.position.set(w / 2 + .02, h * .18, 0); g.add(bt);
  const bt2 = bt.clone(); bt2.scale.y = .6; bt2.position.set(-w / 2 - .02, h * .25, 0); g.add(bt2);
  let edgeMat = null;
  if (neonEdge) { edgeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x2f8fff).multiplyScalar(3), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const e = new THREE.Mesh(edgeTube(w + .05, h + .05, r + .025, .008), edgeMat); g.add(e); }
  g.userData = { scrMat, edgeMat, scr };
  return g;
}

// ---------- fonts ----------
let font3D = null;
async function loadFont() {
  const json = await new Promise((res, rej) => new TTFLoader().load('/node_modules/@fontsource/orbitron/files/orbitron-latin-900-normal.woff', res, null, rej));
  font3D = new Font(json);
}
function text3D(str, size, depth, mats, opts = {}) {
  const shapes = font3D.generateShapes(str, size);
  const geo = new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: true, bevelThickness: opts.bt ?? size * .03, bevelSize: opts.bs ?? size * .02, bevelSegments: 4, curveSegments: 10 });
  geo.computeBoundingBox(); const bb = geo.boundingBox;
  geo.translate(-(bb.max.x + bb.min.x) / 2, -(bb.max.y + bb.min.y) / 2, -depth / 2);
  return new THREE.Mesh(geo, mats);
}

// ================= BUILD SCENES =================
const hero = new THREE.Group(); scene.add(hero);
const heroPhone = makeDevice({ tex: heroTex }); hero.add(heroPhone);

// shards
const shards = new THREE.Group(); heroPhone.add(shards);
const shardMat = new THREE.MeshPhysicalMaterial({ color: 0xd8ecff, metalness: .1, roughness: .04, transparent: true, opacity: .7, envMapIntensity: 3, emissive: 0x0b3a90, emissiveIntensity: .5, side: THREE.DoubleSide, clearcoat: 1 });
const shardData = [];
{
  const r = rng(21);
  const ix = (crack.P[0] / SW - .5) * 1.41, iy = (.5 - crack.P[1] / SH) * 3.01;
  for (let i = 0; i < 80; i++) {
    const s = new THREE.Shape(); const sz = .04 + Math.pow(r(), 2) * .2;
    s.moveTo(0, 0); s.lineTo(sz * (.6 + r() * .8), sz * (r() - .5) * .6); s.lineTo(sz * (r() * .8), sz * (.5 + r() * .7)); s.closePath();
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .008, bevelEnabled: false }), shardMat);
    const a = r() * Math.PI * 2, rad = r() * .45;
    const p0 = V3(ix + Math.cos(a) * rad, iy + Math.sin(a) * rad * 1.3, .09);
    const v = V3(Math.cos(a) * (.4 + r() * 1.6), Math.sin(a) * (.4 + r() * 1.6) + .2, 1.2 + r() * 3.2);
    const w = V3((r() - .5) * 9, (r() - .5) * 9, (r() - .5) * 9);
    shardData.push({ m, p0, v, w }); shards.add(m);
  }
}
function updateShards(t) {
  let tau = 0, vis = 0;
  if (t >= T.crack && t < T.rebuild) { tau = (t - T.crack) * .42; vis = 1; }
  else if (t >= T.rebuild && t < 4.35) { tau = (T.rebuild - T.crack) * .42 * (1 - eio(seg(t, T.rebuild, 4.3))); vis = 1; }
  else if (t >= T.k[0] && t < T.k[1]) { tau = (t - T.k[0]) * .9; vis = 1; }
  shards.visible = vis > 0 && tau > 0.0001;
  for (const d of shardData) {
    d.m.position.copy(d.p0).addScaledVector(d.v, tau); d.m.position.y -= tau * tau * .35;
    d.m.rotation.set(d.w.x * tau, d.w.y * tau, d.w.z * tau);
  }
}

// scan ring for repair
const scanRing = new THREE.Mesh(new THREE.TorusGeometry(1, .012, 8, 120), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x7cc4ff).multiplyScalar(4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
scanRing.rotation.x = Math.PI / 2; scanRing.scale.set(1.15, 1.15, 1); hero.add(scanRing);
const scanDisc = new THREE.Mesh(new THREE.RingGeometry(.2, 1.2, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x1f6fff).multiplyScalar(1.5), transparent: true, opacity: .25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
scanDisc.rotation.x = Math.PI / 2; hero.add(scanDisc);

// tablet
const tabCanvas = makeCanvas(900, 1240), tabCtx = tabCanvas.getContext('2d');
const tabTex = new THREE.CanvasTexture(tabCanvas); tabTex.colorSpace = THREE.SRGBColorSpace;
const tablet = makeDevice({ w: 2.3, h: 3.2, d: .08, r: .16, tex: tabTex, bezel: .08, cams: 1 }); hero.add(tablet);

// logo (3D)
let logo, logoFrontMat, logoSideMat, logoGlow;
function buildLogo() {
  logoFrontMat = new THREE.MeshStandardMaterial({ color: 0xdfeeff, metalness: .55, roughness: .18, emissive: new THREE.Color(0x7fc0ff), emissiveIntensity: .8 });
  logoSideMat = new THREE.MeshPhysicalMaterial({ color: 0x0a3dbb, metalness: .9, roughness: .18, emissive: new THREE.Color(0x0b4dff), emissiveIntensity: .6, clearcoat: 1 });
  logo = new THREE.Group();
  const edu = text3D('EDU', .62, .22, [logoFrontMat, logoSideMat]);
  const cell = text3D('CELL', .62, .22, [logoFrontMat, logoSideMat]);
  const e1 = new THREE.Box3().setFromObject(edu), e2 = new THREE.Box3().setFromObject(cell);
  const w1 = e1.max.x - e1.min.x, w2 = e2.max.x - e2.min.x, gap = .22;
  edu.position.x = -(w1 + w2 + gap) / 2 + w1 / 2; cell.position.x = (w1 + w2 + gap) / 2 - w2 / 2;
  logo.add(edu, cell);
  // underline bar with neon
  const bar = new THREE.Mesh(new THREE.BoxGeometry(w1 + w2 + gap, .035, .04), M.neon); bar.position.y = -.48; logo.add(bar);
  const tick = new THREE.Mesh(new THREE.BoxGeometry(.5, .035, .04), M.neonW); tick.position.set(0, -.48, .01); logo.add(tick);
  logo.userData = { bar, tick, width: w1 + w2 + gap };
  logoGlow = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main(){vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 vU; uniform float uA; void main(){ vec2 d=(vU-.5)*vec2(2.,2.); float a=exp(-dot(d*vec2(1.,2.2),d*vec2(1.,2.2))*2.5); gl_FragColor=vec4(vec3(.1,.4,1.)*a*uA,1.);}' }));
  logoGlow.position.z = -.4; logo.add(logoGlow);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vU; void main(){vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 vU; void main(){ vec2 d=(vU-.5)*2.; float a=exp(-dot(d*vec2(1.,1.6),d*vec2(1.,1.6))*1.8); gl_FragColor=vec4(0.,0.,0.,a*.92);}' }));
  shade.position.z = -.7; logo.add(shade);
  scene.add(logo);
}

// ---------- SERVICES ----------
const svc = new THREE.Group(); svc.position.set(0, 60, 0); scene.add(svc);
const SVC_DX = 7;
const svcIcons = [];
function pedestal() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, .014, 8, 120), M.neon); ring.rotation.x = Math.PI / 2; g.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(.8, .006, 8, 120), M.neonW); ring2.rotation.x = Math.PI / 2; g.add(ring2);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.05, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x0a3fa0), transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2; g.add(disc);
  // vertical light beams
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 2.4, 64, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying float vY; void main(){vY=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying float vY; void main(){ gl_FragColor=vec4(vec3(.1,.45,1.)*pow(1.-vY,3.)*.5,1.);}' }));
  beam.position.y = 1.2; g.add(beam);
  g.position.y = -1.05; return g;
}
function gearShape(ro, ri, n, hole) {
  const s = new THREE.Shape();
  for (let i = 0; i < n; i++) {
    const a0 = i / n * Math.PI * 2, da = Math.PI * 2 / n;
    const pts = [[ri, a0], [ro, a0 + da * .18], [ro, a0 + da * .5], [ri, a0 + da * .68]];
    pts.forEach(([r, a], k) => (i === 0 && k === 0) ? s.moveTo(Math.cos(a) * r, Math.sin(a) * r) : s.lineTo(Math.cos(a) * r, Math.sin(a) * r));
  }
  s.closePath(); const hp = new THREE.Path(); hp.absarc(0, 0, hole, 0, Math.PI * 2, true); s.holes.push(hp); return s;
}
function buildServices() {
  const mk = (i) => { const g = new THREE.Group(); g.position.x = i * SVC_DX; g.add(pedestal()); const icon = new THREE.Group(); g.add(icon); svc.add(g); svcIcons.push({ g, icon }); return icon; };
  // 0 manutenção: phone + tablet + gear
  {
    const ic = mk(0);
    const tabC = makeCanvas(450, 620), tc = tabC.getContext('2d'); drawWallpaper(tc, 450, 620, 2, { noClock: true });
    const tt = new THREE.CanvasTexture(tabC); tt.colorSpace = THREE.SRGBColorSpace;
    const tb = makeDevice({ w: 1.25, h: 1.7, d: .06, r: .1, tex: tt, bezel: .05, cams: 0, neonEdge: false }); tb.position.set(-.3, .15, -.25); tb.rotation.y = .3; ic.add(tb);
    const phC = makeCanvas(320, 680), pc = phC.getContext('2d'); drawWallpaper(pc, 320, 680, 4, { noClock: true });
    const pt = new THREE.CanvasTexture(phC); pt.colorSpace = THREE.SRGBColorSpace;
    const ph = makeDevice({ w: .7, h: 1.45, d: .07, r: .1, tex: pt, bezel: .03, cams: 0, neonEdge: false }); ph.position.set(.45, -.05, .15); ph.rotation.y = -.25; ic.add(ph);
    const gear = new THREE.Mesh(new THREE.ExtrudeGeometry(gearShape(.42, .34, 12, .14), { depth: .1, bevelEnabled: true, bevelThickness: .02, bevelSize: .015, bevelSegments: 3 }), [M.neon, M.bodyBlue]);
    gear.position.set(.05, -.55, .6); ic.add(gear); ic.userData.gear = gear;
    const g2 = new THREE.Mesh(new THREE.ExtrudeGeometry(gearShape(.24, .19, 9, .08), { depth: .08, bevelEnabled: true, bevelThickness: .015, bevelSize: .01, bevelSegments: 2 }), [M.neon, M.chrome]);
    g2.position.set(.62, -.25, .62); ic.add(g2); ic.userData.gear2 = g2;
  }
  // 1 troca de telas
  {
    const ic = mk(1);
    const ph = makeDevice({ w: 1.0, h: 2.05, d: .09, r: .14, tex: null, bezel: .035, cams: 3 }); ic.add(ph); ph.userData.edgeMat.opacity = 1;
    const sc = makeCanvas(400, 830), c = sc.getContext('2d'); drawWallpaper(c, 400, 830, 1);
    const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace;
    const panel = new THREE.Group();
    const pm = new THREE.Mesh(planeUV(new THREE.ShapeGeometry(rrShape(.93, 1.98, .12), 20), .93, 1.98), new THREE.MeshBasicMaterial({ map: st, toneMapped: false })); panel.add(pm);
    const pg = new THREE.Mesh(new THREE.ShapeGeometry(rrShape(.97, 2.02, .13), 20), M.glass); pg.position.z = .004; panel.add(pg);
    const pe = new THREE.Mesh(edgeTube(.97, 2.02, .13, .006), M.neonW); panel.add(pe);
    ic.add(panel); ic.userData.panel = panel; ic.userData.phone = ph;
  }
  // 2 reparos: wrench + screwdriver
  {
    const ic = mk(2);
    const ws = new THREE.Shape(); const R = .36, r = .17, gap = .5;
    ws.absarc(0, 0, R, Math.PI / 2 + gap, Math.PI / 2 - gap + Math.PI * 2, false);
    ws.absarc(0, 0, r, Math.PI / 2 - gap + Math.PI * 2, Math.PI / 2 + gap, true); ws.closePath();
    const wrench = new THREE.Group();
    const head = new THREE.Mesh(new THREE.ExtrudeGeometry(ws, { depth: .1, bevelEnabled: true, bevelThickness: .02, bevelSize: .02, bevelSegments: 3, curveSegments: 32 }), [M.chrome, M.neon]); head.position.y = .85; wrench.add(head);
    const handle = new THREE.Mesh(new THREE.ExtrudeGeometry(rrShape(.2, 1.5, .09), { depth: .1, bevelEnabled: true, bevelThickness: .02, bevelSize: .02, bevelSegments: 3 }), [M.chrome, M.neon]); wrench.add(handle);
    const slot = new THREE.Mesh(new THREE.ExtrudeGeometry(rrShape(.06, .9, .03), { depth: .02, bevelEnabled: false }), M.neonW); slot.position.set(0, -.1, .121); wrench.add(slot);
    wrench.rotation.z = -Math.PI / 4; wrench.position.z = .05; ic.add(wrench);
    const sd = new THREE.Group();
    const hdl = new THREE.Mesh(new THREE.CylinderGeometry(.13, .15, .8, 32), M.bodyBlue); hdl.position.y = -.4; sd.add(hdl);
    for (let k = 0; k < 3; k++) { const rg = new THREE.Mesh(new THREE.TorusGeometry(.142, .012, 8, 40), M.neon); rg.rotation.x = Math.PI / 2; rg.position.y = -.15 - k * .25; sd.add(rg); }
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 1.0, 16), M.chrome); shaft.position.y = .5; sd.add(shaft);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(.035, .12, 4), M.chrome); tip.position.y = 1.06; sd.add(tip);
    sd.rotation.z = Math.PI / 4; sd.position.z = -.12; ic.add(sd);
  }
  // 3 software: chip + </> + progress ring
  {
    const ic = mk(3);
    const chip = new THREE.Mesh(new THREE.ExtrudeGeometry(rrShape(1.1, 1.1, .08), { depth: .14, bevelEnabled: true, bevelThickness: .02, bevelSize: .02, bevelSegments: 2 }), M.black); chip.position.z = -.07; ic.add(chip);
    for (let k = 0; k < 7; k++) for (const sgn of [-1, 1]) {
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(.06, .22, .04), M.chrome); p1.position.set(-.45 + k * .15, sgn * .66, 0); ic.add(p1);
      const p2 = new THREE.Mesh(new THREE.BoxGeometry(.22, .06, .04), M.chrome); p2.position.set(sgn * .66, -.45 + k * .15, 0); ic.add(p2);
    }
    const code = text3D('</>', .34, .06, [M.neonW, M.neon]); code.position.z = .12; ic.add(code);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.95, .025, 8, 160, Math.PI * 2), M.neon); ic.add(ring); ic.userData.ring = ring;
    const ringBg = new THREE.Mesh(new THREE.TorusGeometry(.95, .01, 8, 160), new THREE.MeshBasicMaterial({ color: 0x0d2f6b })); ic.add(ringBg);
    ic.userData.code = code;
  }
  // 4 desbloqueio: padlock with account emblem
  {
    const ic = mk(4);
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(rrShape(1.15, .95, .16), { depth: .32, bevelEnabled: true, bevelThickness: .04, bevelSize: .04, bevelSegments: 4 }), [M.bodyBlue, M.chrome]); body.position.set(0, -.3, -.16); ic.add(body);
    const sh = new THREE.Group();
    const arc = new THREE.Mesh(new THREE.TorusGeometry(.36, .075, 16, 48, Math.PI), M.chrome); sh.add(arc);
    const l1 = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, .4, 24), M.chrome); l1.position.set(.36, -.2, 0); sh.add(l1);
    const l2 = l1.clone(); l2.position.x = -.36; sh.add(l2);
    sh.position.set(0, .3, 0); ic.add(sh); ic.userData.sh = sh;
    const emb = new THREE.Group();
    const headM = new THREE.Mesh(new THREE.CircleGeometry(.12, 40), M.neonW); headM.position.y = .07; emb.add(headM);
    const sho = new THREE.Mesh(new THREE.CircleGeometry(.21, 40, 0, Math.PI), M.neonW); sho.position.y = -.2; emb.add(sho);
    const ringE = new THREE.Mesh(new THREE.RingGeometry(.33, .36, 60), M.neon); emb.add(ringE);
    emb.position.set(0, -.3, .21); ic.add(emb);
    const check = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(-.2, 0, 0), V3(-.05, -.15, 0), V3(.25, .18, 0)], false, 'catmullrom', 0), 20, .03, 8), M.neonW);
    check.position.set(.62, .55, .2); ic.add(check); ic.userData.check = check;
  }
}

// ---------- LAB (technician) ----------
const lab = new THREE.Group(); lab.position.set(0, -60, 0); scene.add(lab);
const labRim = new THREE.PointLight(0x5a9cff, 40, 14, 1.5); labRim.position.set(-1.5, 4, -3.5); lab.add(labRim);
const labKey = new THREE.PointLight(0xffffff, 18, 14, 1.5); labKey.position.set(3, 4.5, 2.5); lab.add(labKey);
let screwdriver, tweezers, handR, handL, labScrew, labChip, labScan;
function pcbTexture() {
  const c = makeCanvas(1024, 1024), x = c.getContext('2d'); const r = rng(3);
  x.fillStyle = '#06101f'; x.fillRect(0, 0, 1024, 1024);
  x.strokeStyle = 'rgba(70,150,255,.55)'; x.lineWidth = 3;
  for (let i = 0; i < 140; i++) { let px = r() * 1024, py = r() * 1024; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 4; k++) { if (r() < .5) px += (r() - .5) * 400; else py += (r() - .5) * 400; x.lineTo(px, py); } x.stroke(); x.fillStyle = '#9fc8ff'; x.beginPath(); x.arc(px, py, 5, 0, 7); x.fill(); }
  x.fillStyle = 'rgba(200,220,255,.5)'; x.font = '600 22px Rajdhani'; for (let i = 0; i < 30; i++) x.fillText(['C' + (r() * 99 | 0), 'R' + (r() * 99 | 0), 'U' + (r() * 9 | 0), 'L' + (r() * 9 | 0)][i % 4], r() * 1000, r() * 1000);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const _up = V3(0, 1, 0);
function capsuleBetween(a, b, r, mat) {
  const d = b.clone().sub(a), L = d.length();
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(.001, L), 8, 20), mat);
  m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(_up, d.normalize()); return m;
}
function finger(base, tip, r, bendDir, bend = .14) {
  const g = new THREE.Group(); bendDir = bendDir.clone().normalize();
  const j1 = base.clone().lerp(tip, .4).addScaledVector(bendDir, bend), j2 = base.clone().lerp(tip, .75).addScaledVector(bendDir, bend * .65);
  const curve = new THREE.CatmullRomCurve3([base, j1, j2, tip], false, 'centripetal');
  const TS = 48, RS = 20, geo = new THREE.TubeGeometry(curve, TS, r, RS, false);
  const pos = geo.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= TS; i++) {
    const u = i / TS; curve.getPointAt(u, c);
    const k = (1 - .22 * u) * (1 + .06 * Math.exp(-Math.pow((u - .4) / .06, 2)) + .05 * Math.exp(-Math.pow((u - .75) / .05, 2)));
    for (let j = 0; j <= RS; j++) { const idx = i * (RS + 1) + j; v.fromBufferAttribute(pos, idx).sub(c).multiplyScalar(k).add(c); pos.setXYZ(idx, v.x, v.y, v.z); }
  }
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, M.glove));
  const tipS = new THREE.Mesh(new THREE.SphereGeometry(r * .78, 20, 14), M.glove); tipS.position.copy(tip); g.add(tipS);
  const baseS = new THREE.Mesh(new THREE.SphereGeometry(r * 1.02, 20, 14), M.glove); baseS.position.copy(base); g.add(baseS);
  return g;
}
function buildHand(spec) {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), M.glove);
  palm.position.copy(spec.palm[0]); palm.scale.copy(spec.palm[1]); palm.quaternion.setFromUnitVectors(_up, spec.palm[2].clone().normalize()); g.add(palm);
  for (const f of spec.fingers) g.add(finger(...f));
  const [w0, w1, wr] = spec.wrist; g.add(capsuleBetween(w0, w1, wr, M.glove));
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(wr + .01, .022, 8, 48), M.neon);
  const dir = w1.clone().sub(w0).normalize(); cuff.position.copy(w0).lerp(w1, .45);
  cuff.quaternion.setFromUnitVectors(V3(0, 0, 1), dir); g.add(cuff);
  return g;
}
function buildLab() {
  const dev = new THREE.Group(); lab.add(dev);
  // frame with walls
  const outer = rrShape(1.5, 3.1, .2); outer.holes.push(rrPath(1.38, 2.98, .15));
  const frame = new THREE.Mesh(new THREE.ExtrudeGeometry(outer, { depth: .16, bevelEnabled: true, bevelThickness: .01, bevelSize: .01, bevelSegments: 2 }), M.body); frame.rotation.x = -Math.PI / 2; dev.add(frame);
  const base = new THREE.Mesh(new THREE.ExtrudeGeometry(rrShape(1.4, 3.0, .16), { depth: .02, bevelEnabled: false }), M.steel); base.rotation.x = -Math.PI / 2; dev.add(base);
  const pcbM = new THREE.MeshStandardMaterial({ map: pcbTexture(), metalness: .3, roughness: .5, emissive: 0x0a2a66, emissiveIntensity: .15 });
  const pcb = new THREE.Mesh(new THREE.BoxGeometry(1.28, .025, 1.25), pcbM); pcb.position.set(0, .05, -.82); dev.add(pcb);
  const r = rng(9);
  const shield = new THREE.Mesh(new THREE.BoxGeometry(.55, .04, .5), M.steel); shield.position.set(-.3, .08, -.55); dev.add(shield);
  for (let i = 0; i < 14; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(.06 + r() * .18, .03 + r() * .03, .06 + r() * .16), r() < .6 ? M.black : M.steel); c.position.set(-.55 + r() * 1.1, .08, -1.4 + r() * 1.1); dev.add(c); }
  labChip = new THREE.Mesh(new THREE.BoxGeometry(.26, .04, .26), M.black); labChip.position.set(.32, .085, -.62); dev.add(labChip);
  const camMod = new THREE.Mesh(new THREE.BoxGeometry(.4, .1, .4), M.black); camMod.position.set(-.42, .1, -1.22); dev.add(camMod);
  for (const [dx, dz] of [[-.08, -.08], [.08, .08]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .06, 32), M.lens); l.position.set(-.42 + dx, .16, -1.22 + dz); dev.add(l); }
  // battery
  const batC = makeCanvas(512, 640), bx = batC.getContext('2d');
  const bg = bx.createLinearGradient(0, 0, 0, 640); bg.addColorStop(0, '#0b1324'); bg.addColorStop(1, '#050a14'); bx.fillStyle = bg; bx.fillRect(0, 0, 512, 640);
  bx.fillStyle = '#fff'; bx.font = '900 64px Orbitron'; bx.textAlign = 'center'; bx.shadowColor = '#2a8cff'; bx.shadowBlur = 20; bx.fillText('EDU CELL', 256, 300);
  bx.shadowBlur = 0; bx.font = '600 34px Rajdhani'; bx.fillStyle = '#7fb8ff'; bx.fillText('Li-ion  3.87V  5000mAh', 256, 360);
  bx.strokeStyle = '#2a8cff'; bx.lineWidth = 4; bx.strokeRect(30, 30, 452, 580);
  const bt = new THREE.CanvasTexture(batC); bt.colorSpace = THREE.SRGBColorSpace;
  const bat = new THREE.Mesh(new THREE.BoxGeometry(1.15, .08, 1.45), [M.steel, M.steel, new THREE.MeshStandardMaterial({ map: bt, metalness: .4, roughness: .35 }), M.steel, M.steel, M.steel]); bat.position.set(0, .07, .62); dev.add(bat);
  const flex = new THREE.Mesh(new THREE.BoxGeometry(.18, .012, .5), new THREE.MeshStandardMaterial({ color: 0x1a2c55, metalness: .5, roughness: .3 })); flex.position.set(.45, .1, -.08); dev.add(flex);
  // screws
  for (const [x, z] of [[-.58, -1.38], [.58, -1.38], [.58, -.25], [-.58, -.25]]) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .03, 20), M.chrome); s.position.set(x, .09, z); dev.add(s);
    const sl = new THREE.Mesh(new THREE.BoxGeometry(.06, .01, .012), M.black); sl.position.set(x, .106, z); dev.add(sl);
    if (x > 0 && z < -1) labScrew = s;
  }
  // diagnostic scan plane
  labScan = new THREE.Mesh(new THREE.PlaneGeometry(1.6, .5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uA: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main(){vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 vU; uniform float uA; void main(){ float a = pow(1.-vU.y,4.)*smoothstep(0.,.1,vU.x)*smoothstep(1.,.9,vU.x); gl_FragColor=vec4(vec3(.2,.6,1.)*a*uA*1.5,1.);}' }));
  labScan.position.y = .3; dev.add(labScan);
  // precision screwdriver (local axis +y, tip at origin) held in a pinch grip
  screwdriver = new THREE.Group(); const sdSpin = new THREE.Group(); screwdriver.add(sdSpin);
  const R = .12;
  const hd = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 1.05, 1.5, 40), M.bodyBlue); hd.position.y = 1.2; sdSpin.add(hd);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(.03, 1.3, .02), M.neonW); stripe.position.set(0, 1.2, R); sdSpin.add(stripe);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(R * .9, R, .08, 32), M.chrome); cap.position.y = 1.99; sdSpin.add(cap);
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(.05, R, .16, 32), M.chrome); nose.position.y = .37; sdSpin.add(nose);
  for (let k = 0; k < 3; k++) { const g = new THREE.Mesh(new THREE.TorusGeometry(R * 1.04, .008, 6, 40), M.neon); g.rotation.x = Math.PI / 2; g.position.y = .6 + k * .5; sdSpin.add(g); }
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .32, 16), M.chrome); sh.position.y = .15; sdSpin.add(sh);
  screwdriver.userData.spin = sdSpin;
  handR = buildHand({
    palm: [V3(.5, 2.5, .38), V3(.42, .5, .22), V3(.4, 1, .3)],
    fingers: [
      [V3(.12, 2.3, .52), V3(-R - .1, 1.64, .08), .12, V3(-.3, .5, .6), .14],   // thumb
      [V3(.46, 2.35, .04), V3(R + .09, 1.72, -.1), .115, V3(.6, .5, -.3), .16],  // index
      [V3(.6, 2.2, .3), V3(R + .1, 1.42, .1), .115, V3(.7, .2, .2), .18],      // middle
      [V3(.62, 2.06, .52), V3(.36, 1.55, .44), .105, V3(.6, -.1, .4), .12],    // ring
      [V3(.58, 1.96, .66), V3(.42, 1.66, .6), .09, V3(.5, -.2, .4), .08],     // pinky
    ],
    wrist: [V3(.72, 2.85, .5), V3(1.5, 4.6, 1.1), .34],
  });
  screwdriver.add(handR); lab.add(screwdriver);
  // tweezers (tip at origin, handle toward +z)
  tweezers = new THREE.Group();
  for (const sgn of [-1, 1]) { const arm = capsuleBetween(V3(sgn * .012, 0, 0), V3(sgn * .09, .02, 2.1), .022, M.steel); arm.scale.x = 1.5; arm.scale.z = .5; tweezers.add(arm); }
  handL = buildHand({
    palm: [V3(0, .62, 2.3), V3(.42, .5, .2), V3(0, .4, 1)],
    fingers: [
      [V3(.36, .45, 1.95), V3(.15, .05, 1.2), .12, V3(.6, .4, 0), .12],      // thumb
      [V3(-.22, .62, 2.0), V3(-.15, .1, 1.25), .115, V3(-.5, .6, 0), .16],   // index
      [V3(-.32, .45, 2.05), V3(-.24, -.08, 1.45), .11, V3(-.6, .2, 0), .14], // middle
      [V3(-.3, .3, 2.2), V3(-.2, -.05, 1.8), .1, V3(-.5, -.3, 0), .08],      // ring
    ],
    wrist: [V3(0, .75, 2.6), V3(0, 1.3, 4.4), .34],
  });
  tweezers.add(handL); lab.add(tweezers);
}

// ---------- WALL (final composition) ----------
const wall = new THREE.Group(); scene.add(wall);
const wallPhones = [];
function buildWall() {
  const c = makeCanvas(320, 686), x = c.getContext('2d'); drawWallpaper(x, 320, 686, 3, { noClock: true });
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '900 30px Orbitron'; x.shadowColor = '#2a8cff'; x.shadowBlur = 16; x.fillText('EDU CELL', 160, 330);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const r = rng(31);
  const cols = 5, rows = 4;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    if (i === 2 && (j === 1 || j === 2)) continue; // hero slot / logo
    const p = makeDevice({ tex, bodyMat: (i + j) % 2 ? M.body : M.bodyBlue, cams: 3 });
    const a = (i - 2) * .32, R = 9;
    const tx = Math.sin(a) * R, tz = -3.2 - (R - Math.cos(a) * R), ty = (j - 1.5) * 3.45 + (i % 2 ? .9 : -.4);
    p.userData.target = { pos: V3(tx, ty, tz), rotY: -a * .9 };
    p.userData.from = { pos: V3((r() - .5) * 30, (r() - .5) * 40, -30 - r() * 20), rot: V3((r() - .5) * 8, (r() - .5) * 10, (r() - .5) * 6) };
    p.userData.delay = r() * .5; p.userData.ph = r() * 10;
    wall.add(p); wallPhones.push(p);
  }
}
const shock = new THREE.Mesh(new THREE.RingGeometry(.96, 1, 128), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x6cb8ff).multiplyScalar(3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
scene.add(shock);
const shock2 = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 128), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x1f6fff).multiplyScalar(2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
scene.add(shock2);

// ---------- post processing ----------
const composer = new EffectComposer(renderer);
composer.setPixelRatio(PR); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), .7, .45, .82); composer.addPass(bloom);
composer.addPass(new OutputPass());
const finalPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uCA: { value: 0 }, uVig: { value: 1 }, uGrain: { value: .045 }, uBright: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uCA, uVig, uGrain, uBright; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec2 d = vUv-.5; float ca = (.0015 + uCA)*length(d)*2.;
      vec3 c; c.r = texture2D(tDiffuse, vUv - d*ca).r; c.g = texture2D(tDiffuse, vUv).g; c.b = texture2D(tDiffuse, vUv + d*ca).b;
      float v = smoothstep(1.05, .3, length(d*vec2(1.,.8))); c *= mix(1., v, .75*uVig);
      c += (h(vUv*vec2(2160.,3840.) + fract(uTime*7.13)*100.) - .5)*uGrain;
      gl_FragColor = vec4(c*uBright, 1.); }`,
});
composer.addPass(finalPass);

// ---------- overlay helpers ----------
const $ = id => document.getElementById(id);
function css(el, o = 0, y = 0, blur = 0, sc = 1, ls = null) {
  if (typeof el === 'string') el = $(el);
  el.style.opacity = o.toFixed(3);
  el.style.transform = `translateY(${y.toFixed(1)}px) scale(${sc.toFixed(4)})`;
  el.style.filter = blur > .05 ? `blur(${blur.toFixed(2)}px)` : 'none';
  if (ls !== null) el.style.letterSpacing = ls;
}
// standard "reveal" for text: rises & unblurs in, fades & blurs out
function reveal(el, t, a, b, fi = .35, fo = .3, dy = 40) {
  const i = eo(seg(t, a, a + fi)), o = seg(t, b - fo, b);
  css(el, i * (1 - o), (1 - i) * dy - o * 20, (1 - i) * 12 + o * 10, 1 + (1 - i) * .04);
}

// camera with shake
function setCam(pos, look, shake = 0, t = 0, roll = 0) {
  camera.position.copy(pos);
  if (shake > 0) { camera.position.x += noise1(t * 9, 1) * shake * .12; camera.position.y += noise1(t * 9, 5) * shake * .12; }
  camera.lookAt(look);
  camera.rotateZ(roll + (shake > 0 ? noise1(t * 7, 9) * shake * .02 : 0));
}

// ================= FRAME UPDATE =================
function update(t) {
  pMat.uniforms.uTime.value = t; backdropMat.uniforms.uTime.value = t; finalPass.uniforms.uTime.value = t;
  let streakAmt = 0, streakSpeed = 1, ca = 0, flash = 0, fade = 0, dustAmt = .8, burst = 0, glow = .5;
  const ov = ['s3a', 's3b', 's3c', 'q0', 'q1', 'q2a', 'q2b', 'k0', 'k1', 'k2', 'k3', 'f0', 'f1', 'f2', 'f3', 'sv0', 'sv1', 'sv2', 'sv3', 'sv4'];
  ov.forEach(id => css(id, 0));
  $('s3line').style.opacity = 0; $('fline').style.opacity = 0; $('scrim').style.opacity = 0;
  for (let i = 0; i < 4; i++) $('hud' + i).style.opacity = 0;

  hero.visible = false; tablet.visible = false; logo.visible = false; svc.visible = false; lab.visible = false; wall.visible = false;
  shock.visible = shock2.visible = false; scanRing.visible = scanDisc.visible = false;
  heroPhone.userData.edgeMat.opacity = 0; heroPhone.userData.scrMat.color.setScalar(.85);
  updateHeroScreen(t); updateShards(t);

  // ---------------- SCENE 1–3: hero phone ----------------
  if (t < T.dive + .5) {
    hero.visible = true; hero.position.set(0, 0, 0); hero.rotation.set(0, 0, 0); hero.scale.setScalar(1);
    fade = 1 - seg(t, 0, .35);
    // S1: streak tunnel + phone flying in spinning
    streakAmt = (1 - seg(t, .9, 1.5)) * 1 + .0;
    streakSpeed = lerp(1.4, .3, seg(t, 0, 1.4));
    const a = eo5(seg(t, .2, 1.35));
    heroPhone.position.set(0, lerp(-.6, 0, a), lerp(-26, 0, a));
    heroPhone.rotation.set(lerp(.6, .06, a), lerp(Math.PI * 5, .32, a), lerp(-.4, 0, a));
    heroPhone.userData.edgeMat.opacity = .25 + .75 * (1 - seg(t, 1.2, 2.2));
    let cz = lerp(8.2, 7.4, seg(t, 0, 1.42));
    let shake = 0;
    // S2: crack + slow-mo push-in
    if (t >= T.crack) {
      shake = Math.exp(-(t - T.crack) * 7) * 2.2;
      flash = Math.exp(-(t - T.crack) * 14) * .55;
      ca = Math.exp(-(t - T.crack) * 6) * .01 + seg(t, 1.85, 2.4) * (1 - seg(t, 2.7, 2.9)) * .006;
      heroPhone.rotation.y = lerp(.32, -.18, eio(seg(t, T.crack, T.rebuild)));
      heroPhone.rotation.x = .06 + Math.exp(-(t - T.crack) * 5) * .08;
      cz = lerp(7.4, 5.6, eo(seg(t, T.crack, T.rebuild)));
      glow = .5 - .3 * seg(t, 2.6, 3.4);
    }
    // S3: spin + rebuild + logo
    if (t >= T.rebuild) {
      const sp = eio(seg(t, T.rebuild, 4.45));
      heroPhone.rotation.y = lerp(-.18, Math.PI * 2 + .22, sp);
      heroPhone.rotation.x = lerp(.06, -.04, sp);
      const lay = eio(seg(t, 3.75, 4.6));
      heroPhone.position.set(0, lerp(0, .12, lay), 0);
      hero.scale.setScalar(lerp(1, .7, lay));
      cz = lerp(5.6, 9.2, eio(seg(t, T.rebuild, 4.7)));
      scanRing.visible = scanDisc.visible = t < 4.45;
      const sy = lerp(1.8, -1.8, eio(seg(t, 3.62, 4.35)));
      scanRing.position.y = scanDisc.position.y = sy; scanRing.material.opacity = win(t, 3.6, 4.45, .1, .15); scanDisc.material.opacity = .25 * scanRing.material.opacity;
      heroPhone.userData.edgeMat.opacity = win(t, 3.6, 5.2, .2, .8);
      streakAmt = Math.max(streakAmt, win(t, 3.55, 4.3, .1, .4) * .5); streakSpeed = .5;
      glow = .25 + .45 * seg(t, 3.6, 4.4);
      // hero idle drift
      if (t > 4.45) { heroPhone.rotation.y = .22 + Math.sin((t - 4.45) * .6) * .18; heroPhone.rotation.x = -.04 + Math.sin((t - 4.45) * .4) * .04; }
      // tablet joins at "tablets"
      if (t > T.cel - .2) {
        tablet.visible = true; const tb = eo5(seg(t, T.cel - .1, T.tab + .1));
        heroPhone.position.x = lerp(0, .62, eo(seg(t, T.cel - .1, T.cel + .6)));
        tablet.position.set(lerp(-4.5, -.78, tb), lerp(-.2, .18, tb), lerp(-2, -.6, tb));
        tablet.rotation.set(lerp(.3, -.02, tb), lerp(-2.2, .32 + Math.sin(t * .6) * .06, tb), lerp(.4, 0, tb));
        tablet.userData.edgeMat.opacity = .6 * win(t, T.cel, T.dive, .4, .3);
        drawWallpaper(tabCtx, 900, 1240, t, {}); tabTex.needsUpdate = true;
      }
      // logo
      logo.visible = true;
      const lg = seg(t, T.logo, T.logo + .5);
      logo.position.set(0, 2.08, lerp(-1.2, 0, eo5(lg)));
      logo.rotation.set(lerp(-.25, 0, eo5(lg)) + Math.sin(t * .7) * .03, Math.sin(t * .5) * .07, 0);
      logo.scale.setScalar(lerp(.85, 1, eo5(lg)) * 2.45 / logo.userData.width);
      // neon ignition flicker
      const fl = [0, 1, .1, 1, .3, 1, 1];
      const fi = Math.min(fl.length - 1, Math.floor(seg(t, T.logo, T.logo + .45) * fl.length));
      const ign = t < T.logo ? 0 : fl[fi];
      logoFrontMat.emissiveIntensity = .85 * ign + .02; logoSideMat.emissiveIntensity = .6 * ign;
      logoFrontMat.opacity = 1; logoGlow.material.uniforms.uA.value = .5 * ign;
      logo.userData.bar.scale.x = eo(seg(t, T.logo + .3, T.logo + 1.1)) + .001;
      logo.userData.tick.position.x = Math.sin(t * 1.6) * logo.userData.width * .4;
      logo.userData.tick.visible = t > T.logo + 1;
      if (t < T.logo) logo.visible = false;
      // texts
      const end = T.dive + .1;
      reveal('s3a', t, T.assist - .05, end); reveal('s3b', t, T.esp - .1, end); reveal('s3c', t, T.cel, end);
      const ln = eo(seg(t, T.esp + .1, T.esp + .8)) * (1 - seg(t, end - .3, end));
      $('s3line').style.opacity = ln; $('s3line').style.transform = `scaleX(${ln})`;
    }
    // DIVE into screen → services
    if (t >= T.dive) {
      const dv = ei(seg(t, T.dive, T.sv[0] - .1));
      cz = lerp(9.2, 1.0, dv);
      logo.position.y += dv * 3; tablet.position.x -= dv * 3;
      streakAmt = dv * 1.2; streakSpeed = 2;
      flash = Math.max(flash, seg(t, T.sv[0] - .32, T.sv[0] - .12) * 1);
    }
    const look = V3(lerp(0, heroPhone.position.x * hero.scale.x, seg(t, T.dive, T.sv[0])), t >= T.dive ? .12 * .7 : 0, 0);
    const cpos = V3(look.x + Math.sin(t * .4) * .25 * (1 - seg(t, T.dive, T.sv[0])), look.y + Math.sin(t * .3) * .12, cz);
    setCam(cpos, look, shake, t);
  }

  // ---------------- SCENE 4: services ----------------
  if (t >= T.sv[0] - .12 && t < T.lab) {
    svc.visible = true;
    const starts = T.sv, moveDur = .42;
    // camera x follows icons with quick eased moves
    let cx = 0;
    for (let i = 1; i < 5; i++) cx += SVC_DX * eio(seg(t, starts[i] - moveDur * .8, starts[i] + moveDur * .2));
    const moving = [1, 2, 3, 4].reduce((m, i) => Math.max(m, win(t, starts[i] - moveDur * .8, starts[i] + moveDur * .2, .15, .15)), 0);
    streakAmt = moving * .7 + (1 - seg(t, starts[0] - .1, starts[0] + .4)) * .8; streakSpeed = 1.6;
    ca = moving * .006;
    const intro = eo5(seg(t, starts[0] - .12, starts[0] + .5));
    const cpos = V3(cx + Math.sin(t * .9) * .35, 60 + .3 + lerp(1.2, 0, intro), lerp(2.5, 6.6, intro) + Math.sin(t * .7) * .2);
    setCam(cpos, V3(cx, 60 - .35, 0), 0, t, Math.sin(t * .8) * .02);
    flash = Math.max(flash, (1 - seg(t, starts[0] - .12, starts[0] + .15)) * 1);
    glow = .9;
    svcIcons.forEach(({ g, icon }, i) => {
      const a = starts[i], b = i < 4 ? starts[i + 1] : T.lab;
      const ap = eo5(seg(t, a - .25, a + .35));
      icon.rotation.y = Math.sin(t * .9 + i) * .35 + (1 - ap) * 2.5;
      icon.position.y = .25 + Math.sin(t * 1.4 + i) * .05; icon.scale.setScalar(lerp(.4, 1, ap));
      // overlay label
      reveal('sv' + i, t, a - .05, b - .02, .3, .22, 50);
    });
    const I = svcIcons.map(s => s.icon);
    I[0].userData.gear.rotation.z = t * 1.6; I[0].userData.gear2.rotation.z = -t * 2.6;
    { const p = eo5(seg(t, starts[1] + .05, starts[1] + .6)); const pn = I[1].userData.panel; pn.position.set(lerp(.9, 0, p), lerp(.5, 0, p), lerp(1.1, .072, p)); pn.rotation.set(lerp(-.6, 0, p), lerp(-1.2, 0, p), lerp(.3, 0, p));
      I[1].userData.phone.userData.edgeMat.opacity = .3 + 2 * Math.exp(-Math.max(0, t - starts[1] - .6) * 5) * (t > starts[1] + .6 ? 1 : 0); }
    I[3].userData.ring.geometry.dispose(); I[3].userData.ring.geometry = new THREE.TorusGeometry(.95, .025, 8, 160, Math.max(.01, Math.PI * 2 * eio(seg(t, starts[3], starts[4] - .2))));
    I[3].userData.ring.rotation.z = Math.PI / 2;
    { const u = eo5(seg(t, starts[4] + .55, starts[4] + 1.0)); const sh = I[4].userData.sh; sh.position.y = .3 + u * .28; sh.rotation.y = u * 1.1;
      const ck = eo(seg(t, starts[4] + .9, starts[4] + 1.2)); I[4].userData.check.scale.setScalar(ck + .001); }
    for (let i = 0; i < 4; i++) $('hud' + i).style.opacity = .8 * intro * (1 - seg(t, T.lab - .3, T.lab));
  }

  // ---------------- SCENE 5: technician (lab) ----------------
  if (t >= T.lab - .05 && t < T.s6a) {
    lab.visible = true; lab.position.set(0, -60, 0);
    const lt = t - T.lab, L = T.s6a - T.lab;
    const intro = eo5(seg(t, T.lab - .05, T.lab + .6));
    flash = Math.max(flash, (1 - seg(t, T.lab - .05, T.lab + .2)) * .9);
    streakAmt = (1 - intro) * .8;
    // camera: continuous macro moves
    const p1 = V3(4.4, 4.0, 4.4), p2 = V3(2.9, 2.2, 1.1), p3 = V3(-2.9, 2.3, 1.6), p4 = V3(.3, 5.6, 3.7);
    const k1 = eio(seg(t, T.lab, T.q[1] - .1)), k2 = eio(seg(t, T.q[1] - .1, T.q[2])), k3 = eio(seg(t, T.q[2], T.s6a));
    const cp = p1.clone().lerp(p2, k1).lerp(p3, k2).lerp(p4, k3);
    const lk = V3(.2, 1.0, -.8).lerp(V3(.6, 1.0, -1.35), k1).lerp(V3(.1, .5, -.6), k2).lerp(V3(0, 0, -.2), k3);
    cp.y += lerp(1.5, 0, intro);
    setCam(cp.add(lab.position), lk.add(lab.position), 0, t);
    // screwdriver turning the screw
    const sp = labScrew.position;
    const lift = .01 + .35 * (1 - eo(seg(t, T.lab, T.lab + 1.0)));
    screwdriver.position.set(sp.x, sp.y + .015 + lift, sp.z); screwdriver.rotation.set(-.1, Math.PI / 2 + .3, .12, 'YXZ');
    const twist = Math.max(0, t - T.lab - 1.0) * 5;
    screwdriver.userData.spin.rotation.y = twist; labScrew.rotation.y = twist;
    // tweezers lift the chip
    const tw = eio(seg(t, T.q[1] - .2, T.q[1] + 1.0)), tw2 = eio(seg(t, T.q[2] + .4, T.q[2] + 1.4));
    const cpos = V3(.32, .085 + tw * .3 - tw2 * .3, -.62);
    labChip.position.copy(cpos);
    const tin = eo(seg(t, T.lab + .3, T.q[1] - .2));
    tweezers.position.set(cpos.x - .02 - (1 - tin) * 1.2, cpos.y + .03 + (1 - tin) * .6, cpos.z);
    tweezers.rotation.set(-.42, -1.85, 0, 'YXZ');
    labScan.material.uniforms.uA.value = win(t, T.q[2] - .3, T.q[2] + 1.6, .2, .4);
    labScan.position.z = lerp(-1.6, 1.4, seg(t, T.q[2] - .3, T.q[2] + 1.6));
    dustAmt = 1; glow = .6;
    reveal('q0', t, T.q[0] - .05, T.q[1] - .05, .3, .25); reveal('q1', t, T.q[1] - .05, T.q[2] - .05, .3, .25);
    reveal('q2a', t, T.q[2] - .05, T.s6a + .05, .3, .2); reveal('q2b', t, T.q[2] + .15, T.s6a + .05, .3, .2);
    for (let i = 0; i < 4; i++) $('hud' + i).style.opacity = .8 * intro * (1 - seg(t, T.s6a - .2, T.s6a));
  }

  // ---------------- SCENE 6a: Quebrou? Travou? Parou? ----------------
  if (t >= T.s6a && t < T.conte) {
    hero.visible = true; hero.scale.setScalar(1); hero.position.set(0, 0, 0); hero.rotation.set(0, 0, 0);
    flash = Math.max(flash, (1 - seg(t, T.s6a, T.s6a + .18)) * .9);
    const beats = [T.s6a, T.k[1], T.k[2]];
    const bi = t < T.k[1] ? 0 : t < T.k[2] ? 1 : 2;
    const bt = t - beats[bi];
    const angles = [[.35, .1, 5.4], [-.45, -.05, 5.0], [.1, .18, 6.2]];
    const [ry, rx, cz0] = angles[bi];
    heroPhone.position.set(0, -.45, 0);
    heroPhone.rotation.set(rx + bt * .03, ry + bt * .12 * (bi === 1 ? -1 : 1), bi === 2 ? -seg(t, T.k[2] + .1, T.conte) * .12 : 0);
    const czz = cz0 - eo(Math.min(1, bt / 1.2)) * .7;
    let shake = 0;
    if (t >= T.k[0]) shake = Math.exp(-(t - T.k[0]) * 8) * 2 * (bi === 0 ? 1 : 0);
    if (bi === 1) { shake = Math.exp(-bt * 9) * 1.2; ca = .012 * (1 - seg(t, T.k[1] + .2, T.k[2])) + .004; }
    if (bi === 2) { shake = Math.exp(-bt * 9) * .8; glow = .5 - .4 * seg(t, T.k[2] + .1, T.conte); }
    flash = Math.max(flash, Math.exp(-Math.max(0, t - T.k[0]) * 12) * .5 * (t >= T.k[0] ? 1 : 0) * (bi === 0 ? 1 : 0), bi > 0 ? Math.exp(-bt * 14) * .4 : 0);
    setCam(V3(Math.sin(t * .5) * .3, -.1, czz), V3(0, -.35, 0), shake, t, (bi - 1) * .04);
    reveal('k0', t, T.k[0] - .04, T.k[1] - .02, .18, .12, 80); reveal('k1', t, T.k[1] - .04, T.k[2] - .02, .18, .12, 80); reveal('k2', t, T.k[2] - .04, T.conte, .2, .14, 80);
    streakAmt = 0; dustAmt = .5;
  }

  // ---------------- SCENE 6b: CONTE COM A EDU CELL + final ----------------
  if (t >= T.conte) {
    hero.visible = true; wall.visible = true;
    const ft = t - T.conte;
    flash = Math.max(flash, Math.exp(-ft * 10) * .7);
    // hero phone: repaired, retreats into the wall slot
    const ret = eio(seg(t, T.conte + .15, T.logoF + .1));
    heroPhone.position.set(0, lerp(-.45, -2.125, ret), lerp(0, -3.2, ret));
    heroPhone.rotation.set(lerp(.1, 0, ret), lerp(Math.PI * 2 + .1, 0, eio(seg(t, T.conte, T.logoF))), 0);
    heroPhone.userData.edgeMat.opacity = 1 - ret * .6;
    heroPhone.userData.scrMat.color.setScalar(lerp(.85, .35, seg(t, T.logoF, T.logoF + 1)));
    wallPhones.forEach((p, i) => {
      const u = p.userData, k = eo5(seg(t, T.conte + .1 + u.delay, T.logoF + .2 + u.delay * .8));
      p.position.copy(u.from.pos).lerp(u.target.pos, k); p.position.y += Math.sin(t * .8 + u.ph) * .06 * k;
      p.rotation.set(u.from.rot.x * (1 - k) + Math.sin(t * .5 + u.ph) * .03, u.from.rot.y * (1 - k) + u.target.rotY * k, u.from.rot.z * (1 - k));
      p.userData.edgeMat.opacity = .35 * k;
      p.userData.scrMat.color.setScalar(lerp(1, .5, seg(t, T.logoF, T.logoF + 1)));
    });
    // camera pull back
    const pb = eio(seg(t, T.conte, T.logoF + .4));
    const settle = eo(seg(t, T.logoF, T.end));
    const shake = t > T.logoF ? Math.exp(-(t - T.logoF) * 6) * 2.2 : 0;
    setCam(V3(Math.sin(t * .35) * .5 * (1 - settle * .5), lerp(-.3, .05, pb), lerp(5.4, 10.5, pb) - settle * .6), V3(0, lerp(-.3, -.1, pb), -1), shake, t);
    reveal('k3', t, T.conte - .02, T.logoF + .02, .3, .15, 50);
    // logo slam
    if (t >= T.logoF - .3) {
      logo.visible = true;
      const s = seg(t, T.logoF - .3, T.logoF);
      const z = lerp(7, 0, ei(s));
      logo.position.set(0, .3, z + Math.sin(t * .6) * .05);
      logo.rotation.set(Math.sin(t * .5) * .04, Math.sin(t * .4) * .08 + (1 - s) * .6, 0);
      const bounce = t > T.logoF ? 1 + Math.exp(-(t - T.logoF) * 6) * Math.sin((t - T.logoF) * 22) * .06 : 1;
      logo.scale.setScalar(2.75 / logo.userData.width * bounce);
      logoFrontMat.emissiveIntensity = .85 + Math.exp(-Math.max(0, t - T.logoF) * 3) * 2;
      logoSideMat.emissiveIntensity = .6; logoGlow.material.uniforms.uA.value = .6;
      logo.userData.bar.scale.x = eo(seg(t, T.logoF + .2, T.logoF + .9)) + .001;
      logo.userData.tick.visible = t > T.logoF + .9; logo.userData.tick.position.x = Math.sin(t * 1.6) * logo.userData.width * .4;
      if (t >= T.logoF) {
        flash = Math.max(flash, Math.exp(-(t - T.logoF) * 9) * .95);
        const st = t - T.logoF;
        shock.visible = shock2.visible = st < 1.6;
        shock.position.set(0, .3, -.2); shock2.position.set(0, .3, -.4);
        shock.scale.setScalar(.5 + eo(seg(st, 0, 1.2)) * 9); shock.material.opacity = 1 - seg(st, 0, 1.2);
        shock2.scale.setScalar(.3 + eo(seg(st, .08, 1.5)) * 7); shock2.material.opacity = (1 - seg(st, .08, 1.5)) * .8;
        burst = eo(seg(st, 0, 1.5)) * (1 - seg(st, 1, 4)) * .8;
        ca = Math.exp(-st * 6) * .015;
        streakAmt = Math.exp(-st * 3) * .6; streakSpeed = 1;
      }
    }
    // final copy
    $('scrim').style.opacity = seg(t, T.logoF, T.logoF + .8).toFixed(3);
    reveal('f0', t, T.logoF + .35, 99, .5, .1, 30);
    const ln = eo(seg(t, T.logoF + .6, T.logoF + 1.3)); $('fline').style.opacity = ln; $('fline').style.transform = `scaleX(${ln})`;
    reveal('f1', t, T.f1 - .05, 99, .5, .1, 30);
    reveal('f2', t, T.f2 - .05, 99, .5, .1, 30);
    const f3 = seg(t, T.f3, T.f3 + .5); css('f3', eo(f3), (1 - eo(f3)) * 40, (1 - f3) * 10, lerp(.9, 1, back(f3)));
    glow = .9; dustAmt = 1;
    fade = seg(t, T.end - .45, T.end);
  }

  updateStreaks(t, streakAmt, streakSpeed);
  pMat.uniforms.uAmt.value = dustAmt; pMat.uniforms.uBurst.value = burst;
  backdropMat.uniforms.uGlow.value = glow;
  backdrop.position.copy(camera.position);
  dust.position.set(camera.position.x * .0, camera.position.y, 0);
  finalPass.uniforms.uCA.value = ca;
  $('flash').style.opacity = Math.min(1, flash).toFixed(3);
  $('fade').style.opacity = fade.toFixed(3);
}

window.renderAt = async (t) => { update(t); composer.render(); return true; };
window.DUR = DUR;

(async () => {
  await Promise.all(['900 40px Orbitron', '700 40px Orbitron', '500 40px Orbitron', '500 40px Rajdhani', '700 40px Rajdhani', '600 40px Montserrat', '800 40px Montserrat'].map(f => document.fonts.load(f)));
  await loadFont();
  buildLogo(); buildServices(); buildLab(); buildWall();
  // warm-up compile
  for (const tt of [0.5, 2, 5, 12, 14, 16.5, 19, 24, 28, 33]) { update(tt); composer.render(); }
  window.ready = true;
})().catch(e => { console.error(e); window.loadError = String(e.stack || e); });
