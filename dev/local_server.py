"""Local stand-in for the Netlify site: serves site/ and answers /api/llm the same way the
edge function does. Reads NVIDIA_API_KEY (and NIM_MODEL) from .env.

Run:  python dev/local_server.py   then open http://localhost:8862
"""
import json
import os
import urllib.error
import urllib.request
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
for line in (ROOT / ".env").read_text().splitlines() if (ROOT / ".env").exists() else []:
    if "=" in line and not line.lstrip().startswith("#"):
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip())
KEY = os.environ.get("NVIDIA_API_KEY", "")
MODEL = os.environ.get("NIM_MODEL", "nvidia/nemotron-3.5-super-vl-120b-a12b")
NIM = os.environ.get("NIM_BASE_URL", "https://integrate.api.nvidia.com/v1")
PORT = int(os.environ.get("PORT", "8862"))


class H(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript; charset=utf-8",
                      ".json": "application/json; charset=utf-8", ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_json(self, obj, code=200):
        data = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path.split("?")[0] == "/api/llm":
            return self.send_json({"model": MODEL})
        return super().do_GET()

    def do_POST(self):
        if self.path != "/api/llm":
            return self.send_json({"error": "Not found."}, 404)
        if not KEY:
            return self.send_json({"error": "NVIDIA_API_KEY is not set in .env."}, 500)
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        messages, tools = body.get("messages"), body.get("tools")
        if not isinstance(messages, list) or len(messages) > 400:
            return self.send_json({"error": "messages must be a list (at most 400)."}, 400)
        req = urllib.request.Request(
            f"{NIM}/chat/completions",
            data=json.dumps({"model": MODEL, "messages": messages, "tools": tools, "tool_choice": "auto",
                             "temperature": 0.3, "max_tokens": 1500}).encode(),
            headers={"Authorization": f"Bearer {KEY}", "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return self.send_json({"message": json.load(r)["choices"][0]["message"], "model": MODEL})
        except urllib.error.HTTPError as e:
            return self.send_json({"error": f"Model error {e.code}: {e.read()[:300].decode(errors='replace')}"}, 502)
        except Exception as e:  # noqa: BLE001
            return self.send_json({"error": f"Model call failed: {e}"}, 502)


if __name__ == "__main__":
    print(f"A2UI chat prototype on http://localhost:{PORT}")
    ThreadingHTTPServer(("127.0.0.1", PORT), partial(H, directory=str(ROOT / "site"))).serve_forever()
