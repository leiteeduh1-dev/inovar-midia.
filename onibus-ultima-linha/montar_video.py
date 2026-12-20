#!/usr/bin/env python3
"""Monta o episódio 1 de "O Ônibus da Última Linha".

Lê roteiro.json, as cenas em assets/, as falas em audio/ e gera
saida/onibus_ep01.mp4 (1080x1920, 30fps) com Ken Burns, legendas
palavra-chave, crachá de personagem, placar, CTA e cartela final.

Uso: python3 montar_video.py [--fonte CAMINHO_DA_FONTE] [--perfil @SEUPERFIL]
"""
import argparse
import json
import math
import os
import random
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H, FPS = 1080, 1920, 30
BASE = os.path.dirname(os.path.abspath(__file__))

ap = argparse.ArgumentParser()
ap.add_argument("--fonte", default=os.path.join(BASE, "assets", "Anton.ttf"))
ap.add_argument("--perfil", default="@INOVARMIDIA")
ap.add_argument("--saida", default=os.path.join(BASE, "saida", "onibus_ep01.mp4"))
args = ap.parse_args()

FONT = args.fonte
YELLOW = (255, 204, 0)
RED = (255, 64, 80)
WHITE = (255, 255, 255)
TAG_COLORS = {
    "SEU TONHO": (36, 64, 140),
    "DONA CIDA": (46, 140, 80),
    "KAUÃ": (240, 120, 20),
    "BIA": (235, 180, 0),
    "DONA LURDES": (130, 70, 170),
}
EXTERIOR = {"cena01", "cena06", "cena09"}  # cenas com chuva por cima


def font(size):
    return ImageFont.truetype(FONT, size)


def dur(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                          "-of", "csv=p=0", path], capture_output=True, text=True).stdout
    return float(out.strip())


def fmt(n):
    return f"{n:,}".replace(",", ".")


# ---------------------------------------------------------------- texto
def parse_chunk(text):
    """'SÓ *SOBE*' -> [('SÓ', False), ('SOBE', True)]"""
    words = []
    for w in text.split():
        hl = w.startswith("*") or w.endswith("*")
        words.append((w.strip("*"), hl))
    return words


_chunk_cache = {}


