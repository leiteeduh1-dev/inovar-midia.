# EDU CELL — Comercial 3D (Motion Graphics)

Vídeo publicitário vertical 9:16, 4K (2160×3840), 30 fps, 36 s, sincronizado palavra a palavra com a narração (`src/audio.wav`).

**Arquivo final:** `EDU-CELL-comercial-4K.mp4`

## Roteiro × narração

| Tempo | Narração | Cena |
|---|---|---|
| 0,0–1,4 s | "Seu celular apresentou algum problema…" | Túnel de luzes azuis, smartphone 3D chega girando |
| 1,4–3,5 s | "…não precisa se preocupar." | Tela quebra (estilhaços em câmera lenta), falhas, sistema congela, apaga |
| 3,5–10,2 s | "Na EduCell… assistência técnica especializada… celulares e tablets." | Giro 360°, anel de scanner reconstrói a tela, logo EDU CELL acende em neon, tablet entra |
| 10,2–17,6 s | Serviços | Câmera "mergulha" na tela; 5 serviços em 3D, cada um entra na palavra falada |
| 17,6–23,2 s | "Qualidade, confiança… atendimento que faz a diferença." | Técnico: mãos com chave de precisão e pinça, placa, bateria, scanner de diagnóstico |
| 23,2–26,4 s | "Quebrou? Travou? Parou de funcionar?" | Cortes rápidos: tela trinca, trava, apaga |
| 26,4–36,0 s | "Conte com a EduCell… cuidando do seu aparelho, conectando você ao que importa." | Parede de smartphones 3D, logo com impacto + onda de choque, textos finais, "ATENDIMENTO EM CANGAS" |

## Como renderizar de novo

```bash
npm install
python3 -m http.server 8765 &            # servir a pasta
node tools/preview.js /tmp/prev 4.2 12 28  # prévias rápidas (540×960)
# render 4K em 3 partes paralelas
node tools/render.js build/seg0.mp4 0 360 &
node tools/render.js build/seg1.mp4 360 720 &
node tools/render.js build/seg2.mp4 720 1080 &
python3 tools/audio.py src/audio.wav build/mix.wav   # trilha + efeitos + narração
```

Depois junte os trechos com o áudio (veja o comando `ffmpeg` em `tools/finalize.sh`).

- `src/main.js`: toda a animação 3D (Three.js). Os tempos ficam no objeto `T`, no topo do arquivo.
- `src/index.html`: textos e tipografia (camada HTML sobre o 3D).
- `tools/audio.py`: trilha eletrônica e efeitos sonoros sintetizados, mixados com a narração (com ducking).
