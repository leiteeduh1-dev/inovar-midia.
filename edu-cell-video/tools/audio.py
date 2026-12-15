"""Synthesized electronic soundtrack + SFX for the EDU CELL spot, mixed under the voice-over.
usage: python3 tools/audio.py src/audio.wav build/mix.wav
"""
import sys, subprocess
import numpy as np

SR = 48000
DUR = 36.0
N = int(SR * DUR)
rs = np.random.RandomState(7)
t_all = np.arange(N) / SR

# timeline (same as main.js)
CRACK, REBUILD, LOGO, DIVE = 1.42, 3.55, 4.08, 10.25
SV = [10.84, 11.82, 12.86, 13.72, 15.82]
LAB, S6A, K, CONTE, LOGOF, F3 = 17.62, 23.2, [23.58, 24.40, 25.14], 26.44, 27.94, 33.0
BPM = 120.0
BEAT = 60 / BPM

def buf():
    return np.zeros((N, 2))

def place(dst, sig, at, gain=1.0, pan=0.0):
    i = int(at * SR)
    if sig.ndim == 1:
        l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        sig = np.stack([sig * l * 1.414, sig * r * 1.414], 1)
    j = min(N, i + len(sig))
    if j > i >= 0:
        dst[i:j] += sig[: j - i] * gain

def env(n, a, d, curve=4.0):
    e = np.ones(n)
    na = max(1, int(a * SR)); e[:na] = np.linspace(0, 1, na)
    x = np.linspace(0, 1, n - na); e[na:] = np.exp(-x * curve * (n - na) / SR / max(d, 1e-3))
    return e

def lp1(x, fc):
    """one-pole lowpass; fc may be array"""
    fc = np.broadcast_to(fc, x.shape)
    a = 1 - np.exp(-2 * np.pi * fc / SR)
    y = np.empty_like(x); s = 0.0
    for i in range(len(x)):
        s += a[i] * (x[i] - s); y[i] = s
    return y

def svf_lp(x, fc, q=0.7):
    """vectorized-ish biquad lowpass with static fc via scipy-free implementation"""
    w = 2 * np.pi * fc / SR; al = np.sin(w) / (2 * q); c = np.cos(w)
    b0, b1, b2 = (1 - c) / 2, 1 - c, (1 - c) / 2; a0, a1, a2 = 1 + al, -2 * c, 1 - al
    b0, b1, b2, a1, a2 = b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0
    y = np.zeros_like(x); x1 = x2 = y1 = y2 = 0.0
    for i in range(len(x)):
        yi = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1, y2, y1 = x1, x[i], y1, yi; y[i] = yi
    return y

def hp(x, fc):
    return x - lp1(x, fc)

def saw(f, n, ph=0.0):
    p = (np.cumsum(np.broadcast_to(f, (n,)) / SR) + ph) % 1.0
    return 2 * p - 1

def noise(n):
    return rs.uniform(-1, 1, n)

# ---------------- instruments ----------------
def kick(gain=1.0, big=False):
    n = int(SR * (0.9 if big else 0.45)); tt = np.arange(n) / SR
    f = 42 + 140 * np.exp(-tt * (28 if not big else 18))
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * (7 if not big else 3.2))
    s += 0.25 * noise(n) * np.exp(-tt * 120)
    return np.tanh(s * 1.6) * gain

def hat(open_=False):
    n = int(SR * (0.25 if open_ else 0.06)); tt = np.arange(n) / SR
    s = hp(noise(n), 7000) * np.exp(-tt * (18 if open_ else 70))
    return s * 0.5

def clap():
    n = int(SR * 0.3); tt = np.arange(n) / SR
    e = np.exp(-tt * 25) + 0.6 * np.exp(-np.maximum(0, tt - .012) * 30) * (tt > .012) + 0.5 * np.exp(-np.maximum(0, tt - .024) * 18) * (tt > .024)
    return hp(noise(n), 1200) * e * 0.5

def pluck(freq, dur=0.22):
    n = int(SR * dur); tt = np.arange(n) / SR
    s = saw(freq, n) + 0.6 * saw(freq * 1.006, n)
    fc = 300 + 4200 * np.exp(-tt * 18)
    return lp1(s, fc) * np.exp(-tt * 9) * 0.35

def pad_chord(freqs, dur, fc=900):
    n = int(SR * dur); out = np.zeros(n)
    for f in freqs:
        for det in (-0.12, 0.0, 0.11):
            out += saw(f * (2 ** (det / 12)), n, rs.rand())
    out = svf_lp(out / (len(freqs) * 3), fc, 0.9)
    e = np.minimum(1, np.arange(n) / (SR * 0.6)) * np.minimum(1, (n - np.arange(n)) / (SR * 0.6))
    return out * e

def whoosh(dur, rev=False, f0=300, f1=6000, gain=1.0):
    n = int(SR * dur); x = np.linspace(0, 1, n)
    if rev: x = x[::-1]
    fc = f0 * (f1 / f0) ** x
    s = lp1(noise(n), fc) - lp1(noise(n) * 0, 1)
    s = hp(s, 200)
    e = np.sin(np.pi * np.linspace(0, 1, n)) ** 1.5
    return s * e * gain * 2.2

