"""Serveur statique de test pour le dossier out/ : renvoie 404.html avec le code 404 (comme Apache/Hostinger).

    python3 tests/serve.py [port] [sous-dossier]

Le sous-dossier facultatif (ex. /aurasite) reproduit une adresse de test GitHub Pages : le site
est alors servi sous http://localhost:PORT/aurasite/ et rien n'est servi à la racine.

AURA_SLOW_MS=800 retarde chaque fichier de données (/data/*.json) : c'est la connexion mobile lente,
celle qui révèle les écrans lus avant que leur contenu soit arrivé."""
import http.server, os, sys, time

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "out")
PREFIX = (sys.argv[2] if len(sys.argv) > 2 else "").rstrip("/")
SLOW = int(os.environ.get("AURA_SLOW_MS", "0")) / 1000

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)
    def do_GET(self):
        if SLOW and "/data/" in self.path:
            time.sleep(SLOW)
        super().do_GET()
    def translate_path(self, path):
        if PREFIX:
            bare = path.split("?", 1)[0].split("#", 1)[0]
            if bare != PREFIX and not bare.startswith(PREFIX + "/"):
                return os.path.join(ROOT, "__hors_sous_dossier__")   # inexistant -> 404
            path = path[len(PREFIX):] or "/"
        return super().translate_path(path)
    def send_error(self, code, message=None, explain=None):
        if code == 404:
            body = open(os.path.join(ROOT, "404.html"), "rb").read()
            self.send_response(404); self.send_header("Content-Type", "text/html; charset=utf-8"); self.send_header("Content-Length", str(len(body))); self.end_headers()
            if self.command != "HEAD": self.wfile.write(body)
            return
        super().send_error(code, message, explain)
    def log_message(self, *a):
        pass

http.server.ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 4173), Handler).serve_forever()
