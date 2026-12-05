# Serveur de voix Qwen3-TTS pour Clipia Chat (gratuit, sur ton PC)
# POST /v1/audio/speech  {"input": "texte", "voice": "Serena", "language": "French"}  ->  audio WAV
import io, json, os, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel

PORT = int(os.environ.get("CLIPIA_TTS_PORT", "8880"))
GPU = torch.cuda.is_available()
MODELE = os.environ.get("CLIPIA_TTS_MODELE", "Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice" if GPU else "Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice")
print(f"Chargement de {MODELE} sur {'la carte graphique' if GPU else 'le processeur (plus lent)'}...", flush=True)
kw = dict(device_map="cuda:0", dtype=torch.bfloat16) if GPU else dict(device_map="cpu", dtype=torch.float32)
modele = Qwen3TTSModel.from_pretrained(MODELE, **kw)
VOIX = {"Serena","Vivian","Ryan","Aiden","Eric","Dylan","Uncle_Fu","Ono_Anna","Sohee"}
verrou = threading.Lock()
print(f"Voix Qwen prête : http://localhost:{PORT}", flush=True)

class H(BaseHTTPRequestHandler):
    def cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    def do_OPTIONS(self):
        self.send_response(204); self.cors(); self.end_headers()
    def do_GET(self):
        self.send_response(200); self.cors(); self.send_header("Content-Type", "application/json"); self.end_headers()
        self.wfile.write(json.dumps({"ok": True, "modele": MODELE, "voix": sorted(VOIX)}).encode())
    def do_POST(self):
        if self.path.rstrip("/") != "/v1/audio/speech":
            self.send_response(404); self.cors(); self.end_headers(); return
        try:
            n = int(self.headers.get("Content-Length", "0"))
            d = json.loads(self.rfile.read(n) or b"{}")
            texte = str(d.get("input", "")).strip()[:1500]
            voix = d.get("voice") if d.get("voice") in VOIX else "Serena"
            if not texte: raise ValueError("texte vide")
            with verrou:
                wavs, sr = modele.generate_custom_voice(text=texte, language=d.get("language", "French"), speaker=voix)
            buf = io.BytesIO(); sf.write(buf, wavs[0], sr, format="WAV"); data = buf.getvalue()
            self.send_response(200); self.cors(); self.send_header("Content-Type", "audio/wav"); self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data)
        except Exception as e:
            self.send_response(500); self.cors(); self.send_header("Content-Type", "application/json"); self.end_headers()
            self.wfile.write(json.dumps({"erreur": str(e)}).encode())
    def log_message(self, *a): pass

ThreadingHTTPServer(("0.0.0.0", PORT), H).serve_forever()
