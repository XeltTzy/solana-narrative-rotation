// Cloudflare Worker: static dashboard + /api/rotation proxy.
// The CoinGecko Analyst key lives ONLY as a Worker secret (COINGECKO_API_KEY),
// never in the browser bundle. Deploy: `wrangler deploy`, then
// `wrangler secret put COINGECKO_API_KEY`.
const SECTORS = [
  ["solana-meme-coins", "Memecoins"],
  ["decentralized-finance-defi", "DeFi"],
  ["artificial-intelligence", "AI"],
  ["depin", "DePIN"],
  ["real-world-assets-rwa", "RWA"],
  ["gaming", "Gaming"],
  ["payment-solutions", "Payments"],
  ["liquid-staking-tokens", "Liquid Staking"]
];
// Benchmark majors shown next to the Solana sectors for context only —
// the dashboard's focus (and default chart) stays Solana sector rotation.
const MAJORS = [
  ["bitcoin", "BTC", "Bitcoin"],
  ["solana", "SOL", "Solana"],
  ["ripple", "XRP", "XRP"]
];
const CG = "https://pro-api.coingecko.com/api/v3";

async function cg(env, path) {
  const r = await fetch(CG + path, { headers: { "x-cg-pro-api-key": env.COINGECKO_API_KEY, accept: "application/json" } });
  if (!r.ok) throw new Error("CoinGecko " + r.status + " " + path);
  return r.json();
}

async function sectorMomentum(env, id) {
  // Real 7d/30d: market-cap-weighted per-coin price change inside the
  // category (the categories endpoint itself only exposes 24h change).
  const coins = await cg(env, "/coins/markets?vs_currency=usd&category=" + encodeURIComponent(id) +
    "&price_change_percentage=7d,30d&per_page=100&page=1&sparkline=false");
  const weighted = (field) => {
    let num = 0, den = 0;
    for (const c of coins) {
      const v = c[field], w = c.market_cap;
      if (typeof v === "number" && typeof w === "number" && w > 0) { num += v * w; den += w; }
    }
    return den > 0 ? num / den : null;
  };
  return {
    change7d: weighted("price_change_percentage_7d_in_currency"),
    change30d: weighted("price_change_percentage_30d_in_currency"),
    coins
  };
}

async function rotation(env) {
  const cats = await cg(env, "/coins/categories");
  const byId = Object.fromEntries(cats.map((c) => [c.id, c]));
  const sectors = [];
  const movers = [];
  for (const [id, name] of SECTORS) {
    const c = byId[id];
    if (!c) continue;
    let change7d = null, change30d = null;
    try {
      const m = await sectorMomentum(env, id);
      change7d = m.change7d;
      change30d = m.change30d;
      const top = m.coins
        .filter((x) => typeof x.price_change_percentage_7d_in_currency === "number" && (x.market_cap || 0) >= 1e7)
        .sort((a, b) => b.price_change_percentage_7d_in_currency - a.price_change_percentage_7d_in_currency)[0];
      if (top) movers.push({
        symbol: (top.symbol || "").toUpperCase(), name: top.name, sector: name,
        change7d: top.price_change_percentage_7d_in_currency, volume24h: top.total_volume || 0
      });
    } catch (e) { /* keep sector with null 7d/30d rather than faking 24h values */ }
    sectors.push({
      id, name,
      marketCap: c.market_cap,
      change24h: c.market_cap_change_24h ?? 0,
      change7d,
      change30d,
      volume24h: c.volume_24h,
      // Volume change needs history; UI treats null as unavailable.
      volumeChange7d: null,
      shareChange7d: null
    });
  }
  // Derived 7d share change (pp): current share minus share implied by
  // unwinding each sector's 7d change.
  const total = sectors.reduce((a, s) => a + s.marketCap, 0);
  const prev = sectors.map((s) => (s.change7d !== null && s.change7d > -100)
    ? s.marketCap / (1 + s.change7d / 100) : null);
  const prevTotal = prev.reduce((a, v) => a + (v || 0), 0);
  if (total > 0 && prevTotal > 0) {
    sectors.forEach((s, i) => {
      if (prev[i]) s.shareChange7d = (s.marketCap / total - prev[i] / prevTotal) * 100;
    });
  }
  const poolsRaw = await cg(env, "/onchain/networks/solana/trending_pools?include=base_token,dex");
  const pools = (poolsRaw.data || []).slice(0, 8).map((p) => {
    const a = p.attributes || {};
    return {
      name: a.name || "—",
      dex: (p.relationships?.dex?.data?.id || "").replace(/^solana_/, "") || "—",
      price: Number(a.base_token_price_usd || 0).toPrecision(4),
      change24h: a.price_change_percentage?.h24 ?? 0,
      volume24h: a.volume_usd?.h24 ?? 0,
      liquidity: a.reserve_in_usd ?? 0,
      buys: a.transactions?.h24?.buys ?? 0,
      sells: a.transactions?.h24?.sells ?? 0
    };
  });
  return { generatedAt: new Date().toISOString(), sectors, movers, pools };
}