def chunk_layer(text, size=96, max_w=W - 120):
    key = (text, size)
    if key in _chunk_cache:
        return _chunk_cache[key]
    words = parse_chunk(text)
    f = font(size)
    space = f.getlength(" ")
    total = sum(f.getlength(w) for w, _ in words) + space * (len(words) - 1)
    while total > max_w and size > 50:
        size -= 4
        f = font(size)
        space = f.getlength(" ")
        total = sum(f.getlength(w) for w, _ in words) + space * (len(words) - 1)
    stroke = max(6, size // 12)
    img = Image.new("RGBA", (int(total) + stroke * 4, int(size * 1.5) + stroke * 4), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    x = stroke * 2
    for w, hl in words:
        d.text((x, stroke * 2), w, font=f, fill=YELLOW if hl else WHITE,
               stroke_width=stroke, stroke_fill=(0, 0, 0))
        x += f.getlength(w) + space
    # sombra
    shadow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    shadow.paste((0, 0, 0, 150), mask=img.split()[3])
    shadow = shadow.filter(ImageFilter.GaussianBlur(8))
    out = Image.new("RGBA", (img.width, img.height + 10), (0, 0, 0, 0))
    out.alpha_composite(shadow, (0, 10))
    out.alpha_composite(img, (0, 0))
    _chunk_cache[key] = out
    return out


def tag_layer(name):
    f = font(36)
    tw = f.getlength(name)
    pw, ph = int(tw + 44), 56
    img = Image.new("RGBA", (pw + 8, ph + 8), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((4, 4, pw + 4, ph + 4), radius=28, fill=TAG_COLORS[name] + (255,),
                        outline=WHITE, width=4)
    d.text((4 + pw / 2, 4 + ph / 2 + 1), name, font=f, fill=WHITE, anchor="mm")
    return img


def counter_layer(label, value, goal=None, scale=1.0):
    fl = font(int(34 * scale))
    fn = font(int(92 * scale))
    num = fmt(value)
    goal_s = f" / {fmt(goal)}" if goal else ""
    nw = fn.getlength(num) + fn.getlength(goal_s)
    bw = int(max(nw, fl.getlength(label)) + 90 * scale)
    bh = int(170 * scale)
    img = Image.new("RGBA", (bw + 20, bh + 20), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((10, 10, bw + 10, bh + 10), radius=int(26 * scale),
                        fill=(14, 16, 24, 235), outline=(214, 170, 60), width=max(3, int(5 * scale)))
    d.text((10 + bw / 2, 10 + 40 * scale), label, font=fl, fill=(235, 235, 235), anchor="mm")
    x = 10 + (bw - nw) / 2
    y = 10 + 108 * scale
    num_col = RED if value == 0 else (120, 230, 120)
    d.text((x, y), num, font=fn, fill=num_col, anchor="lm")
    if goal_s:
        d.text((x + fn.getlength(num), y), goal_s, font=fn, fill=WHITE, anchor="lm")
    return img


def handle_layer(handle):
    f = font(34)
    tw = f.getlength(handle)
    img = Image.new("RGBA", (int(tw) + 80, 60), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # ícone tipo câmera simples
    d.rounded_rectangle((4, 8, 48, 52), radius=12, outline=WHITE, width=4)
    d.ellipse((16, 20, 36, 40), outline=WHITE, width=4)
    d.ellipse((38, 13, 43, 18), fill=WHITE)
    d.text((60, 30), handle, font=f, fill=WHITE, anchor="lm", stroke_width=3, stroke_fill=(0, 0, 0))
    img.putalpha(img.split()[3].point(lambda a: int(a * 0.85)))
    return img


def cta_card(w):
    """Cartão que cobre a placa preta que o Kauã segura."""
    h = int(w * 0.62)
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius=26, fill=(12, 12, 16, 255), outline=WHITE, width=6)
    # faixa de claquete
    stripe_h = int(h * 0.16)
    for i in range(-2, 16):
        x0 = i * w // 10
        d.polygon([(x0, 0), (x0 + w // 20, 0), (x0 + w // 20 - stripe_h, stripe_h), (x0 - stripe_h, stripe_h)],
                  fill=WHITE)
    d.rectangle((0, stripe_h, w, stripe_h + 6), fill=(12, 12, 16))
    cy = stripe_h + 10
    d.text((w / 2, cy + h * 0.12), "QUER FAZER VÍDEOS ASSIM?", font=font(int(w * 0.068)), fill=WHITE, anchor="mm")
    d.text((w / 2, cy + h * 0.25), "COMENTE", font=font(int(w * 0.06)), fill=(120, 190, 255), anchor="mm")
    bx0, by0, bx1, by1 = w * 0.18, cy + h * 0.31, w * 0.82, cy + h * 0.55
    d.rounded_rectangle((bx0, by0, bx1, by1), radius=18, outline=(120, 190, 255), width=6, fill=(20, 30, 50))
    d.text((w / 2, (by0 + by1) / 2), "ÔNIBUS", font=font(int(w * 0.13)), fill=YELLOW, anchor="mm")
    d.text((w / 2, cy + h * 0.66), "EU TE CHAMO NO DIRECT", font=font(int(w * 0.06)), fill=YELLOW, anchor="mm")
    return img


# ---------------------------------------------------------------- cenas
_scene_cache = {}


def scene_base(name):
    if name in _scene_cache:
        return _scene_cache[name]
    im = Image.open(os.path.join(BASE, "assets", f"{name}.jpg")).convert("RGB")
    # cobre 1080x1920 com folga de 18% pro movimento de câmera
    s = max(W / im.width, H / im.height) * 1.18
    im = im.resize((int(im.width * s), int(im.height * s)), Image.LANCZOS)
    if name == "cena08":
        # placa preta: ~13%-88% da largura, ~57%-83% da altura na imagem original
        bw = int(im.width * 0.77)
        card = cta_card(bw)
        im = im.convert("RGBA")
        im.alpha_composite(card, (int(im.width * 0.12), int(im.height * 0.565)))
        im = im.convert("RGB")
    _scene_cache[name] = im
    return im


MOVES = {
    "cena01": ("in", 0.5, 0.55), "cena02": ("in", 0.5, 0.35), "cena03": ("out", 0.5, 0.6),
    "cena04": ("in", 0.5, 0.4), "cena06": ("in", 0.55, 0.55), "cena07": ("in", 0.45, 0.35),
    "cena08": ("still", 0.5, 0.55), "cena09": ("in", 0.5, 0.35), "cena10": ("in", 0.5, 0.4),
    "cena11": ("in", 0.5, 0.4),
}


def ken_burns(name, p, strong=False):
    im = scene_base(name)
    mode, fx, fy = MOVES.get(name, ("in", 0.5, 0.5))
    p = 0.5 - 0.5 * math.cos(math.pi * p)  # suaviza
    if mode == "in":
        z = 1.0 + (0.16 if strong else 0.10) * p
    elif mode == "out":
        z = 1.10 - 0.10 * p
    else:
        z = 1.0 + 0.02 * p
    if strong:
        z += 0.12
    # janela de recorte em pixels da imagem base
    cw = im.width / 1.18 / z
    ch = cw * H / W
    cx = fx * im.width
    cy = fy * im.height
    x0 = min(max(cx - cw / 2, 0), im.width - cw)
    y0 = min(max(cy - ch / 2, 0), im.height - ch)
    return im.resize((W, H), Image.BILINEAR, box=(x0, y0, x0 + cw, y0 + ch))


class Rain:
    def __init__(self, n=220, seed=7):
        rnd = random.Random(seed)
        self.drops = [(rnd.uniform(0, W), rnd.uniform(0, H), rnd.uniform(40, 90), rnd.uniform(1400, 2200),
                       rnd.randint(40, 110)) for _ in range(n)]

    def draw(self, img, t):
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        for x, y, ln, sp, a in self.drops:
            yy = (y + sp * t) % (H + 100) - 100
            xx = (x - 0.18 * sp * t) % W
            d.line((xx, yy, xx - ln * 0.18, yy + ln), fill=(200, 220, 255, a), width=2)
        img.alpha_composite(layer)


def load_clip(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vf",
                          f"fps={FPS},scale={W}:{H}:flags=lanczos,unsharp=5:5:0.6",
                          "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
    n = len(raw) // (W * H * 3)
    return np.frombuffer(raw, np.uint8)[: n * W * H * 3].reshape(n, H, W, 3)


# ---------------------------------------------------------------- linha do tempo
rot = json.load(open(os.path.join(BASE, "roteiro.json"), encoding="utf-8"))
lines = rot["lines"]
PAD_IN, PAD_OUT = 0.12, 0.35
t = 0.0
for l in lines:
    l["audio"] = os.path.join(BASE, "audio", f"fala{l['id']:02d}.mp3")
    l["vdur"] = dur(l["audio"])
    if l.get("final"):
        l["dur"] = 5.5
    elif l["scene"] == "clip":
        l["dur"] = max(l["vdur"] + PAD_IN + PAD_OUT, 4.2)
    else:
        l["dur"] = l["vdur"] + PAD_IN + PAD_OUT
    l["start"] = t
    t += l["dur"]
    # tempos das legendas proporcionais ao tamanho do trecho
    caps = l["caption"]
    weights = [len(c.replace("*", "")) + 4 for c in caps]
    tot = sum(weights) or 1
    acc = PAD_IN * 0.5
    l["caps"] = []
    for c, wgt in zip(caps, weights):
        d = l["vdur"] * wgt / tot
        l["caps"].append((acc, c))
        acc += d
TOTAL = t
print(f"duração total: {TOTAL:.1f}s", file=sys.stderr)

clip = load_clip(os.path.join(BASE, "assets", "clip_subida.mp4"))
rain = Rain()
handle = handle_layer(args.perfil)
tags = {n: tag_layer(n) for n in TAG_COLORS}

# ---------------------------------------------------------------- áudio
os.makedirs(os.path.dirname(args.saida), exist_ok=True)
tmp = os.path.join(BASE, "saida", "_tmp")
os.makedirs(tmp, exist_ok=True)
voice_inputs, delays = [], []
for i, l in enumerate(lines):
    voice_inputs += ["-i", l["audio"]]
    delays.append(f"[{i}:a]aresample=44100,adelay={int((l['start'] + PAD_IN) * 1000)}:all=1[v{i}]")
mix = ";".join(delays) + ";" + "".join(f"[v{i}]" for i in range(len(lines))) + \
    f"amix=inputs={len(lines)}:normalize=0,apad,atrim=0:{TOTAL:.3f}[voz]"
subprocess.run(["ffmpeg", "-v", "error", "-y", *voice_inputs, "-filter_complex", mix, "-map", "[voz]",
                os.path.join(tmp, "voz.wav")], check=True)

clip_line = next(l for l in lines if l["scene"] == "clip")
final_line = next(l for l in lines if l.get("final"))
cuts = ",".join(f"{l['start']:.3f}" for l in lines[1:])
fx = (
    # chuva (ruído rosa filtrado) o vídeo todo
    f"anoisesrc=c=pink:r=44100:d={TOTAL:.3f}:a=0.5,highpass=f=900,lowpass=f=7000,volume=0.07[chuva];"
    # pad grave tenso (lá menor) com tremolo
    f"sine=f=110:r=44100:d={TOTAL:.3f}[s1];sine=f=164.81:r=44100:d={TOTAL:.3f}[s2];"
    f"sine=f=261.63:r=44100:d={TOTAL:.3f}[s3];"
    f"[s1][s2][s3]amix=inputs=3,tremolo=f=0.4:d=0.5,lowpass=f=900,volume=0.22,"
    f"afade=t=in:d=1.5,afade=t=out:st={TOTAL - 2:.3f}:d=2[pad];"
    # motor do ônibus durante o clipe
    f"anoisesrc=c=brown:r=44100:d={clip_line['dur']:.3f}:a=0.9,lowpass=f=180,tremolo=f=9:d=0.6,volume=0.5,"
    f"afade=t=in:d=0.3,afade=t=out:st={clip_line['dur'] - 0.5:.3f}:d=0.5,"
    f"adelay={int(clip_line['start'] * 1000)}:all=1[motor];"
    # impacto grave na cartela final
    f"sine=f=55:r=44100:d=2.5,afade=t=out:st=0:d=2.5,volume=1.4,"
    f"adelay={int(final_line['start'] * 1000)}:all=1[boom];"
    f"[0:a][chuva][pad][motor][boom]amix=inputs=5:normalize=0,apad,atrim=0:{TOTAL:.3f}[pre];"
    f"[pre]alimiter=limit=0.95[out]"
)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", os.path.join(tmp, "voz.wav"), "-filter_complex", fx,
                "-map", "[out]", os.path.join(tmp, "audio.wav")], check=True)

# ---------------------------------------------------------------- vídeo
enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
                        "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", os.path.join(tmp, "audio.wav"),
                        "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
                        "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", args.saida],
                       stdin=subprocess.PIPE)

nframes = int(round(TOTAL * FPS))
li = 0
for fi in range(nframes):
    t = fi / FPS
    while li + 1 < len(lines) and t >= lines[li + 1]["start"]:
        li += 1
    l = lines[li]
    lt = t - l["start"]
    p = min(lt / l["dur"], 1.0)

    # fundo
    if l["scene"] == "clip":
        idx = min(int(lt * FPS), len(clip) - 1)
        frame = Image.fromarray(clip[idx]).convert("RGBA")
    elif l["scene"] == "final":
        bg = ken_burns("cena01", 0.0).filter(ImageFilter.GaussianBlur(14)) if fi == 0 or "_fbg" not in globals() else _fbg
        globals()["_fbg"] = bg
        frame = bg.convert("RGBA")
        frame.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(140 + 90 * min(lt / 1.0, 1)))))
    else:
        frame = ken_burns(l["scene"], p, strong=l.get("zoom") == "in_strong").convert("RGBA")
        if l["scene"] in EXTERIOR:
            rain.draw(frame, t)

    # vinheta
    if fi == 0:
        vig = Image.new("L", (W, H), 0)
        ImageDraw.Draw(vig).ellipse((-W * 0.25, -H * 0.15, W * 1.25, H * 1.15), fill=255)
        vig = vig.filter(ImageFilter.GaussianBlur(160))
        vig_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        vig_layer.putalpha(vig.point(lambda v: int((255 - v) * 0.55)))
    frame.alpha_composite(vig_layer)

    # flash curto em cada corte
    if lt < 0.08 and li > 0:
        frame.alpha_composite(Image.new("RGBA", (W, H), (255, 255, 255, int(110 * (1 - lt / 0.08)))))

    # placar
    if l.get("counter"):
        c = l["counter"]
        if l.get("final"):
            pulse = 1.0 + 0.04 * math.sin(lt * 6)
            cl = counter_layer(c[0], c[2], c[3] if len(c) > 3 else None, scale=1.25 * pulse)
            frame.alpha_composite(cl, ((W - cl.width) // 2, int(H * 0.30)))
        else:
            cl = counter_layer(c[0], c[2], c[3] if len(c) > 3 else None, scale=0.85)
            frame.alpha_composite(cl, ((W - cl.width) // 2, 70))

    # perfil
    frame.alpha_composite(handle, (W - handle.width - 40, 330 if not l.get("counter") else 290))

    # cartela final
    if l.get("final"):
        a = min(max((lt - 0.3) / 0.4, 0), 1)
        for txt, y, size in (("VOCÊS VÃO", 0.52, 130), ("*EMPURRAR?*", 0.60, 150)):
            lay = chunk_layer(txt, size)
            lay = lay.copy()
            lay.putalpha(lay.split()[3].point(lambda v: int(v * a)))
            frame.alpha_composite(lay, ((W - lay.width) // 2, int(H * y)))
        b = min(max((lt - 1.2) / 0.4, 0), 1)
        for txt, y, size in (("CADA *CURTIDA* = 1 EMPURRÃO", 0.74, 64), ("PARTE 2 QUANDO CHEGAR NO *MILHÃO*", 0.79, 56)):
            lay = chunk_layer(txt, size).copy()
            lay.putalpha(lay.split()[3].point(lambda v: int(v * b)))
            frame.alpha_composite(lay, ((W - lay.width) // 2, int(H * y)))
        # fade final pro preto
        if lt > l["dur"] - 0.6:
            frame.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(255 * (lt - (l["dur"] - 0.6)) / 0.6))))

    # legenda + crachá
    cur = None
    for st, c in l["caps"]:
        if lt >= st:
            cur = (st, c)
    if cur and not l.get("final"):
        st, c = cur
        lay = chunk_layer(c)
        age = lt - st
        s = 0.82 + 0.18 * min(age / 0.12, 1) + 0.05 * math.sin(min(age / 0.12, 1) * math.pi)
        if abs(s - 1) > 0.005:
            lay = lay.resize((max(1, int(lay.width * s)), max(1, int(lay.height * s))), Image.BILINEAR)
        cap_y = int(H * (0.125 if l.get("cta") else 0.76))
        frame.alpha_composite(lay, ((W - lay.width) // 2, cap_y - lay.height // 2))
        if l["who"] in tags:
            tg = tags[l["who"]]
            frame.alpha_composite(tg, ((W - tg.width) // 2, cap_y - lay.height // 2 - tg.height + 6))

    enc.stdin.write(frame.convert("RGB").tobytes())
    if fi % 150 == 0:
        print(f"  quadro {fi}/{nframes}", file=sys.stderr, flush=True)

enc.stdin.close()
enc.wait()
print("pronto:", args.saida, file=sys.stderr)
