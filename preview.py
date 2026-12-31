"""Serve only deployable assets, never the project directory or key exports."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import webbrowser

ROOT = Path(__file__).resolve().parent
PUBLIC = set('index.html style.css vault.css app.js vault.js catalog.js sw.js manifest.webmanifest data/catalog.json icons/icon.svg icons/icon-192.png icons/icon-512.png icons/maskable-512.png icons/apple-touch-icon.png'.split())
TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json'}
ADDRESS = '127.0.0.1:18329'


class Preview(BaseHTTPRequestHandler):
    def do_GET(self):
        name = urlsplit(self.path).path.lstrip('/') or 'index.html'
        if self.headers.get('Host') != ADDRESS or (name not in PUBLIC and name != 'LICENSE.txt'):
            return self.send_error(404)
        file = ROOT / ('LICENSE' if name == 'LICENSE.txt' else name)
        if not file.is_file():
            return self.send_error(404)
        data = file.read_bytes()
        self.send_response(200)
        self.send_header('Content-Type', TYPES.get(file.suffix, 'text/plain; charset=utf-8'))
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('X-Frame-Options', 'DENY')
        self.end_headers()
        self.wfile.write(data)


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 18329), Preview) as server:
        url = 'http://' + ADDRESS + '/'
        print(url, 'Press Ctrl+C to stop.', flush=True)
        webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
