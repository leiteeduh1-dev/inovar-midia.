#!/usr/bin/env bash
# Higgsfield Genjutsu (video-to-video) via API.
#
# Uso:
#   tools/genjutsu.sh motion  <video_url> <img_url> [img_url...]   # transfere o movimento do vídeo para o(s) personagem(ns) das imagens
#   tools/genjutsu.sh swap    <video_url> <img_url> [img_url...]   # troca um objeto/personagem do vídeo pelo das imagens
#   tools/genjutsu.sh restyle <video_url> <preset_id> [img_url...] # muda o estilo visual (mantém movimento e áudio)
#   tools/genjutsu.sh presets                                      # lista os estilos disponíveis para restyle
#
# Variáveis opcionais: PROMPT="..."  RESOLUTION=480p|720p|1080p  OUT=saida.mp4
#
# Regras da API: vídeo de 4 a 30 s (acima disso corta nos 30 s), URLs públicas
# e diretas (nada de página de player), até 8 imagens (restyle: até 5).
#
# Autenticação: header "Authorization: Key <id>:<secret>".
# Na sessão do Claude Code o proxy injeta a chave; fora dela, exporte
# HF_API_KEY_ID e HF_API_KEY_SECRET.
set -euo pipefail

API=https://api.higgsfield.ai
AUTH="Key ${HF_API_KEY_ID:-dummy}:${HF_API_KEY_SECRET:-dummy}"
RESOLUTION=${RESOLUTION:-720p}
PROMPT=${PROMPT:-}

call() { curl -sS --fail-with-body -H "Authorization: $AUTH" -H "Content-Type: application/json" "$@"; }

mode=${1:-}; shift || true
case "$mode" in
  presets)
    call "$API/models/higgsfield/genjutsu/restyle/v1.0/presets" | jq '.items[] | {id, name}' 2>/dev/null \
      || call "$API/models/higgsfield/genjutsu/restyle/v1.0/presets"
    exit 0 ;;
  motion|swap)
    [ $# -ge 2 ] || { sed -n '2,13p' "$0"; exit 1; }
    endpoint=$([ "$mode" = motion ] && echo motion-transfer || echo object-swap)
    video=$1; shift
    body=$(jq -n --arg v "$video" --arg p "$PROMPT" --arg r "$RESOLUTION" \
      '{video_url:$v, prompt:$p, resolution:$r, image_urls:$ARGS.positional}' --args "$@") ;;
  restyle)
    [ $# -ge 2 ] || { sed -n '2,13p' "$0"; exit 1; }
    endpoint=restyle
    video=$1; preset=$2; shift 2
    body=$(jq -n --arg v "$video" --arg id "$preset" --arg p "$PROMPT" --arg r "$RESOLUTION" \
      '{video_url:$v, preset_id:$id, prompt:$p, resolution:$r, image_urls:$ARGS.positional}' --args "$@") ;;
  *) sed -n '2,13p' "$0"; exit 1 ;;
esac

echo "Enviando para Genjutsu ($endpoint, $RESOLUTION)..."
resp=$(call -X POST "$API/higgsfield/genjutsu/$endpoint/v1.0" \
  -H "Idempotency-Key: $(cat /proc/sys/kernel/random/uuid)" -d "$body")
id=$(echo "$resp" | jq -r .request_id)
echo "request_id: $id"

while :; do
  sleep 10
  st=$(call "$API/requests/$id/status")
  status=$(echo "$st" | jq -r .status)
  echo "  status: $status"
  case "$status" in
    completed) break ;;
    failed|nsfw|canceled) echo "$st" | jq .; exit 1 ;;
  esac
done

url=$(echo "$st" | jq -r '.video.url // .videos[0].url')
out=${OUT:-genjutsu-$id.mp4}
curl -sS -L -o "$out" "$url"
echo "Pronto: $out"
echo "URL (vale ~7 dias): $url"