def riser(dur, gain=1.0):
    n = int(SR * dur); x = np.linspace(0, 1, n)
    f = 200 * (8 ** x)
    s = saw(f, n) * 0.25 + saw(f * 1.5, n) * 0.15
    s = lp1(s + 0.6 * noise(n), 400 + 9000 * x ** 2)
    return s * x ** 2 * gain

def impact(gain=1.0):
    n = int(SR * 2.5); tt = np.arange(n) / SR
    boom = np.sin(2 * np.pi * np.cumsum(30 + 90 * np.exp(-tt * 9)) / SR) * np.exp(-tt * 1.8)
    crack_ = hp(noise(n), 900) * np.exp(-tt * 14) * 0.7
    tail = lp1(noise(n), 1200) * np.exp(-tt * 1.6) * 0.35
    return np.tanh((boom * 1.2 + crack_ + tail) * 1.3) * gain

def glass(gain=1.0):
    n = int(SR * 2.0); tt = np.arange(n) / SR; s = hp(noise(n), 3000) * np.exp(-tt * 9) * .8
    for k in range(40):
        st = int(rs.rand() ** 2 * 1.2 * SR); f = 2500 + rs.rand() * 7000; l = int(SR * (0.03 + rs.rand() * 0.12))
        if st + l < n:
            u = np.arange(l) / SR; s[st:st + l] += np.sin(2 * np.pi * f * u) * np.exp(-u * 60) * (0.15 + rs.rand() * 0.25)
    return s * gain

def glitch(dur, gain=1.0):
    n = int(SR * dur); s = np.zeros(n); i = 0
    while i < n:
        l = int(SR * (0.015 + rs.rand() * 0.07)); kind = rs.randint(3); u = np.arange(min(l, n - i)) / SR
        if kind == 0: chunk = np.sign(np.sin(2 * np.pi * (200 + rs.rand() * 2000) * u)) * 0.3
        elif kind == 1: chunk = noise(len(u)) * 0.35
        else: chunk = np.zeros(len(u))
        s[i:i + len(u)] = chunk; i += l
    return lp1(s, 6000) * gain

def power_down(dur=0.6, gain=1.0):
    n = int(SR * dur); x = np.linspace(0, 1, n); f = 900 * (0.05 ** x)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * (1 - x) * 0.5 * gain

def tick(f=2400):
    n = int(SR * 0.12); u = np.arange(n) / SR
    return (np.sin(2 * np.pi * f * u) * np.exp(-u * 40) + 0.3 * hp(noise(n), 4000) * np.exp(-u * 90)) * 0.35

def shimmer(dur=3.0):
    n = int(SR * dur); u = np.arange(n) / SR; out = np.zeros(n)
    for f in (1760, 2217.5, 2637, 3520):
        out += np.sin(2 * np.pi * f * u + rs.rand() * 6) * (0.5 + 0.5 * np.sin(2 * np.pi * (3 + rs.rand() * 3) * u))
    return out * np.exp(-u * 1.2) * np.minimum(1, u / 0.05) * 0.06

# ---------------- music ----------------
music = buf(); drums = buf(); sfx = buf()
A = 55.0
def nf(semi): return A * 2 ** (semi / 12)

# chord progression (A minor: Am - F - C - G), 2 bars each (4s)
prog = [[0, 3, 7, 12], [-4, 0, 3, 8], [3, 7, 10, 15], [-2, 2, 5, 10]]
t = 0.0; k = 0
while t < DUR:
    ch = prog[k % 4]
    p = pad_chord([nf(24 + c) for c in ch], 4.6, fc=700 if t < LOGOF else 1100)
    place(music, p, t, 0.55, 0)
    # sub bass
    n = int(SR * 4.0); u = np.arange(n) / SR
    b = np.sin(2 * np.pi * nf(12 + ch[0]) * u) * 0.5 * np.minimum(1, u / .02) * np.minimum(1, (4 - u) / .05)
    if REBUILD <= t < S6A or t >= LOGOF:
        place(music, b, t, 0.8)
    t += 4.0; k += 1

