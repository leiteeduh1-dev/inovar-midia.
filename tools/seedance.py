#!/usr/bin/env python3
"""Seedance 2.5 (Higgsfield) — gera vídeo a partir de texto, com fluxo de rascunho.

Uso:
  python3 tools/seedance.py gerar "prompt" [--duracao 8] [--resolucao 720p] [--formato 9:16]
                                           [--sem-audio] [--rascunho] [--saida arquivo.mp4]
  python3 tools/seedance.py finalizar <draft_request_id> [--saida arquivo.mp4]
  python3 tools/seedance.py status <request_id>

Credencial: variável HF_KEY ("KEY_ID:KEY_SECRET"). Em sessões onde o proxy injeta a
credencial, um valor fictício basta.

Preço (USD/segundo): 480p 0,1177 | 720p 0,2647 | 1080p 0,6518.
Rascunho = 480p; finalizar = 1080p cobrado à parte.
"""
import argparse, json, os, sys, time, urllib.request, urllib.error

API = "https://api.higgsfield.ai"
MODEL = "bytedance/seedance-2.5"
PRICE = {"480p": 0.1177, "720p": 0.2647, "1080p": 0.6518}


def call(method, path, body=None):
    req = urllib.request.Request(
        API + path if path.startswith("/") else path,
        method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={
            "Authorization": "Key " + os.environ.get("HF_KEY", "dummy:dummy"),
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        sys.exit(f"HTTP {e.code}: {e.read().decode(errors='replace')}")


def wait(sub):
    rid = sub["request_id"]
    url = sub.get("status_url") or f"/requests/{rid}/status"
    print(f"request_id: {rid}", file=sys.stderr)
    while True:
        st = call("GET", url)
        s = st.get("status")
        print(f"  status: {s}", file=sys.stderr)
        if s == "completed":
            return st
        if s in ("failed", "nsfw", "canceled"):
            sys.exit(f"Terminou com status '{s}': {st.get('error', '')}")
        time.sleep(10)


def download(st, out):
    url = st["video"]["url"]
    print(url)
    if out:
        urllib.request.urlretrieve(url, out)
        print(f"salvo em {out}", file=sys.stderr)


def main():
    p = argparse.ArgumentParser()
    sp = p.add_subparsers(dest="cmd", required=True)
    g = sp.add_parser("gerar")
    g.add_argument("prompt")
    g.add_argument("--duracao", type=int, default=5)
    g.add_argument("--resolucao", default="720p", choices=list(PRICE))
    g.add_argument("--formato", default="9:16",
                   choices=["16:9", "4:3", "1:1", "3:4", "9:16", "21:9"])
    g.add_argument("--sem-audio", action="store_true")
    g.add_argument("--rascunho", action="store_true")
    g.add_argument("--saida")
    f = sp.add_parser("finalizar")
    f.add_argument("draft_id")
    f.add_argument("--saida")
    s = sp.add_parser("status")
    s.add_argument("request_id")
    a = p.parse_args()

    if a.cmd == "status":
        print(json.dumps(call("GET", f"/requests/{a.request_id}/status"), indent=2))
        return
    if a.cmd == "finalizar":
        sub = call("POST", f"/{MODEL}/finalize-draft",
                   {"draft_id": a.draft_id, "resolution": "1080p"})
        download(wait(sub), a.saida)
        return

    if not 4 <= a.duracao <= 30:
        sys.exit("duração deve estar entre 4 e 30 s")
    res = "480p" if a.rascunho else a.resolucao
    print(f"custo estimado: US$ {PRICE[res] * a.duracao:.2f}", file=sys.stderr)
    body = {
        "prompt": a.prompt, "duration": a.duracao, "resolution": res,
        "aspect_ratio": a.formato, "generate_audio": not a.sem_audio,
        "draft": a.rascunho, "output_format": "mp4",
    }
    st = wait(call("POST", f"/{MODEL}/text-to-video", body))
    download(st, a.saida)
    if a.rascunho:
        print(f"rascunho pronto — para 1080p: python3 tools/seedance.py finalizar {st['request_id']}",
              file=sys.stderr)


if __name__ == "__main__":
    main()
