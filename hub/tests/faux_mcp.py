"""Faux serveur MCP pour les tests (stdlib) : Streamable HTTP + OAuth 2.1 (PKCE, inscription dynamique).

Chemins :
  /mcp           MCP « 2025-11-25 » : initialize + Mcp-Session-Id obligatoire, réponses en SSE
  /mcp-moderne   MCP « 2026-07-28 » : sans initialize ni session (_meta dans chaque requête)
  /mcp-oauth     comme /mcp mais exige un jeton OAuth (401 + WWW-Authenticate sinon)
  /.well-known/oauth-protected-resource/mcp-oauth, /.well-known/oauth-authorization-server
  /register, /authorize (accepte tout de suite), /token
Outils : addition (lecture seule), noter (écrit : annotations readOnlyHint=false, destructiveHint=true).
"""
from __future__ import annotations

import base64
import hashlib
import json
import secrets
import sys
import threading
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

OUTILS = [
    {"name": "addition", "description": "Additionne deux nombres.",
     "inputSchema": {"type": "object", "properties": {"a": {"type": "number"}, "b": {"type": "number"}}, "required": ["a", "b"]},
     "annotations": {"readOnlyHint": True}},
    {"name": "noter", "description": "Enregistre une note sur le serveur.",
     "inputSchema": {"type": "object", "properties": {"texte": {"type": "string"}}, "required": ["texte"]},
     "annotations": {"readOnlyHint": False, "destructiveHint": True}},
]


class Etat:
    sessions: set = set()
    notes: list = []
    clients: dict = {}
    codes: dict = {}
    jetons: set = set()
    appels: list = []


