/* Ourocard · Colecione momentos — timeline determinística.
 * Todo o visual é função pura do tempo: render(t). Isso permite play/pausa,
 * scrub, velocidade e exportação quadro a quadro (tools/render-mp4.mjs). */
(() => {
  'use strict';

  const W = 1920, H = 1080;
  const TL = window.TL;
  const DURATION = TL.duration;
  const params = new URLSearchParams(location.search);
  const RENDER_MODE = params.has('render');
  const REDUCED = !RENDER_MODE && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- utilitários ----------
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const prog = (t, a, b) => clamp((t - a) / (b - a));
  const lerp = (a, b, p) => a + (b - a) * p;
  const ease = {
    out: p => 1 - Math.pow(1 - p, 3),
    in: p => p * p * p,
    inOut: p => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
    outBack: p => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); },
    outExpo: p => (p === 1 ? 1 : 1 - Math.pow(2, -10 * p)),
  };
  // Movimento: com prefers-reduced-motion, deslocamentos viram corte seco (as opacidades continuam suaves).
  const mv = p => (REDUCED ? (p > 0 ? 1 : 0) : p);
  const $ = id => document.getElementById(id);
  const css = (el, props) => { if (el) Object.assign(el.style, props); };

  /** Polígono CSS da região {nx*x + ny*y <= c} recortada ao palco (Sutherland–Hodgman, 1 plano). */
  function halfPlane(nx, ny, c) {
    const pts = [[0, 0], [W, 0], [W, H], [0, H]];
    const inside = p => nx * p[0] + ny * p[1] <= c;
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const ia = inside(a), ib = inside(b);
      if (ia) out.push(a);
      if (ia !== ib) {
        const da = nx * a[0] + ny * a[1] - c, db = nx * b[0] + ny * b[1] - c;
        const k = da / (da - db);
        out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
      }
    }
    if (out.length < 3) return 'polygon(0 0, 0 0, 0 0)';
    return 'polygon(' + out.map(p => `${p[0].toFixed(1)}px ${p[1].toFixed(1)}px`).join(',') + ')';
  }
  // Normal perpendicular à diagonal do letreiro da fachada
  const NL = Math.hypot(1.4, 1), NX = 1.4 / NL, NY = 1 / NL;
  const CMAX = NX * W + NY * H;

  // ---------- retângulos ciano (desenho por stroke-dashoffset) ----------
  const RECTS = [
    { id: 'rectA', x: 560, y: 650, r: -32, w: 300, h: 440, rx: 22 },
    { id: 'rectB', x: 1310, y: 770, r: 30, w: 520, h: 420, rx: 24 },
    { id: 'rectC', x: 1660, y: 240, r: -12, w: 260, h: 190, rx: 18 },
  ];
  RECTS.forEach(r => { r.len = 2 * (r.w + r.h) - (8 - 2 * Math.PI) * r.rx; });

  // ---------- câmera da cena de detalhes (coordenadas da imagem 1024×748) ----------
  const OVERVIEW = { c: [512, 374], z: 1.35 };
  const STOPS = [
    { c: [520, 100], z: 2.4 },  // identificação do banco emissor
    { c: [230, 195], z: 2.4 },  // chip de identificação
    { c: [790, 320], z: 2.4 },  // identificação da bandeira
    { c: [260, 370], z: 2.4 },  // nome do titular
    { c: [300, 460], z: 2.4 },  // número do cartão
    { c: [330, 580], z: 2.4 },  // data de validade
    { c: [720, 610], z: 2.4 },  // CVV / código de segurança
  ];
  function camera(t) {
    const { intro, d0, step, move, pullOut } = TL.detail;
    if (t < d0) {
      const p = ease.out(mv(prog(t, intro[0], intro[1])));
      return { c: OVERVIEW.c, z: lerp(1.15, OVERVIEW.z, p) };
    }
    const endStops = d0 + step * STOPS.length;
    if (t < endStops) {
      const i = Math.floor((t - d0) / step);
      const from = i === 0 ? OVERVIEW : STOPS[i - 1];
      const to = STOPS[i];
      const p = ease.inOut(mv(prog(t, d0 + step * i, d0 + step * i + move)));
      return { c: [lerp(from.c[0], to.c[0], p), lerp(from.c[1], to.c[1], p)], z: lerp(from.z, to.z, p) };
    }
    const last = STOPS[STOPS.length - 1];
    const p = ease.inOut(mv(prog(t, endStops, endStops + pullOut)));
    return { c: [lerp(last.c[0], OVERVIEW.c[0], p), lerp(last.c[1], OVERVIEW.c[1], p)], z: lerp(last.z, OVERVIEW.z, p) };
  }

  // ---------- RENDER ----------
  const covers = Array.from(document.querySelectorAll('.cover'));
  const dots = Array.from(document.querySelectorAll('#dots i'));

  function render(t) {
    const I = TL.intro, D = TL.detail, O = TL.outro;
    const SPLIT = D.intro[0] + 1;   // antes: cena do produto; depois: encerramento

    // ===== Fundo amarelo (abertura e encerramento) =====
    css($('scAmarelo'), { display: 'block', opacity: prog(t, I.fade[0], I.fade[1]) });

    // retângulos ciano: desenhados na abertura e de novo no encerramento
    RECTS.forEach((r, i) => {
      const el = $(r.id);
      const t0 = (t < SPLIT ? I.rects : O.rects) + i * 0.18;
      const d = ease.inOut(prog(t, t0, t0 + 1.5));
      const drift = REDUCED ? 0 : Math.sin(t * 0.35 + i) * 3;
      el.setAttribute('transform', `translate(${r.x} ${r.y}) rotate(${r.r + drift})`);
      el.setAttribute('stroke-dasharray', r.len);
      el.setAttribute('stroke-dashoffset', r.len * (1 - d));
    });

    // título "Colecione momentos": sobe dentro da máscara
    let yCol, yMom;
    if (t < SPLIT) {
      yCol = lerp(110, 0, ease.out(mv(prog(t, I.colecione, I.colecione + 0.8)))) - 115 * ease.in(mv(prog(t, I.titleOut, I.titleOut + 0.7)));
      yMom = lerp(110, 0, ease.out(mv(prog(t, I.momentos, I.momentos + 0.8)))) - 115 * ease.in(mv(prog(t, I.titleOut + 0.1, I.titleOut + 0.8)));
    } else {
      yCol = lerp(110, 0, ease.out(mv(prog(t, O.colecione, O.colecione + 0.8))));
      yMom = lerp(110, 0, ease.out(mv(prog(t, O.momentos, O.momentos + 0.8))));
    }
    // layout do título: à esquerda na abertura; centralizado (como na referência) no encerramento
    const L = t < SPLIT ? { x: 190, y: 400, k: 2.0 } : { x: 640, y: 94, k: 1.6 };
    css($('mColecione'), { left: L.x + 'px', top: L.y + 'px', width: 268 * L.k + 'px', height: 54 * L.k + 'px' });
    css($('mMomentos'), { left: L.x + 'px', top: L.y + 50 * L.k + 'px', width: 426 * L.k + 'px', height: 71 * L.k + 'px' });
    css($('colecione'), { transform: `translateY(${yCol}%)` });
    css($('momentos'), { transform: `translateY(${yMom}%)` });

    // chamada "Cartão do BB. Peça e Use." (encerramento)
    const pc = ease.out(mv(prog(t, O.chamada[0], O.chamada[1])));
    css($('chamada'), { transform: `translateX(${lerp(-104, 0, pc)}%)` });

    // cartão preto herói (abertura)
    const hero = $('hero');
    if (t >= I.heroIn[0] - 0.1 && t < I.heroOut[1] + 0.2) {
      const pin = ease.out(mv(prog(t, I.heroIn[0], I.heroIn[1])));
      const pout = ease.in(mv(prog(t, I.heroOut[0], I.heroOut[1])));
      const idle = REDUCED ? 0 : 1;
      const y = lerp(950, 0, pin) + idle * 14 * Math.sin(t * 1.3) - 120 * pout;
      const rx = lerp(35, 0, pin) + idle * 3 * Math.sin(t * 0.9);
      const ry = lerp(-60, 0, pin) + idle * 10 * Math.sin(t * 1.1);
      const rz = lerp(-30, 0, pin) + idle * 3 * Math.sin(t * 0.8);
      const sc = lerp(0.8, 1, pin) * lerp(1, 1.7, pout);
      css(hero, { display: 'block', transform: `translate3d(0,${y}px,0) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${sc})` });
      shine($('shine1'), t, I.shine[0], I.shine[1]);
    } else css(hero, { display: 'none' });

    // grupo de cartões (encerramento)
    const cl = $('cluster');
    if (t >= O.cluster[0] - 0.6) {
      const p = ease.out(mv(prog(t, O.cluster[0], O.cluster[1])));
      const f = REDUCED ? 0 : 10 * Math.sin((t - O.cluster[1]) * 1.2) * prog(t, O.cluster[1] - 0.4, O.cluster[1] + 0.6);
      css(cl, { display: 'block', transform: `translateY(${lerp(900, 0, p) + f}px) rotate(${lerp(10, 0, p)}deg)` });
      const [sa, sb] = O.shines;
      shine($('shine2'), t, ...(t < (sa[1] + sb[0]) / 2 ? sa : sb));
    } else css(cl, { display: 'none' });

    // ===== Detalhes do cartão =====
    const scD = $('scDetalhes');
    const show = t >= I.circle[0] && t < D.wipe[1];
    css(scD, { display: show ? 'block' : 'none' });
    if (show) {
      if (t < I.circle[1]) {
        const r = ease.inOut(prog(t, I.circle[0], I.circle[1])) * 1700;
        scD.style.clipPath = `circle(${r}px at 1430px 540px)`;
      } else if (t >= D.wipe[0]) {
        scD.style.clipPath = halfPlane(NX, NY, (1 - ease.inOut(prog(t, D.wipe[0], D.wipe[1]))) * CMAX);
      } else scD.style.clipPath = 'none';

      const cam = camera(t);
      css($('diag'), {
        transform: `translate(${W / 2 - cam.c[0] * cam.z}px,${H / 2 - cam.c[1] * cam.z}px) scale(${cam.z})`,
        opacity: prog(t, D.intro[0], D.intro[0] + 0.8),
      });
      covers.forEach((cv, i) => {
        const a = revealAt(i);
        cv.style.transform = `scaleX(${1 - ease.out(prog(t, a, a + 0.55))})`;
      });
      dots.forEach((d, i) => d.classList.toggle('on', t >= revealAt(i)));
      const endStops = D.d0 + D.step * STOPS.length;
      css($('dots'), { opacity: prog(t, D.d0 - 0.3, D.d0) * (1 - prog(t, endStops, endStops + 0.5)) });
    }
  }
  const revealAt = i => TL.detail.d0 + TL.detail.step * i + TL.detail.move - 0.15;

  function shine(el, t, a, b) {
    if (!el) return;
    const p = prog(t, a, b);
    el.style.backgroundPosition = `${lerp(100, 0, ease.inOut(p))}% 0`;
    el.style.opacity = p > 0 && p < 1 ? 1 : 0;
  }

  // ---------- fallback de assets ----------
  function fallback(img) {
    const d = document.createElement('div');
    d.className = 'fallback';
    d.textContent = (img.dataset.fallback || 'Imagem') + ' (asset não carregado)';
    const cs = getComputedStyle(img);
    Object.assign(d.style, { left: cs.left, top: cs.top, width: cs.width, height: cs.height, position: 'absolute' });
    d.id = img.id;
    img.replaceWith(d);
  }
  const imgs = Array.from(document.querySelectorAll('img.asset'));
  const assetsReady = Promise.all(imgs.map(img => new Promise(res => {
    const done = () => res();
    if (img.complete) { if (!img.naturalWidth) fallback(img); return done(); }
    img.addEventListener('load', () => (img.decode ? img.decode().catch(() => {}).then(done) : done()));
    img.addEventListener('error', () => { fallback(img); done(); });
  })));

  // ---------- modo exportação ----------
  if (RENDER_MODE) {
    document.body.classList.add('render');
    window.DURATION = DURATION;
    window.assetsReady = assetsReady;
    window.seek = t => { render(t); return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); };
    render(0);
    return;
  }

  // ---------- player ----------
  const stage = $('stage'), wrap = $('stageWrap');
  function fit() {
    const s = Math.min(wrap.clientWidth / W, wrap.clientHeight / H);
    stage.style.transform = `translate(-50%,-50%) scale(${s})`;
  }
  addEventListener('resize', fit); fit();

  // Navegadores bloqueiam áudio sem um clique: o player começa pausado e toca ao apertar ▶.
  let t = REDUCED ? DURATION - 1 : 0, playing = false, speed = 1, last = null;
  const audio = $('audio');
  const btnPlay = $('btnPlay'), scrub = $('scrub'), timeEl = $('time');

  function ui() {
    btnPlay.textContent = playing ? '❚❚' : '▶';
    btnPlay.setAttribute('aria-label', playing ? 'Pausar' : 'Iniciar');
    scrub.value = Math.round((t / DURATION) * 1000);
    timeEl.textContent = t.toFixed(1).replace('.', ',') + ' s';
  }
  function frame(now) {
    if (playing) {
      if (last !== null) t += ((now - last) / 1000) * speed;
      if (t >= DURATION) { t = DURATION; playing = false; }
    }
    last = playing ? now : null;
    syncAudio();
    render(t); ui();
    requestAnimationFrame(frame);
  }
  // Áudio segue o relógio da animação (corrige deriva > 120 ms)
  function syncAudio() {
    if (!audio || audio.error) return;
    if (playing && t < DURATION) {
      if (audio.playbackRate !== speed) audio.playbackRate = speed;
      if (Math.abs(audio.currentTime - t) > 0.12) audio.currentTime = t;
      if (audio.paused) audio.play().catch(() => {});
    } else if (!audio.paused) audio.pause();
  }
  $('btnMute').addEventListener('click', e => {
    audio.muted = !audio.muted;
    e.currentTarget.textContent = audio.muted ? '🔇' : '🔊';
    e.currentTarget.setAttribute('aria-label', audio.muted ? 'Ativar som' : 'Silenciar');
  });
  const toggle = () => { if (!playing && t >= DURATION) t = 0; playing = !playing; };
  btnPlay.addEventListener('click', toggle);
  $('btnRestart').addEventListener('click', () => { t = 0; playing = true; });
  scrub.addEventListener('input', () => { t = (scrub.value / 1000) * DURATION; });
  $('speed').addEventListener('change', e => { speed = parseFloat(e.target.value); });
  $('btnFull').addEventListener('click', () => {
    const el = document.querySelector('.player');
    if (document.fullscreenElement) document.exitFullscreen(); else el.requestFullscreen && el.requestFullscreen();
  });
  addEventListener('keydown', e => {
    if (e.code === 'Space' && !/INPUT|SELECT|BUTTON/.test(e.target.tagName)) { e.preventDefault(); toggle(); }
  });
  assetsReady.then(() => { last = null; requestAnimationFrame(frame); });
})();
