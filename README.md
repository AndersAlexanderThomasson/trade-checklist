# Trade-Checklist

Mobile-first German PWA for a fast 11-point pre-trade checklist. All data stays on-device (`localStorage`). No backend.

**Live:** [https://andersalexanderthomasson.github.io/trade-checklist/](https://andersalexanderthomasson.github.io/trade-checklist/)

GitHub Pages: branch `main`, folder `/docs`.

## Local preview

Serve the `docs/` folder under the Pages path:

```bash
python3 - <<'PY'
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path

ROOT = Path("docs").resolve()

class Handler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        if path.startswith("/trade-checklist"):
            path = path[len("/trade-checklist"):] or "/"
        rel = path.lstrip("/") or "index.html"
        return str(ROOT / rel)

ThreadingHTTPServer(("127.0.0.1", 8080), Handler).serve_forever()
PY
```

Open [http://127.0.0.1:8080/trade-checklist/](http://127.0.0.1:8080/trade-checklist/).

## Export schema

JSON export (`schemaVersion: 1`) and CSV use ISO-8601 timestamps so checks can later be imported into `pre-trade-check`.