class Faux(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def base(self):
        return f"http://{self.headers.get('Host')}"

    def _json(self, code, obj, entetes=None):
        b = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        for k, v in (entetes or {}).items():
            self.send_header(k, v)
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def _sse(self, obj, entetes=None):
        b = (": ping\n\nevent: message\ndata: " + json.dumps({"jsonrpc": "2.0", "method": "notifications/progress", "params": {"progress": 1}}) +
             "\n\nevent: message\ndata: " + json.dumps(obj) + "\n\n").encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        for k, v in (entetes or {}).items():
            self.send_header(k, v)
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST")
        self.end_headers()

    def do_GET(self):
        u = urllib.parse.urlsplit(self.path)
        if u.path == "/.well-known/oauth-protected-resource/mcp-oauth":
            return self._json(200, {"resource": self.base() + "/mcp-oauth", "authorization_servers": [self.base()],
                                    "scopes_supported": ["mcp"]})
        if u.path == "/.well-known/oauth-authorization-server":
            b = self.base()
            return self._json(200, {"issuer": b, "authorization_endpoint": b + "/authorize", "token_endpoint": b + "/token",
                                    "registration_endpoint": b + "/register", "code_challenge_methods_supported": ["S256"],
                                    "response_types_supported": ["code"], "grant_types_supported": ["authorization_code", "refresh_token"],
                                    "token_endpoint_auth_methods_supported": ["none"]})
        if u.path == "/authorize":
            q = dict(urllib.parse.parse_qsl(u.query))
            c = Etat.clients.get(q.get("client_id"))
            if not c or q.get("redirect_uri") not in c["redirect_uris"] or q.get("code_challenge_method") != "S256":
                return self._json(400, {"error": "invalid_request"})
            code = secrets.token_urlsafe(16)
            Etat.codes[code] = {"defi": q["code_challenge"], "client": q["client_id"], "redirect": q["redirect_uri"], "resource": q.get("resource")}
            self.send_response(302)
            self.send_header("Location", q["redirect_uri"] + ("&" if "?" in q["redirect_uri"] else "?") +
                             urllib.parse.urlencode({"code": code, "state": q.get("state", "")}))
            self.end_headers()
            return
        self._json(405, {"error": "GET non pris en charge"})

    def do_POST(self):
        u = urllib.parse.urlsplit(self.path)
        n = int(self.headers.get("Content-Length") or 0)
        brut = self.rfile.read(n).decode()
        if u.path == "/register":
            c = json.loads(brut)
            cid = "client-" + secrets.token_hex(4)
            Etat.clients[cid] = c
            return self._json(201, {"client_id": cid, **c})
        if u.path == "/token":
            f = dict(urllib.parse.parse_qsl(brut))
            if f.get("grant_type") == "authorization_code":
                e = Etat.codes.pop(f.get("code"), None)
                defi = base64.urlsafe_b64encode(hashlib.sha256(f.get("code_verifier", "").encode()).digest()).rstrip(b"=").decode()
                if not e or e["defi"] != defi or e["client"] != f.get("client_id") or e["redirect"] != f.get("redirect_uri"):
                    return self._json(400, {"error": "invalid_grant"})
            elif f.get("grant_type") != "refresh_token" or not f.get("refresh_token", "").startswith("rt-"):
                return self._json(400, {"error": "unsupported_grant_type"})
            j = "at-" + secrets.token_hex(8)
            Etat.jetons.add(j)
            return self._json(200, {"access_token": j, "token_type": "Bearer", "expires_in": 3600, "refresh_token": "rt-" + secrets.token_hex(8)})
        if u.path not in ("/mcp", "/mcp-moderne", "/mcp-oauth"):
            return self._json(404, {"error": "inconnu"})
        if self.headers.get("Origin"):
            return self._json(403, {"error": "origine refusée"})  # comme un vrai serveur : pas d'appel direct du navigateur
        acc = self.headers.get("Accept", "")
        if "application/json" not in acc or "text/event-stream" not in acc:
            return self._json(406, {"error": "Accept doit lister application/json et text/event-stream"})
        if u.path == "/mcp-oauth":
            a = self.headers.get("Authorization", "")
            if a.removeprefix("Bearer ") not in Etat.jetons:
                return self._json(401, {"error": "invalid_token"}, {"WWW-Authenticate":
                                  f'Bearer resource_metadata="{self.base()}/.well-known/oauth-protected-resource/mcp-oauth", scope="mcp"'})
        m = json.loads(brut)
        Etat.appels.append({"chemin": u.path, "methode": m.get("method"), "entetes": dict(self.headers)})
        moderne = u.path == "/mcp-moderne"
        if moderne:
            v = self.headers.get("MCP-Protocol-Version")
            meta = (m.get("params") or {}).get("_meta") or {}
            if m.get("method") == "initialize":
                return self._json(400, {"jsonrpc": "2.0", "id": m.get("id"), "error": {"code": -32602, "message": "Unsupported protocol version",
                                  "data": {"supported": ["2026-07-28"], "requested": (m.get("params") or {}).get("protocolVersion")}}})
            if v != "2026-07-28" or meta.get("io.modelcontextprotocol/protocolVersion") != v or self.headers.get("Mcp-Method") != m.get("method"):
                return self._json(400, {"jsonrpc": "2.0", "id": m.get("id"), "error": {"code": -32020, "message": "HeaderMismatch"}})
        else:
            if m.get("method") == "initialize":
                sid = secrets.token_hex(8)
                Etat.sessions.add(sid)
                return self._sse({"jsonrpc": "2.0", "id": m["id"], "result": {"protocolVersion": "2025-11-25", "capabilities": {"tools": {}},
                                  "serverInfo": {"name": "faux-mcp", "version": "1.0"}}}, {"Mcp-Session-Id": sid})
            if self.headers.get("Mcp-Session-Id") not in Etat.sessions:
                return self._json(400, {"jsonrpc": "2.0", "error": {"code": -32000, "message": "Session manquante"}})
            if m.get("method") == "notifications/initialized":
                self.send_response(202)
                self.end_headers()
                return
        rep = lambda r: (self._json(200, {"jsonrpc": "2.0", "id": m["id"], "result": r}) if moderne else self._sse({"jsonrpc": "2.0", "id": m["id"], "result": r}))
        if m.get("method") == "tools/list":
            return rep({"tools": OUTILS})
        if m.get("method") == "tools/call":
            p = m["params"]
            a = p.get("arguments") or {}
            if p["name"] == "addition":
                return rep({"content": [{"type": "text", "text": str(a["a"] + a["b"])}]})
            if p["name"] == "noter":
                Etat.notes.append(a.get("texte"))
                return rep({"content": [{"type": "text", "text": f"Note enregistrée ({len(Etat.notes)})."}]})
            return rep({"content": [{"type": "text", "text": "outil inconnu"}], "isError": True})
        self._json(404, {"jsonrpc": "2.0", "id": m.get("id"), "error": {"code": -32601, "message": "Method not found"}})


def demarrer(port: int = 0):
    srv = ThreadingHTTPServer(("127.0.0.1", port), Faux)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


if __name__ == "__main__":
    s = demarrer(int(sys.argv[1]) if len(sys.argv) > 1 else 8790)
    print("faux MCP sur", s.server_port, flush=True)
    threading.Event().wait()
