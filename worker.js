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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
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
