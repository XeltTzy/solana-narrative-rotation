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
import urllib.parse
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

SECTORS = [
    ("solana-meme-coins", "Memecoins"),
    ("decentralized-finance-defi", "DeFi"),
    ("artificial-intelligence", "AI"),
    ("depin", "DePIN"),
    ("real-world-assets-rwa", "RWA"),
    ("gaming", "Gaming"),
    ("payment-solutions", "Payments"),
    ("liquid-staking-tokens", "Liquid Staking"),
]
CG = "https://pro-api.coingecko.com/api/v3"
KEY = os.environ.get("COINGECKO_API_KEY", "")


def cg(path):
    req = urllib.request.Request(CG + path, headers={"x-cg-pro-api-key": KEY, "accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def weighted(coins, field):
    num = den = 0.0
    for c in coins:
        v, w = c.get(field), c.get("market_cap")
        if isinstance(v, (int, float)) and isinstance(w, (int, float)) and w > 0:
            num += v * w; den += w
    return num / den if den > 0 else None


def rotation():
    cats = {c["id"]: c for c in cg("/coins/categories")}
    sectors, movers = [], []
    for cid, name in SECTORS:
        c = cats.get(cid)
        if not c:
            continue
        change7d = change30d = None
        try:
            coins = cg("/coins/markets?vs_currency=usd&category=" + urllib.parse.quote(cid) +
                       "&price_change_percentage=7d,30d&per_page=100&page=1&sparkline=false")
            change7d = weighted(coins, "price_change_percentage_7d_in_currency")
            change30d = weighted(coins, "price_change_percentage_30d_in_currency")
            cands = [x for x in coins
                     if isinstance(x.get("price_change_percentage_7d_in_currency"), (int, float))
                     and (x.get("market_cap") or 0) >= 1e7]
            if cands:
                top = max(cands, key=lambda x: x["price_change_percentage_7d_in_currency"])
                movers.append({"symbol": (top.get("symbol") or "").upper(), "name": top.get("name"),
                               "sector": name, "change7d": top["price_change_percentage_7d_in_currency"],
                               "volume24h": top.get("total_volume") or 0})
        except Exception:
            pass  # keep null 7d/30d rather than faking 24h values
        sectors.append({
            "id": cid, "name": name, "marketCap": c["market_cap"],
            "change24h": c.get("market_cap_change_24h") or 0,
            "change7d": change7d, "change30d": change30d,
            "volume24h": c["volume_24h"], "volumeChange7d": None, "shareChange7d": None,
        })
    total = sum(x["marketCap"] for x in sectors)
    prev = [(x["marketCap"] / (1 + x["change7d"] / 100)
             if x["change7d"] is not None and x["change7d"] > -100 else None) for x in sectors]
    prev_total = sum(v for v in prev if v)
    if total > 0 and prev_total > 0:
        for x, p in zip(sectors, prev):
            if p:
                x["shareChange7d"] = (x["marketCap"] / total - p / prev_total) * 100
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
    import datetime
    return {"generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "sectors": sectors, "movers": movers, "pools": pools}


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
