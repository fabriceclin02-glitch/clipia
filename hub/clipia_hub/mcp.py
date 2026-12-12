"""Relais MCP (Model Context Protocol) pour l'app Clipia.

Le navigateur ne peut pas parler à la plupart des serveurs MCP distants (CORS, en-têtes de session
illisibles). L'app envoie donc chaque requête HTTP au hub, qui la transmet telle quelle et rend la
réponse (statut, type, corps, en-têtes utiles). Toute la logique MCP (initialize, tools/list,
tools/call, OAuth) reste dans l'app (app-plus/js/plus-mcp.js).

Garde-fous : https seulement (http admis pour 127.0.0.1/localhost), méthodes POST/GET/DELETE,
réponse limitée à 8 Mo, pas de redirection suivie vers un autre hôte, clés jamais enregistrées ici.
"""
from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request

MAX = 8 * 1024 * 1024
ENTETES_RENDUS = ("content-type", "mcp-session-id", "www-authenticate", "mcp-protocol-version", "location")
ENTETES_INTERDITS = {"host", "content-length", "connection", "transfer-encoding", "cookie"}


class _SansRedirection(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if urllib.parse.urlsplit(newurl).netloc != urllib.parse.urlsplit(req.full_url).netloc:
            return None  # l'app voit la redirection et décide
        return super().redirect_request(req, fp, code, msg, headers, newurl)


_OUVREUR = urllib.request.build_opener(_SansRedirection)


def _url_ok(url: str) -> bool:
    u = urllib.parse.urlsplit(url)
    if u.scheme == "https" and u.hostname:
        return True
    return u.scheme == "http" and u.hostname in ("127.0.0.1", "localhost")


def relayer(c: dict) -> dict:
    url = str(c.get("url", ""))
    if not _url_ok(url):
        raise ValueError("Adresse refusée : https:// obligatoire (http seulement pour 127.0.0.1).")
    methode = str(c.get("methode", "POST")).upper()
    if methode not in ("POST", "GET", "DELETE"):
        raise ValueError("Méthode refusée.")
    entetes = {str(k): str(v) for k, v in (c.get("entetes") or {}).items() if str(k).lower() not in ENTETES_INTERDITS}
    entetes.setdefault("User-Agent", "Clipia-AI-Hub")
    corps = c.get("corps")
    data = None
    if corps is not None:
        data = (corps if isinstance(corps, str) else json.dumps(corps)).encode("utf-8")
    req = urllib.request.Request(url, data=data, method=methode, headers=entetes)
    delai = min(float(c.get("delai", 120)), 600)
    try:
        r = _OUVREUR.open(req, timeout=delai)
        statut, h, flux = r.status, r.headers, r
    except urllib.error.HTTPError as e:
        statut, h, flux = e.code, e.headers, e
    except urllib.error.URLError as e:
        return {"statut": 0, "erreur": f"Connexion impossible : {e.reason}"}
    brut = flux.read(MAX + 1)
    tronque = len(brut) > MAX
    return {"statut": statut, "entetes": {k: h.get(k) for k in ENTETES_RENDUS if h.get(k)},
            "corps": brut[:MAX].decode("utf-8", errors="replace"), "tronque": tronque}
