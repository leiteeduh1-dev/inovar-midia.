"""Gera os efeitos sonoros (sintetizados, sem samples de terceiros) e mixa com a narração.

Lê as marcações de tempo de timeline.js, para o som cair no mesmo quadro da animação.
Saídas em assets/audio/:
  efeitos.wav  só os efeitos (para edição)
  trilha.wav   narração + efeitos, masterizada
  trilha.m4a   versão AAC usada pela prévia e pelo MP4
Uso (de dentro de ourocard-motion/):  python3 tools/gerar_audio.py
Requer: numpy e ffmpeg.
"""
import json, re, subprocess, wave
import numpy as np

SR = 48000
rng = np.random.default_rng(7)
TL = json.loads(re.search(r"window\.TL\s*=\s*(\{.*\});", open("timeline.js", encoding="utf-8").read(), re.S).group(1))
DUR = TL["duration"]
N = int(DUR * SR)
mix = np.zeros((N, 2))


# ---------- blocos de síntese ----------
def env_ar(n, a, r_curve=4.0):
    """Envelope ataque (fração a) + queda exponencial."""
    x = np.linspace(0, 1, n)
    at = max(1, int(n * a))
    e = np.ones(n)
    e[:at] = np.linspace(0, 1, at) ** 2
    e[at:] = np.exp(-r_curve * np.linspace(0, 1, n - at))
    return e


def lowpass_sweep(sig, f0, f1, q=0.0):
    """Filtro de 1 polo com corte variando de f0 a f1 (Hz) ao longo do sinal."""
    fc = np.geomspace(f0, f1, len(sig))
    a = np.exp(-2 * np.pi * fc / SR)
    out = np.empty_like(sig)
    y = 0.0
    for i, (x, ai) in enumerate(zip(sig, a)):
        y = (1 - ai) * x + ai * y
        out[i] = y
    return out


def place(sig, t, gain=1.0, pan=0.0):
    """Coloca mono (ou estéreo) no tempo t (s). pan -1..1 (pode ser array)."""
    i = int(t * SR)
    if i >= N:
        return
    if sig.ndim == 1:
        p = np.clip(pan, -1, 1)
        l = sig * np.cos((p + 1) * np.pi / 4)
        r = sig * np.sin((p + 1) * np.pi / 4)
        sig = np.stack([l, r], 1)
    n = min(len(sig), N - i)
    mix[i:i + n] += sig[:n] * gain


def whoosh(dur, f0=300, f1=5000, pan_from=-0.6, pan_to=0.6, peak=0.55):
    n = int(dur * SR)
    noise = rng.standard_normal(n)
    up = lowpass_sweep(noise, f0, f1)
    hp = up - lowpass_sweep(up, 120, 400)          # tira o grave embolado
    e = np.sin(np.pi * np.linspace(0, 1, n) ** 0.8) ** 2
    e = e ** (1 / max(peak, 0.1))
    return hp * e / (np.abs(hp).max() + 1e-9), np.linspace(pan_from, pan_to, n)


def shimmer(dur=1.4, base=2400):
    n = int(dur * SR)
    out = np.zeros(n)
    tt = np.arange(n) / SR
    for k in range(9):
        on = int(k / 9 * dur * 0.6 * SR)
        f = base * (1 + 0.18 * k) * (1 + 0.003 * rng.standard_normal())
        seg = np.sin(2 * np.pi * f * tt[: n - on]) * np.exp(-tt[: n - on] * 5.5)
        out[on:] += seg * (0.6 + 0.4 * rng.random())
    return out / np.abs(out).max()


def tick(f=1700):
    n = int(0.09 * SR)
    tt = np.arange(n) / SR
    s = np.sin(2 * np.pi * f * tt) * np.exp(-tt * 70) + 0.5 * np.sin(2 * np.pi * f * 2.01 * tt) * np.exp(-tt * 110)
    return s / np.abs(s).max()


def pop(f0=220, f1=110, dur=0.18):
    n = int(dur * SR)
    tt = np.arange(n) / SR
    f = np.geomspace(f0, f1, n)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 22)
    return s / np.abs(s).max()


def impact(dur=1.4):
    n = int(dur * SR)
    tt = np.arange(n) / SR
    f = np.geomspace(90, 42, n)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 3.2)
    thud = lowpass_sweep(rng.standard_normal(n), 900, 120) * np.exp(-tt * 18)
    s = body + 0.8 * thud
    return s / np.abs(s).max()


def riser(dur):
    n = int(dur * SR)
    tt = np.arange(n) / SR
    noise = lowpass_sweep(rng.standard_normal(n), 400, 7000)
    noise -= lowpass_sweep(noise, 200, 200)
    f = np.geomspace(180, 720, n)
    tone = 0.25 * np.sin(2 * np.pi * np.cumsum(f) / SR)
    e = np.linspace(0, 1, n) ** 2.2
    s = (noise / (np.abs(noise).max() + 1e-9) + tone) * e
    return s / np.abs(s).max()


