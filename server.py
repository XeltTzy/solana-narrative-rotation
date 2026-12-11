#!/usr/bin/env python3
"""Local dev server: serves the dashboard and proxies /api/rotation.

Reads COINGECKO_API_KEY from the environment (never commit a real key).
Without a key, /api/rotation returns 503 and the UI shows labelled sample data.

Usage:
  COINGECKO_API_KEY=CG-... python3 server.py   # live data
  python3 server.py                            # sample-data mode
Then open http://localhost:8787
"""
import json
import os
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

SECTORS = [
    ("solana-meme-coins", "Memecoins"),
    ("decentralized-finance-defi", "DeFi"),
    ("artificial-intelligence", "AI"),
    ("depin", "DePIN"),
    ("real-world-assets-rwa", "RWA"),
    ("gaming", "Gaming"),
    ("payments", "Payments"),
    ("liquid-staking-tokens", "Liquid Staking"),
]
CG = "https://pro-api.coingecko.com/api/v3"
KEY = os.environ.get("COINGECKO_API_KEY", "")


def cg(path):
    req = urllib.request.Request(CG + path, headers={"x-cg-pro-api-key": KEY, "accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def rotation():
    cats = {c["id"]: c for c in cg("/coins/categories")}
    sectors = []
    for cid, name in SECTORS:
        c = cats.get(cid)
        if not c:
            continue
        ch = c.get("market_cap_change_24h") or 0
        sectors.append({
            "id": cid, "name": name, "marketCap": c["market_cap"],
            "change24h": ch, "change7d": ch, "change30d": ch,
            "volume24h": c["volume_24h"], "volumeChange7d": 0, "shareChange7d": 0,
        })
    pools_raw = cg("/onchain/networks/solana/trending_pools?include=base_token,dex")
    pools = []
    for p in (pools_raw.get("data") or [])[:8]:
        a = p.get("attributes") or {}
        pools.append({
            "name": a.get("name", "—"),
            "dex": ((p.get("relationships") or {}).get("dex", {}).get("data", {}).get("id", "")).replace("solana_", "") or "—",
            "price": a.get("base_token_price_usd", 0),
            "change24h": (a.get("price_change_percentage") or {}).get("h24", 0),
            "volume24h": (a.get("volume_usd") or {}).get("h24", 0),
            "liquidity": a.get("reserve_in_usd", 0),
            "buys": ((a.get("transactions") or {}).get("h24") or {}).get("buys", 0),
            "sells": ((a.get("transactions") or {}).get("h24") or {}).get("sells", 0),
        })
    return {"sectors": sectors, "movers": [], "pools": pools}


class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/api/rotation":
            if not KEY:
                return self._json(503, {"error": "COINGECKO_API_KEY not set"})
            try:
                return self._json(200, rotation())
            except Exception as e:  # noqa: BLE001 - surface upstream error to the UI
                return self._json(502, {"error": str(e)})
        return super().do_GET()

    def _json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    print("Solana Narrative Rotation → http://localhost:8787", "(live)" if KEY else "(sample-data mode)")
    ThreadingHTTPServer(("127.0.0.1", 8787), Handler).serve_forever()
