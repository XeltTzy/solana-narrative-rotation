// Clearly-labelled SAMPLE data (realistic magnitudes, invented values).
// The live proxy (worker.js / server.py) replaces this with CoinGecko API data:
//   sectors  <- GET /coins/categories + /coins/markets?category=<id>
//   pools    <- GET /onchain/networks/solana/trending_pools
window.SAMPLE_DATA = {
  generatedAt: "sample",
  sectors: [
    { id: "solana-meme-coins", name: "Memecoins", marketCap: 8.4e9, change24h: 3.1, change7d: 12.4, change30d: -8.2, volume24h: 1.9e9, volumeChange7d: 38, shareChange7d: 1.6 },
    { id: "decentralized-finance-defi", name: "DeFi", marketCap: 6.1e9, change24h: 1.2, change7d: 4.8, change30d: 9.5, volume24h: 640e6, volumeChange7d: 9, shareChange7d: -0.4 },
    { id: "artificial-intelligence", name: "AI", marketCap: 3.2e9, change24h: 5.6, change7d: 18.9, change30d: 24.1, volume24h: 520e6, volumeChange7d: 64, shareChange7d: 1.1 },
    { id: "depin", name: "DePIN", marketCap: 2.5e9, change24h: -0.8, change7d: 2.3, change30d: 5.4, volume24h: 210e6, volumeChange7d: -6, shareChange7d: -0.5 },
    { id: "real-world-assets-rwa", name: "RWA", marketCap: 1.8e9, change24h: 0.9, change7d: 6.7, change30d: 15.8, volume24h: 150e6, volumeChange7d: 21, shareChange7d: 0.2 },
    { id: "gaming", name: "Gaming", marketCap: 1.4e9, change24h: -1.9, change7d: -4.6, change30d: -12.3, volume24h: 120e6, volumeChange7d: -18, shareChange7d: -0.6 },
    { id: "payments", name: "Payments", marketCap: 2.9e9, change24h: 0.4, change7d: 1.8, change30d: 3.2, volume24h: 380e6, volumeChange7d: 4, shareChange7d: -0.7 },
    { id: "liquid-staking-tokens", name: "Liquid Staking", marketCap: 2.2e9, change24h: 1.5, change7d: 5.9, change30d: 7.7, volume24h: 190e6, volumeChange7d: 12, shareChange7d: -0.1 }
  ],
  movers: [
    { symbol: "AI16Z", name: "ai16z (ElizaOS)", sector: "AI", change7d: 42.1, volume24h: 96e6 },
    { symbol: "FARTCOIN", name: "Fartcoin", sector: "Memecoins", change7d: 31.5, volume24h: 210e6 },
    { symbol: "RENDER", name: "Render", sector: "AI / DePIN", change7d: 19.8, volume24h: 88e6 },
    { symbol: "ONDO", name: "Ondo", sector: "RWA", change7d: 14.2, volume24h: 61e6 },
    { symbol: "JTO", name: "Jito", sector: "Liquid Staking", change7d: 11.6, volume24h: 74e6 },
    { symbol: "HNT", name: "Helium", sector: "DePIN", change7d: -6.4, volume24h: 18e6 }
  ],
  pools: [
    { name: "SOL / USDC", dex: "Orca", price: 142.31, change24h: 2.4, volume24h: 84e6, liquidity: 96e6, buys: 18240, sells: 16980 },
    { name: "FARTCOIN / SOL", dex: "Raydium", price: 0.92, change24h: 9.8, volume24h: 41e6, liquidity: 28e6, buys: 12410, sells: 9870 },
    { name: "AI16Z / SOL", dex: "Raydium", price: 0.41, change24h: 14.6, volume24h: 33e6, liquidity: 19e6, buys: 8930, sells: 6120 },
    { name: "JUP / SOL", dex: "Meteora", price: 0.58, change24h: 1.1, volume24h: 22e6, liquidity: 31e6, buys: 5210, sells: 4980 },
    { name: "POPCAT / SOL", dex: "Orca", price: 0.37, change24h: -3.2, volume24h: 15e6, liquidity: 12e6, buys: 4310, sells: 5120 }
  ]
};
