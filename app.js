// Solana Narrative Rotation
// Data flow: try the same-origin proxy (/api/rotation, see worker.js / server.py).
// The proxy holds the CoinGecko Analyst key server-side. Without a proxy/key,
// fall back to clearly-labelled sample data so judges can run the UI offline.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const fmtUsd = (n) =>
    n >= 1e9 ? "$" + (n / 1e9).toFixed(2) + "B" :
    n >= 1e6 ? "$" + (n / 1e6).toFixed(1) + "M" :
    n >= 1e3 ? "$" + (n / 1e3).toFixed(1) + "K" : "$" + n.toFixed(2);
  const pct = (n, d = 1) => (n > 0 ? "+" : "") + n.toFixed(d) + "%";
  const cls = (n) => (n >= 0 ? "up" : "down");
  const arrow = (n) => (n >= 0 ? "▲" : "▼");

  function rotationScore(s, all) {
    const norm = (v, arr) => {
      const min = Math.min(...arr), max = Math.max(...arr);
      return max === min ? 50 : ((v - min) / (max - min)) * 100;
    };
    return Math.round(
      0.45 * norm(s.change7d, all.map((x) => x.change7d)) +
      0.35 * norm(s.volumeChange7d, all.map((x) => x.volumeChange7d)) +
      0.20 * norm(s.shareChange7d, all.map((x) => x.shareChange7d))
    );
  }

  function render(data, mode) {
    const sectors = data.sectors.slice().sort((a, b) => b.marketCap - a.marketCap);
    const total = sectors.reduce((a, s) => a + s.marketCap, 0);
    sectors.forEach((s) => { s.share = (s.marketCap / total) * 100; s.score = rotationScore(s, sectors); });
    const byScore = sectors.slice().sort((a, b) => b.score - a.score);
    const leader = byScore[0], laggard = byScore[byScore.length - 1];
    const totalVol = sectors.reduce((a, s) => a + s.volume24h, 0);

    const badge = $("dataBadge");
    badge.textContent = mode === "live" ? "LIVE · COINGECKO API" : mode === "snapshot" ? "LIVE SNAPSHOT · " + (data.generatedAt || "").slice(0, 16).replace("T", " ") + " UTC" : "SAMPLE DATA";
    badge.className = "badge " + (mode === "sample" ? "sample" : "live");
    if (mode === "live") $("modeNote").textContent = "Live data via the server-side CoinGecko proxy. Updated " + (data.generatedAt || "just now") + ".";
    if (mode === "snapshot") $("modeNote").textContent = "Real CoinGecko API data captured " + (data.generatedAt || "") + " (live snapshot). Deploy the proxy with your Analyst key for continuously live data — the key stays server-side, never in the browser.";

    $("kpis").innerHTML = [
      ["Tracked sector market cap", fmtUsd(total), sectors.length + " Solana-ecosystem sectors"],
      ["Rotation leader", leader.name, "score " + leader.score + " · 7d " + pct(leader.change7d)],
      ["Losing the narrative", laggard.name, "score " + laggard.score + " · 7d " + pct(laggard.change7d)],
      ["Sector volume 24h", fmtUsd(totalVol), "across tracked sectors"]
    ].map(([k, v, d]) => `<div class="card"><div class="k">${k}</div><div class="v">${v}</div><div class="d">${d}</div></div>`).join("");

    const maxShare = Math.max(...sectors.map((s) => s.share));
    $("shareChart").innerHTML = sectors.map((s) => `
      <div class="bar-row"><span>${s.name}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${(s.share / maxShare) * 100}%"></div></div>
        <span class="bar-val">${s.share.toFixed(1)}% <span class="${cls(s.shareChange7d)}">${arrow(s.shareChange7d)} ${Math.abs(s.shareChange7d).toFixed(1)}pp</span></span>
      </div>`).join("");

    $("scoreChart").innerHTML = byScore.map((s) => `
      <div class="bar-row"><span>${s.name}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${s.score}%;background:linear-gradient(90deg,#14f195,#7dd3fc)"></div></div>
        <span class="bar-val">${s.score}/100</span>
      </div>`).join("");

    $("movers").innerHTML = data.movers.slice().sort((a, b) => b.change7d - a.change7d).map((m) => `
      <div class="mover"><span><strong>${m.symbol}</strong><small>${m.name} · ${m.sector}</small></span>
      <span class="${cls(m.change7d)}">${pct(m.change7d)}<small style="text-align:right">vol ${fmtUsd(m.volume24h)}</small></span></div>`).join("");

    $("sectorTable").querySelector("tbody").innerHTML = sectors.map((s) => `<tr>
      <td><strong>${s.name}</strong></td><td>${fmtUsd(s.marketCap)}</td><td>${s.share.toFixed(1)}%</td>
      <td class="${cls(s.change24h)}">${pct(s.change24h)}</td><td class="${cls(s.change7d)}">${pct(s.change7d)}</td>
      <td class="${cls(s.change30d)}">${pct(s.change30d)}</td><td>${fmtUsd(s.volume24h)}</td>
      <td class="${cls(s.volumeChange7d)}">${pct(s.volumeChange7d, 0)}</td><td><strong>${s.score}</strong></td></tr>`).join("");

    $("poolTable").querySelector("tbody").innerHTML = data.pools.map((p) => `<tr>
      <td><strong>${p.name}</strong></td><td>${p.dex}</td><td>$${p.price}</td>
      <td class="${cls(p.change24h)}">${pct(p.change24h)}</td><td>${fmtUsd(p.volume24h)}</td>
      <td>${fmtUsd(p.liquidity)}</td><td>${p.buys.toLocaleString()} / ${p.sells.toLocaleString()}</td></tr>`).join("");

    const top3 = byScore.slice(0, 3), bottom = byScore.slice(-2).reverse();
    const topMover = (data.movers || []).slice().sort((a, b) => b.change7d - a.change7d)[0];
    const note = [
      "Solana narrative rotation — weekly note 🧵",
      "",
      `Money is chasing ${leader.name} right now: rotation score ${leader.score}/100, ${pct(leader.change7d)} in 7 days, volume ${pct(leader.volumeChange7d, 0)} vs last week, and share ${leader.shareChange7d >= 0 ? "up" : "down"} ${Math.abs(leader.shareChange7d).toFixed(1)}pp to ${leader.share.toFixed(1)}% of tracked sectors.`,
      "",
      "Leading sectors: " + top3.map((s) => `${s.name} (${s.score}, ${pct(s.change7d)} 7d)`).join(" · "),
      "Lagging: " + bottom.map((s) => `${s.name} (${s.score}, ${pct(s.change7d)} 7d)`).join(" · "),
      "",
      topMover ? `Standout mover: $${topMover.symbol} ${pct(topMover.change7d)} in 7 days on ${fmtUsd(topMover.volume24h)} daily volume (${topMover.sector}).` : "Onchain: see the trending Solana DEX pools table above for where liquidity is moving right now.",
      "",
      `Tracked sector market cap sits at ${fmtUsd(total)} with ${fmtUsd(totalVol)} traded in 24h. Rotation, not just direction, is the story: share is moving toward ${leader.name} and away from ${laggard.name}.`,
      "",
      "Data by CoinGecko API (categories + Solana onchain pools). Not financial advice."
    ].join("\n");
    $("weeklyNote").textContent = note;

    $("copyBtn").onclick = async () => {
      try { await navigator.clipboard.writeText(note); $("copyMsg").textContent = "Copied ✓"; }
      catch (e) { $("copyMsg").textContent = "Select the text and copy manually."; }
    };
  }

  fetch("/api/rotation", { headers: { accept: "application/json" } })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((data) => render(data, "live"))
    .catch(() => fetch("live-snapshot.json", { headers: { accept: "application/json" } })
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((data) => render(data, "snapshot"))
      .catch(() => render(window.SAMPLE_DATA, "sample")));
})();
