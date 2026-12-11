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
  ["payments", "Payments"],
  ["liquid-staking-tokens", "Liquid Staking"]
];
const CG = "https://pro-api.coingecko.com/api/v3";

async function cg(env, path) {
  const r = await fetch(CG + path, { headers: { "x-cg-pro-api-key": env.COINGECKO_API_KEY, accept: "application/json" } });
  if (!r.ok) throw new Error("CoinGecko " + r.status + " " + path);
  return r.json();
}

async function rotation(env) {
  const cats = await cg(env, "/coins/categories");
  const byId = Object.fromEntries(cats.map((c) => [c.id, c]));
  const sectors = [];
  for (const [id, name] of SECTORS) {
    const c = byId[id];
    if (!c) continue;
    sectors.push({
      id, name,
      marketCap: c.market_cap,
      change24h: c.market_cap_change_24h ?? 0,
      // Category endpoint exposes 24h change; 7d/30d are derived in the full
      // build from /coins/markets?category=<id>&price_change_percentage=7d,30d
      // (market-cap-weighted). Placeholders keep the shape stable for the UI.
      change7d: c.market_cap_change_24h ?? 0,
      change30d: c.market_cap_change_24h ?? 0,
      volume24h: c.volume_24h,
      volumeChange7d: 0,
      shareChange7d: 0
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
  return { generatedAt: new Date().toISOString(), sectors, movers: [], pools };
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