def chord(dur=3.2, notes=(261.63, 329.63, 392.0, 523.25, 659.25)):
    n = int(dur * SR)
    tt = np.arange(n) / SR
    s = np.zeros(n)
    for k, f in enumerate(notes):
        on = int(k * 0.035 * SR)
        seg = tt[: n - on]
        v = np.sin(2 * np.pi * f * seg) + 0.25 * np.sin(2 * np.pi * 2 * f * seg)
        s[on:] += v * np.exp(-seg * 1.3) * np.minimum(1, seg * 60)
    return s / np.abs(s).max()


# ---------- partitura de efeitos (sincronizada com timeline.js) ----------
I, D, O = TL["intro"], TL["detail"], TL["outro"]

# abertura: linhas sendo desenhadas + título
for k in range(3):
    w, p = whoosh(0.9, 800, 6000, -0.5 + k * 0.5, -0.2 + k * 0.5); place(w, I["rects"] + k * 0.18, 0.06, p)
place(pop(), I["colecione"] + 0.1, 0.20, -0.25)
place(pop(200, 100), I["momentos"] + 0.1, 0.20, -0.2)
# cartão herói entra
w, p = whoosh(I["heroIn"][1] - I["heroIn"][0] + 0.2, 200, 4500, 0.8, 0.4); place(w, I["heroIn"][0] - 0.1, 0.22, p)
place(shimmer(1.3), I["shine"][0] + 0.2, 0.07, 0.4)
# saída + transição circular para os detalhes
w, p = whoosh(1.0, 400, 7000, 0.0, 0.6); place(w, I["titleOut"], 0.14, p)
w, p = whoosh(1.2, 150, 3500, 0.5, -0.3); place(w, I["circle"][0] - 0.1, 0.24, p)

# detalhes: deslize de câmera + tique em cada legenda revelada
for i in range(7):
    t0 = D["d0"] + D["step"] * i
    w, p = whoosh(D["move"] + 0.15, 500, 3500, -0.3, 0.3); place(w, t0, 0.07, p)
    place(tick(1500 + 90 * i), t0 + D["move"] - 0.15, 0.13, -0.4 if i % 2 == 0 else 0.4)
end_stops = D["d0"] + D["step"] * 7
w, p = whoosh(D["pullOut"] + 0.3, 300, 2500, 0.3, -0.3); place(w, end_stops, 0.08, p)

# encerramento: cortina, cartões subindo e pousando, título, brilhos, chamada e assinatura
w, p = whoosh(1.1, 200, 5000, 0.7, -0.6); place(w, D["wipe"][0], 0.22, p)
rd = O["cluster"][1] - O["cluster"][0] - 0.5
place(riser(rd), O["cluster"][0], 0.10)
place(impact(), O["cluster"][0] + rd, 0.30)
place(pop(), O["colecione"] + 0.1, 0.18, 0.0)
place(pop(200, 100), O["momentos"] + 0.1, 0.18, 0.0)
for a, b in O["shines"]:
    place(shimmer(1.4, 2600), a + 0.2, 0.07, -0.3)
w, p = whoosh(0.8, 600, 6000, -0.2, 0.5); place(w, O["chamada"][0], 0.12, p)
place(chord(), O["chamada"][1] + 1.2, 0.16)

efeitos = mix.copy()

# ---------- narração ----------
with wave.open("assets/audio/narracao.wav") as w:
    sr0, ch, sw = w.getframerate(), w.getnchannels(), w.getsampwidth()
    raw = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768
if ch > 1:
    raw = raw.reshape(-1, ch).mean(1)
x_new = np.arange(int(len(raw) * SR / sr0)) / SR
narr = np.interp(x_new, np.arange(len(raw)) / sr0, raw)
narr = narr / np.abs(narr).max() * 0.85
place(narr, TL["narrationOffset"], 1.0, 0.0)

# fade-out curto no final
fo = int(0.4 * SR)
mix[-fo:] *= np.linspace(1, 0, fo)[:, None]


def write_wav(path, data):
    data = np.clip(data, -1, 1)
    with wave.open(path, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((data * 32767).astype(np.int16).tobytes())


write_wav("assets/audio/efeitos.wav", efeitos / max(1, np.abs(efeitos).max()) * 0.9)
write_wav("assets/audio/_mix_bruto.wav", mix / np.abs(mix).max() * 0.95)
# masterização: loudness para redes/vídeo (-16 LUFS, pico -1.5 dBTP)
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", "assets/audio/_mix_bruto.wav",
                "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", str(SR), "assets/audio/trilha.wav"], check=True)
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", "assets/audio/trilha.wav",
                "-c:a", "aac", "-b:a", "192k", "assets/audio/trilha.m4a"], check=True)
import os; os.remove("assets/audio/_mix_bruto.wav")
print("OK: assets/audio/efeitos.wav, trilha.wav, trilha.m4a")
