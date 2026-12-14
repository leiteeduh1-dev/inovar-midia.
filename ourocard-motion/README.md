# Ourocard · Colecione momentos — Motion Graphics horizontal (16:9)

**Estudo criativo/conceito.** Não é peça oficial, encomendada ou aprovada pelo Banco do Brasil.

Animação de 34 s em 1920×1080, feita em HTML, CSS e JavaScript puros (sem dependências externas). A timeline é determinística: cada quadro é uma função do tempo `render(t)`.

## Cenas

| Tempo | Cena | Base |
|---|---|---|
| 0–6 s | **Abertura**: aproximação lenta na fachada, com brilho sobre o símbolo. Termina com uma cortina amarela na diagonal do letreiro. | `referencia-fachada.jpg` |
| 5–13 s | **Produto**: as linhas ciano são desenhadas, o título “Colecione momentos” sobe e o cartão preto entra em perspectiva com um reflexo de luz. | `referencia-cartoes.jpg` (recortes) |
| 12–26 s | **Detalhes**: a câmera percorre as 7 legendas do infográfico (banco emissor, chip, bandeira, titular, número, validade, CVV), revelando uma por vez. Depois recua para a visão geral. | `referencia-detalhes.png` |
| 26–34 s | **Encerramento**: os cartões sobem e se montam na composição da referência, com título, “Cartão do BB. Peça e Use.” e brilho no cartão preto. | `referencia-cartoes.jpg` (recortes) |

Todos os textos vêm das próprias referências. Nenhum benefício ou condição comercial foi acrescentado.

## Como executar

- **Prévia:** abra `index.html` no navegador.
  - Controles: iniciar/pausar (também pela barra de espaço), reiniciar, barra de tempo, velocidade (0,5× a 2×) e tela cheia.
  - Com `prefers-reduced-motion` ativo, a animação não inicia sozinha e os deslocamentos viram cortes.
- **Vídeo:** o arquivo `video/ourocard-colecione-momentos.mp4` tem 1920×1080, 30 fps e H.264.
  - Para gerar de novo: `node tools/render-mp4.mjs`. Para 60 fps, acrescente `--fps 60`.
  - Requer Playwright com Chromium e ffmpeg instalados.
  - Para gerar quadros de conferência: `node tools/render-mp4.mjs --stills 3,9,20`. Eles vão para `out/`.
- **Recortes:** para refazer os recortes das referências, rode `python3 tools/extrair_assets.py`. Requer pillow, numpy e opencv-python-headless.
  - O script só recorta pixels originais e remove o fundo chapado. Não redesenha logos nem cartões.

## Estrutura

```
index.html, styles.css, script.js
assets/            referências originais
assets/recortes/   cartões, títulos e chamada recortados (PNG com transparência)
tools/             extração de recortes e exportação MP4
video/             MP4 final
```

## Limitações e pendências

- A referência dos cartões tem só 1200×630 px. Ampliados, os cartões e títulos ficam um pouco suaves. Com arquivos em alta resolução (cartões isolados, logo vetorial e títulos em vetor), o acabamento melhora.
- O infográfico mostra nome e dados fictícios (“BRUNO P. SIQUEIRA”, “1234 5678…”, “123”), exatamente como na referência. Vale confirmar se podem aparecer na peça.
- O uso de marca, cartões e fachada depende de autorização/validação do Banco do Brasil.
- O vídeo não tem trilha sonora.
