# Ourocard · Colecione momentos — Motion Graphics horizontal (16:9)

**Estudo criativo/conceito.** Não é peça oficial, encomendada ou aprovada pelo Banco do Brasil.

Animação de 31 s em 1920×1080, com narração e efeitos sonoros, feita em HTML, CSS e JavaScript puros (sem dependências externas). A timeline é determinística: cada quadro é uma função do tempo `render(t)`. As marcações de tempo ficam em `timeline.js`, que a animação e a geração de áudio leem.

## Cenas e narração

| Tempo | Cena | Narração |
|---|---|---|
| 0–7 s | **Abertura**: fundo amarelo, linhas ciano, título “Colecione momentos” e o cartão preto entrando em perspectiva com reflexo de luz. | “Cada momento tem seu valor. E cada conquista merece ser vivida ao máximo.” |
| 7–18 s | **Detalhes**: transição circular para o infográfico. A câmera percorre as 7 legendas (banco emissor, chip, bandeira, titular, número, validade, CVV), revelando uma por vez. | “Mais do que um cartão, uma conexão com novas possibilidades, design, tecnologia e praticidade que acompanham você em todos os momentos.” |
| 18–31 s | **Encerramento**: cortina amarela. Os cartões sobem e pousam na composição da referência, com título, brilhos e “Cartão do BB. Peça e Use.” | “Ourocard, a experiência de ter o Banco do Brasil com você. Porque a vida acontece agora. Banco do Brasil. Ourocard, peça o seu.” |

A narração é o arquivo enviado (`assets/audio/narracao.wav`), posicionada em 0,6 s.

Os efeitos sonoros são sintetizados por código, sem samples de terceiros: whooshes nas transições, “pops” no título, tiques nas legendas, brilho, subida com impacto quando os cartões pousam e um acorde final. Todos os textos da tela vêm das referências.

## Como executar

- **Prévia:** abra `index.html` no navegador e clique em ▶. O navegador só libera o som depois de um clique.
  - Controles: iniciar/pausar (também pela barra de espaço), reiniciar, barra de tempo, velocidade, som liga/desliga e tela cheia.
  - Com `prefers-reduced-motion` ativo, os deslocamentos viram cortes.
- **Vídeo:** o arquivo `video/ourocard-colecione-momentos.mp4` tem 1920×1080, 30 fps, H.264 e áudio AAC.
- **Áudio:** `python3 tools/gerar_audio.py` gera `assets/audio/efeitos.wav` (só efeitos, para edição) e `trilha.m4a` (mix masterizado a −16 LUFS).
- **Vídeo de novo:** `node tools/render-mp4.mjs` junta os quadros com `trilha.m4a`. Para 60 fps, acrescente `--fps 60`.
  - Para gerar quadros de conferência: `--stills 3,9,20`, que vão para `out/`.
- **Recortes:** `python3 tools/extrair_assets.py` refaz os recortes das referências. Ele só recorta pixels originais e não redesenha logos nem cartões.
- **Mudar o ritmo:** edite `timeline.js` e rode de novo os dois scripts. Imagem e som continuam sincronizados.

## Estrutura

```
index.html, styles.css, script.js, timeline.js
assets/            referências originais (a foto da fachada não é mais usada)
assets/audio/      narração, efeitos e trilha mixada
assets/recortes/   cartões, títulos e chamada recortados (PNG com transparência)
tools/             extração de recortes e exportação MP4
video/             MP4 final
```

## Limitações e pendências

- A referência dos cartões tem só 1200×630 px. Ampliados, os cartões e títulos ficam um pouco suaves. Com arquivos em alta resolução (cartões isolados, logo vetorial e títulos em vetor), o acabamento melhora.
- O infográfico mostra nome e dados fictícios (“BRUNO P. SIQUEIRA”, “1234 5678…”, “123”), exatamente como na referência. Vale confirmar se podem aparecer na peça.
- O uso de marca, cartões e fachada depende de autorização/validação do Banco do Brasil.
- Não há trilha musical, só narração e efeitos. Se quiser música, ela precisa ser licenciada.
