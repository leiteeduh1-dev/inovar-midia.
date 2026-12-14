"""Gera recortes com transparência a partir das imagens de referência.

Não redesenha nada: apenas recorta pixels originais e torna o fundo chapado
transparente. Uso:  python3 tools/extrair_assets.py   (de dentro de ourocard-motion/)
Requer: pip install pillow numpy opencv-python-headless
"""
import json
import numpy as np
import cv2
from PIL import Image

SRC = "assets/referencia-cartoes.jpg"
OUT = "assets/recortes/"
BG = np.array([244, 245, 1], dtype=np.float32)      # amarelo chapado da referência
BLUE = np.array([58, 92, 240], dtype=np.float32)     # azul da tipografia

img = np.array(Image.open(SRC).convert("RGB")).astype(np.float32)
H, W, _ = img.shape
dist = np.linalg.norm(img - BG, axis=2)


def save_rgba(rgb, alpha, box, name):
    x0, y0, x1, y1 = box
    rgba = np.dstack([rgb[y0:y1, x0:x1], (alpha[y0:y1, x0:x1] * 255)]).clip(0, 255).astype(np.uint8)
    Image.fromarray(rgba, "RGBA").save(OUT + name, optimize=True)
    return {"x": int(x0), "y": int(y0), "w": int(x1 - x0), "h": int(y1 - y0)}


meta = {}

# ---------- Tipografia: chaveia o azul sobre o amarelo (alpha pela projeção) ----------
def key_text(box, name):
    d = BLUE - BG
    a = ((img - BG) @ d) / (d @ d)
    a = np.clip(a, 0, 1)
    a[a < 0.06] = 0
    # cor "despremultiplicada" -> azul puro da peça
    rgb = np.where(a[..., None] > 0, BG + (img - BG) / np.maximum(a[..., None], 1e-3), BLUE)
    rgb = np.clip(rgb, 0, 255)
    mask = np.zeros_like(a)
    x0, y0, x1, y1 = box
    mask[y0:y1, x0:x1] = a[y0:y1, x0:x1]
    ys, xs = np.nonzero(mask > 0.05)
    tb = (xs.min() - 2, ys.min() - 2, xs.max() + 3, ys.max() + 3)
    meta[name] = save_rgba(rgb, mask, tb, name)

key_text((380, 10, 850, 66), "titulo-colecione.png")
key_text((380, 66, 850, 140), "titulo-momentos.png")
key_text((640, 170, 840, 245), "chamada.png")

# ---------- Grupo de cartões ----------
work = img.copy()
cyan = (img[..., 2] > 170) & (img[..., 0] < 110) & (img[..., 1] > 150)
work[cyan] = BG                       # remove as linhas ciano (refeitas em SVG)
work[170:245, 640:840] = BG           # remove a chamada (reposicionada à parte)
work[:145] = BG                       # remove o título
d2 = np.linalg.norm(work - BG, axis=2)
cand = (d2 > 22).astype(np.uint8)
cand = cv2.morphologyEx(cand, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
n, lab, stats, _ = cv2.connectedComponentsWithStats(cand)
keep = np.zeros_like(cand)
for i in range(1, n):
    if stats[i, cv2.CC_STAT_AREA] > 4000:
        keep[lab == i] = 1
# preenche buracos (logos/textos dentro dos cartões)
cnts, _ = cv2.findContours(keep, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
filled = np.zeros_like(keep)
cv2.drawContours(filled, cnts, -1, 1, -1)
core = cv2.erode(filled, np.ones((3, 3), np.uint8))
edge = np.clip(d2 / 40.0, 0, 1) * cv2.dilate(filled, np.ones((3, 3), np.uint8))
alpha = np.maximum(core.astype(np.float32), edge)
alpha = cv2.GaussianBlur(alpha, (3, 3), 0)
ys, xs = np.nonzero(alpha > 0.02)
box = (xs.min(), ys.min(), xs.max() + 1, H)
meta["cartoes.png"] = save_rgba(img, alpha, box, "cartoes.png")

# ---------- Cartão preto isolado (está por cima de todos) ----------
dark = ((img.mean(axis=2) < 95) & (np.arange(H)[:, None] > 140)).astype(np.uint8)
n, lab, stats, _ = cv2.connectedComponentsWithStats(dark)
big = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])
pts = np.column_stack(np.nonzero(lab == big))[:, ::-1]
hull = cv2.convexHull(pts.astype(np.int32))
m = np.zeros((H, W), np.uint8)
cv2.fillConvexPoly(m, hull, 1)
m = cv2.dilate(m, np.ones((5, 5), np.uint8))          # inclui a borda prateada
core = cv2.erode(m, np.ones((7, 7), np.uint8)).astype(np.float32)
a = np.maximum(core, m * np.clip((dist - 25) / 60.0, 0, 1))
a = cv2.GaussianBlur(a, (3, 3), 0)
ys, xs = np.nonzero(a > 0.02)
bb = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
meta["cartao-preto.png"] = save_rgba(img, a, bb, "cartao-preto.png")
# polígono simplificado (para brilho via clip-path), em % do recorte
poly = cv2.approxPolyDP(hull, 3, True)[:, 0, :]
meta["cartao-preto.png"]["poly"] = [
    [round(float(px - bb[0]) / (bb[2] - bb[0]) * 100, 2), round(float(py - bb[1]) / (bb[3] - bb[1]) * 100, 2)]
    for px, py in poly
]

json.dump(meta, open(OUT + "recortes.json", "w"), indent=1)
print(json.dumps(meta, indent=1))