async function chart(env, sectorId, coinId, days) {
  const isMajors = sectorId === "majors";
  const sector = isMajors ? ["majors", "Majors benchmark"] : SECTORS.find(([id]) => id === sectorId);
  if (!sector) { const e = new Error("unknown sector"); e.status = 400; throw e; }
  // Majors benchmark: fixed allowlist BTC/SOL/XRP. Sectors: top-5 by mcap.
  const coins = isMajors
    ? await cg(env, "/coins/markets?vs_currency=usd&ids=" + MAJORS.map((m) => m[0]).join(",") + "&sparkline=false")
    : await cg(env, "/coins/markets?vs_currency=usd&category=" + encodeURIComponent(sectorId) +
        "&order=market_cap_desc&per_page=10&page=1&sparkline=false");
  const byId = Object.fromEntries(coins.map((c) => [c.id, c]));
  const tokens = (isMajors ? MAJORS.map(([id, sym, name]) => byId[id] || { id, symbol: sym, name }) : coins.slice(0, 5)).map((c) => ({
    id: c.id, symbol: (c.symbol || "").toUpperCase(), name: c.name,
    marketCap: c.market_cap ?? null, price: c.current_price ?? null
  }));
  if (!tokens.length) { const e = new Error("no tokens in sector"); e.status = 502; throw e; }
  // Only tokens from this sector's top list may be charted (no open proxy).
  const coin = tokens.find((t) => t.id === coinId) || tokens[0];
  const ohlc = await cg(env, "/coins/" + encodeURIComponent(coin.id) + "/ohlc?vs_currency=usd&days=" + days);
  const candles = (Array.isArray(ohlc) ? ohlc : [])
    .filter((c) => Array.isArray(c) && c.length >= 5)
    .map((c) => [Number(c[0]), Number(c[1]), Number(c[2]), Number(c[3]), Number(c[4])])
    .filter((c) => c.every(Number.isFinite));
  return {
    generatedAt: new Date().toISOString(),
    sector: { id: sector[0], name: sector[1] },
    coin, tokens, days, candles
  };
}

// Lightweight last-price for live polling. Cached 20s in-isolate so many
// viewers polling every 20s still cost ~3 CoinGecko calls/min per token
// (Analyst limit is 500/min).
const priceCache = new Map();
async function price(env, coinId) {
  if (!/^[a-z0-9][a-z0-9-]{0,60}$/.test(coinId)) { const e = new Error("bad coin id"); e.status = 400; throw e; }
  const hit = priceCache.get(coinId);
  if (hit && Date.now() - hit.at < 20000) return { ...hit.data, cached: true };
  const raw = await cg(env, "/simple/price?ids=" + encodeURIComponent(coinId) + "&vs_currencies=usd&include_24hr_change=true");
  const row = raw[coinId];
  if (!row || typeof row.usd !== "number") { const e = new Error("coin not found"); e.status = 404; throw e; }
  const data = { coin: coinId, price: row.usd, change24h: row.usd_24h_change ?? null, at: new Date().toISOString() };
  priceCache.set(coinId, { at: Date.now(), data });
  return data;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/price") {
      if (!env.COINGECKO_API_KEY) return Response.json({ error: "COINGECKO_API_KEY secret not set" }, { status: 503 });
      try {
        // Shared edge cache (20s) on top of the in-isolate cache: many
        // viewers polling still cost ~3 CoinGecko calls/min per token.
        const cacheKey = new Request(url.origin + "/api/price?coin=" + encodeURIComponent(url.searchParams.get("coin") || ""));
        const hit = await caches.default.match(cacheKey);
        if (hit) return hit;
        const data = await price(env, url.searchParams.get("coin") || "");
        const resp = Response.json(data, { headers: { "cache-control": "public, max-age=20" } });
        await caches.default.put(cacheKey, resp.clone());
        return resp;
      } catch (e) {
        return Response.json({ error: String(e.message || e) }, { status: e.status || 502 });
      }
    }
    if (url.pathname === "/api/chart") {
      if (!env.COINGECKO_API_KEY) return Response.json({ error: "COINGECKO_API_KEY secret not set" }, { status: 503 });
      const days = [1, 7, 14, 30].includes(Number(url.searchParams.get("days"))) ? Number(url.searchParams.get("days")) : 7;
      try {
        const data = await chart(env, url.searchParams.get("sector") || "solana-meme-coins", url.searchParams.get("coin") || "", days);
        return Response.json(data, { headers: { "cache-control": "public, max-age=300" } });
      } catch (e) {
        return Response.json({ error: String(e.message || e) }, { status: e.status || 502 });
      }
    }
    if (url.pathname === "/api/rotation") {
      if (!env.COINGECKO_API_KEY) return Response.json({ error: "COINGECKO_API_KEY secret not set" }, { status: 503 });
      try {
        const data = await rotation(env);
        return Response.json(data, { headers: { "cache-control": "public, max-age=300" } });
      } catch (e) {
        return Response.json({ error: String(e) }, { status: 502 });
      }
    }
    return env.ASSETS.fetch(request);
  }
};