# arpeggio during services + lab
arp_notes = [0, 7, 12, 15, 12, 7, 3, 7]
st = DIVE
i = 0
while st < S6A - .1:
    bar_idx = int(st // 4.0) % 4
    root = prog[bar_idx][0]
    f = nf(36 + root + arp_notes[i % 8])
    place(music, pluck(f), st, 0.5 if st < LAB else 0.32, pan=0.35 if i % 2 else -0.35)
    st += BEAT / 4; i += 1
# final arp, softer
st = LOGOF + 1.0; i = 0
while st < DUR - 1.0:
    root = prog[int(st // 4.0) % 4][0]
    place(music, pluck(nf(36 + root + arp_notes[i % 8]), 0.3), st, 0.22, pan=0.3 if i % 2 else -0.3)
    st += BEAT / 2; i += 1

# drums
def beat_grid(a, b, step):
    x = np.ceil(a / step) * step
    while x < b - 1e-6:
        yield x; x += step

for x in beat_grid(REBUILD + 0.45, S6A - 0.05, BEAT):
    place(drums, kick(0.9), x)
for x in beat_grid(REBUILD + 0.45 + BEAT, S6A - 0.05, BEAT * 2):
    if x > 6.0: place(drums, clap(), x, 0.8)
for x in beat_grid(6.0, S6A - 0.05, BEAT / 2):
    if (round(x / (BEAT / 2)) % 2) == 1: place(drums, hat(), x, 0.7, pan=0.2)
for x in beat_grid(DIVE + .5, S6A - .05, BEAT / 4):
    place(drums, hat(), x, 0.25, pan=-0.2)
# final groove after logo
for x in beat_grid(LOGOF + 2 * BEAT * 2, DUR - 1.5, BEAT):
    place(drums, kick(0.7), x)
for x in beat_grid(LOGOF + 2 * BEAT * 2 + BEAT / 2, DUR - 1.5, BEAT):
    place(drums, hat(), x, 0.45)

# ---------------- SFX ----------------
place(sfx, whoosh(1.4, f0=150, f1=5000, gain=0.6), 0.0)
place(sfx, riser(1.3, 0.25), 0.1)
place(sfx, impact(0.8), CRACK)
place(sfx, glass(0.9), CRACK)
place(sfx, glitch(0.7, 0.5), 1.85)
place(sfx, glitch(0.25, 0.4), 3.05)
place(sfx, power_down(0.5, 0.8), 3.25)
place(sfx, riser(0.6, 0.4), REBUILD - 0.1)
place(sfx, whoosh(0.9, f0=400, f1=9000, gain=0.6), REBUILD)
place(sfx, impact(0.7), LOGO)
place(sfx, shimmer(3.0), LOGO + 0.05)
place(sfx, riser(0.55, 0.5), DIVE)
place(sfx, whoosh(0.6, f0=300, f1=10000, gain=0.8), DIVE + .05)
place(sfx, impact(0.5), SV[0] - 0.1)
for i, s in enumerate(SV):
    if i > 0: place(sfx, whoosh(0.45, f0=500, f1=8000, gain=0.55), s - 0.33, pan=0.3)
    place(sfx, tick(1800 + i * 250), s, 0.8)
place(sfx, whoosh(0.7, rev=True, f0=200, f1=7000, gain=0.6), LAB - 0.45)
place(sfx, impact(0.35), LAB)
# little mechanical ticks while the screwdriver turns
for x in np.arange(LAB + 1.05, LAB + 3.0, 0.21):
    place(sfx, tick(5200), x, 0.18, pan=0.4)
place(sfx, shimmer(1.5), 21.4)
place(sfx, whoosh(0.5, f0=300, f1=9000, gain=0.6), S6A - 0.2)
place(sfx, impact(0.9), K[0]); place(sfx, glass(0.7), K[0])
place(sfx, impact(0.75), K[1]); place(sfx, glitch(0.6, 0.55), K[1])
place(sfx, impact(0.7), K[2]); place(sfx, power_down(0.7, 0.9), K[2] + 0.1)
place(sfx, riser(LOGOF - CONTE, 0.55), CONTE)
place(sfx, whoosh(LOGOF - CONTE, f0=200, f1=8000, gain=0.5), CONTE)
place(sfx, lp1(impact(0.8), 2500), LOGOF); place(sfx, kick(0.8, big=True), LOGOF)
place(sfx, shimmer(4.0), LOGOF + 0.1)
place(sfx, tick(2600), F3, 0.9); place(sfx, shimmer(3.0), F3)

# breakdown: drop the music bed during "Quebrou? Travou? Parou?" then build back
gate = np.ones(N)
a, b = int(S6A * SR), int(CONTE * SR)
gate[a:b] = 0.25
c = int(LOGOF * SR)
gate[b:c] = np.linspace(0.25, 0.8, c - b)
fade_end = np.minimum(1, (DUR - t_all) / 1.2)
music *= (gate * fade_end)[:, None]
drums *= fade_end[:, None]

# ---------------- voice-over + ducking ----------------
raw = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', sys.argv[1], '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
vo = np.frombuffer(raw, np.float32).astype(np.float64)
vo = vo / (np.abs(vo).max() + 1e-9) * 0.9
VO = np.zeros(N); VO[: min(N, len(vo))] = vo[:N]
venv = np.sqrt(lp1(VO ** 2, 6.0))
duck = 1 - 0.6 * np.clip(venv / (venv.max() * 0.2), 0, 1)
duck = lp1(duck, 4.0)

bed = (music * 0.11 + drums * 0.15) * duck[:, None] + sfx * 0.2 * (0.3 + 0.7 * duck)[:, None]
voice = np.stack([VO, VO], 1)
mix = bed + voice * 1.0
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
mix /= np.abs(mix).max() / 0.95
pcm = (mix * 32767).astype('<i2').tobytes()
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-',
                '-af', 'loudnorm=I=-14:TP=-1.2:LRA=11', '-ar', str(SR), sys.argv[2]], input=pcm, check=True)
print('wrote', sys.argv[2])
