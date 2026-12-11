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
  const has = (n) => typeof n === "number" && Number.isFinite(n);
  const pctOrDash = (n, d = 1) => has(n) ? pct(n, d) : "—";
  const cls = (n) => (has(n) && n < 0 ? "down" : "up");
  const arrow = (n) => (n >= 0 ? "▲" : "▼");

  function rotationScore(s, all) {
    const norm = (v, arr) => {
      const min = Math.min(...arr), max = Math.max(...arr);
      return max === min ? 50 : ((v - min) / (max - min)) * 100;
    };
    // Only score components the data actually has (snapshot mode has no
    // 7d/volume-change/share-change); weights renormalize over what's present.
    const momentum = (x) => has(x.change7d) ? x.change7d : x.change24h;
    const parts = [[0.45, momentum(s), all.map(momentum)]];
    if (has(s.volumeChange7d)) parts.push([0.35, s.volumeChange7d, all.filter((x) => has(x.volumeChange7d)).map((x) => x.volumeChange7d)]);
    if (has(s.shareChange7d)) parts.push([0.20, s.shareChange7d, all.filter((x) => has(x.shareChange7d)).map((x) => x.shareChange7d)]);
    const wsum = parts.reduce((a, [w]) => a + w, 0);
    return Math.round(parts.reduce((a, [w, v, arr]) => a + (w / wsum) * norm(v, arr), 0));
  }

  function render(data, mode) {
    // Snapshot JSON may carry numeric fields as strings; coerce once here.
    const num = (v) => (v === null || v === undefined || v === "" ? null : Number(v));
    (data.sectors || []).forEach((s) => ["marketCap","change24h","change7d","change30d","volume24h","volumeChange7d","shareChange7d"].forEach((k) => { s[k] = num(s[k]); }));
    (data.pools || []).forEach((x) => ["change24h","volume24h","liquidity","buys","sells"].forEach((k) => { x[k] = num(x[k]) ?? 0; }));
    (data.movers || []).forEach((m) => { m.change7d = num(m.change7d); m.volume24h = num(m.volume24h) ?? 0; });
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
      ["Rotation leader", leader.name, "score " + leader.score + " · " + (has(leader.change7d) ? "7d " + pct(leader.change7d) : "24h " + pct(leader.change24h))],
      ["Losing the narrative", laggard.name, "score " + laggard.score + " · " + (has(laggard.change7d) ? "7d " + pct(laggard.change7d) : "24h " + pct(laggard.change24h))],
      ["Sector volume 24h", fmtUsd(totalVol), "across tracked sectors"]
    ].map(([k, v, d]) => `<div class="card"><div class="k">${k}</div><div class="v">${v}</div><div class="d">${d}</div></div>`).join("");

    initChart(sectors);
    const maxShare = Math.max(...sectors.map((s) => s.share));
    $("shareChart").innerHTML = sectors.map((s) => `
      <div class="bar-row"><span>${s.name}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${(s.share / maxShare) * 100}%"></div></div>
        <span class="bar-val">${s.share.toFixed(1)}%${has(s.shareChange7d) ? ` <span class="${cls(s.shareChange7d)}">${arrow(s.shareChange7d)} ${Math.abs(s.shareChange7d).toFixed(1)}pp</span>` : ""}</span>
      </div>`).join("");

    $("scoreChart").innerHTML = byScore.map((s) => `
      <div class="bar-row"><span>${s.name}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${s.score}%;background:linear-gradient(90deg,#14f195,#7dd3fc)"></div></div>
        <span class="bar-val">${s.score}/100</span>
      </div>`).join("");

    $("movers").innerHTML = (data.movers || []).length ? data.movers.slice().sort((a, b) => b.change7d - a.change7d).map((m) => `
      <div class="mover"><span><strong>${m.symbol}</strong><small>${m.name} · ${m.sector}</small></span>
      <span class="${cls(m.change7d)}">${pct(m.change7d)}<small style="text-align:right">vol ${fmtUsd(m.volume24h)}</small></span></div>`).join("")
      : `<p class="sub">Per-coin 7d movers were unavailable in this capture; sector + onchain pool data below is captured from the API.</p>`;

    $("sectorTable").querySelector("tbody").innerHTML = sectors.map((s) => `<tr>
      <td><strong>${s.name}</strong></td><td>${fmtUsd(s.marketCap)}</td><td>${s.share.toFixed(1)}%</td>
      <td class="${cls(s.change24h)}">${pct(s.change24h)}</td><td class="${cls(s.change7d)}">${pctOrDash(s.change7d)}</td>
      <td class="${cls(s.change30d)}">${pctOrDash(s.change30d)}</td><td>${fmtUsd(s.volume24h)}</td>
      <td class="${cls(s.volumeChange7d)}">${pctOrDash(s.volumeChange7d, 0)}</td><td><strong>${s.score}</strong></td></tr>`).join("");

    $("poolTable").querySelector("tbody").innerHTML = data.pools.map((p) => `<tr>
      <td><strong>${p.name}</strong></td><td>${p.dex}</td><td>$${p.price}</td>
      <td class="${cls(p.change24h)}">${pct(p.change24h)}</td><td>${fmtUsd(p.volume24h)}</td>
      <td>${fmtUsd(p.liquidity)}</td><td>${p.buys.toLocaleString()} / ${p.sells.toLocaleString()}</td></tr>`).join("");

    const top3 = byScore.slice(0, 3), bottom = byScore.slice(-2).reverse();
    const topMover = (data.movers || []).slice().sort((a, b) => b.change7d - a.change7d)[0];
    const win = has(leader.change7d) ? "7d" : "24h";
    const chg = (s) => has(s.change7d) ? pct(s.change7d) : pct(s.change24h);
    const leaderDetail = has(leader.change7d)
      ? `${pct(leader.change7d)} in 7 days${has(leader.volumeChange7d) ? `, volume ${pct(leader.volumeChange7d, 0)} vs last week` : ""}${has(leader.shareChange7d) ? `, and share ${leader.shareChange7d >= 0 ? "up" : "down"} ${Math.abs(leader.shareChange7d).toFixed(1)}pp` : ""} at ${leader.share.toFixed(1)}% of tracked sectors`
      : `${pct(leader.change24h)} in 24h at ${leader.share.toFixed(1)}% of tracked sectors (7d/30d unavailable in this capture)`;
    const note = [
      "Solana narrative rotation — weekly note 🧵",
      "",
      `Money is chasing ${leader.name} right now: rotation score ${leader.score}/100, ${leaderDetail}.`,
      "",
      "Leading sectors: " + top3.map((s) => `${s.name} (${s.score}, ${chg(s)} ${win})`).join(" · "),
      "Lagging: " + bottom.map((s) => `${s.name} (${s.score}, ${chg(s)} ${win})`).join(" · "),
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

  // ---- TradingView-style candlestick chart ----
  // Data: /api/chart proxy (CoinGecko OHLC, key server-side). Falls back to
  // the labelled snapshot chart in live-snapshot.json when the proxy is down.
  const chartState = { sector: null, coin: null, days: 7, candles: [], coinInfo: null, tokens: [], hover: -1, source: null, capturedAt: null, sectors: [] };
  const UP = "#26a69a", DOWN = "#ef5350";
  const fmtPrice = (p) => p >= 100 ? p.toLocaleString("en-US", { maximumFractionDigits: 2 })
    : p >= 1 ? p.toFixed(3) : p >= 0.01 ? p.toFixed(4) : p.toPrecision(3);

  function chip(label, active, onclick) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "chip" + (active ? " active" : ""); b.textContent = label;
    b.onclick = onclick;
    return b;
  }

  function initChart(sectors) {
    if (chartState.sector) return;
    chartState.sectors = sectors;
    chartState.sector = (sectors.find((s) => s.id === "solana-meme-coins") || sectors[0]).id;
    const daysBox = $("chartDays");
    [1, 7, 30].forEach((d) => daysBox.appendChild(chip(d + "D", d === chartState.days, () => {
      chartState.days = d;
      [...daysBox.children].forEach((c, i) => c.classList.toggle("active", [1, 7, 30][i] === d));
      loadChart();
    })));
    const secBox = $("chartSectors");
    sectors.forEach((s) => secBox.appendChild(chip(s.name, s.id === chartState.sector, () => {
      chartState.sector = s.id; chartState.coin = null;
      syncChartChips();
      loadChart();
    })));
    // Majors benchmark (BTC/SOL/XRP) for context; Solana sectors stay default.
    const majBox = $("chartMajors");
    [["bitcoin", "BTC"], ["solana", "SOL"], ["ripple", "XRP"]].forEach(([id, sym]) =>
      majBox.appendChild(chip(sym, false, () => {
        chartState.sector = "majors"; chartState.coin = id;
        syncChartChips();
        loadChart();
      })));
    const canvas = $("candleChart");
    const onMove = (ev) => {
      const rect = canvas.getBoundingClientRect();
      const x = (ev.touches ? ev.touches[0].clientX : ev.clientX) - rect.left;
      const plotW = rect.width - 72;
      const idx = Math.floor((x - 8) / (plotW / Math.max(chartState.candles.length, 1)));
      chartState.hover = idx >= 0 && idx < chartState.candles.length ? idx : -1;
      drawChart(ev);
    };
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerdown", onMove);
    canvas.addEventListener("pointerleave", () => { chartState.hover = -1; $("chartTip").hidden = true; drawChart(); });
    new ResizeObserver(() => drawChart()).observe($("chartWrap"));
    setInterval(pollPrice, 20000);
    loadChart();
  }

  function syncChartChips() {
    const secBox = $("chartSectors");
    [...secBox.children].forEach((c, i) => c.classList.toggle("active",
      chartState.sector !== "majors" && chartState.sectors[i] && chartState.sectors[i].id === chartState.sector));
    const majBox = $("chartMajors");
    [...majBox.children].forEach((c) => c.classList.toggle("active",
      chartState.sector === "majors" && c.textContent === ({ bitcoin: "BTC", solana: "SOL", ripple: "XRP" })[chartState.coin]));
  }

  function loadChart() {
    $("chartInfo").textContent = "Loading candles…";
    const q = "?sector=" + encodeURIComponent(chartState.sector) + "&days=" + chartState.days +
      (chartState.coin ? "&coin=" + encodeURIComponent(chartState.coin) : "");
    fetch("/api/chart" + q, { headers: { accept: "application/json" } })
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((d) => applyChart(d, "live"))
      .catch(() => fetch("live-snapshot.json", { headers: { accept: "application/json" } })
        .then((r) => r.json())
        .then((snap) => {
          if (snap.chart && snap.chart.candles && snap.chart.candles.length) applyChart(snap.chart, "snapshot");
          else throw new Error("no snapshot chart");
        })
        .catch(() => { $("chartInfo").textContent = "Chart unavailable — proxy offline and no snapshot candles captured."; }));
  }

  function applyChart(d, source) {
    chartState.candles = d.candles || [];
    chartState.coinInfo = d.coin;
    chartState.coin = d.coin ? d.coin.id : null;
    chartState.tokens = d.tokens || [];
    chartState.source = source;
    chartState.capturedAt = d.generatedAt || null;
    chartState.hover = -1;
    const tokBox = $("chartTokens");
    tokBox.innerHTML = "";
    chartState.tokens.forEach((t) => tokBox.appendChild(chip(t.symbol, t.id === chartState.coin, () => {
      chartState.coin = t.id; loadChart();
    })));
    const c = chartState.candles;
    const sectorName = chartState.sector === "majors" ? "Majors benchmark"
      : (chartState.sectors.find((s) => s.id === chartState.sector) || {}).name || "";
    syncChartChips();
    $("chartTitle").textContent = (d.coin ? d.coin.symbol + "/USD" : "Sector chart") + " · " + sectorName;
    if (c.length) {
      const first = c[0][1], last = c[c.length - 1][4];
      const chg = ((last - first) / first) * 100;
      $("chartInfo").innerHTML = (d.coin ? d.coin.name + (chartState.sector === "majors" ? " — majors benchmark · " : " — top token in " + sectorName + " · ") : "") +
        chartState.days + "D · last <strong id=\"chartLast\">$" + fmtPrice(last) + "</strong> <span id=\"chartChg\" class=\"" + cls(chg) + "\">" + pct(chg) + "</span> · " +
        (source === "live" ? "LIVE · CoinGecko OHLC · updates every 20s" : "SNAPSHOT · captured " + String(chartState.capturedAt || "").slice(0, 16).replace("T", " ") + " UTC");
      $("liveDot").hidden = source !== "live";
    }
    drawChart();
  }

  // Live feel: poll last price every 20s (never faster), move the last
  // candle + last-price line. Proxy caches 20s, so quota stays tiny.
  function pollPrice() {
    if (chartState.source !== "live" || !chartState.coin || document.hidden) return;
    const coinAtPoll = chartState.coin;
    fetch("/api/price?coin=" + encodeURIComponent(coinAtPoll), { headers: { accept: "application/json" } })
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((d) => {
        if (chartState.coin !== coinAtPoll || typeof d.price !== "number") return;
        const c = chartState.candles;
        if (!c.length) return;
        const interval = c.length > 1 ? c[c.length - 1][0] - c[c.length - 2][0] : 4 * 3600e3;
        const now = Date.now();
        let last = c[c.length - 1];
        if (interval > 0 && now >= last[0] + interval) {
          last = [last[0] + interval, d.price, d.price, d.price, d.price];
          c.push(last);
          if (c.length > 240) c.shift();
        } else {
          last[4] = d.price;
          last[2] = Math.max(last[2], d.price);
          last[3] = Math.min(last[3], d.price);
        }
        const first = c[0][1];
        const chg = ((d.price - first) / first) * 100;
        const lastEl = $("chartLast"), chgEl = $("chartChg");
        if (lastEl) lastEl.textContent = "$" + fmtPrice(d.price);
        if (chgEl) { chgEl.textContent = pct(chg); chgEl.className = cls(chg); }
        drawChart();
      })
      .catch(() => { /* keep last candles; next poll retries in 20s */ });
  }

  function drawChart(ev) {
    const canvas = $("candleChart"), wrap = $("chartWrap"), tip = $("chartTip");
    const candles = chartState.candles;
    if (!canvas || !candles.length) return;
    const W = wrap.clientWidth, H = canvas.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== W * dpr) { canvas.width = W * dpr; canvas.height = H * dpr; }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const padL = 8, padR = 64, padT = 12, padB = 24;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    let hi = -Infinity, lo = Infinity;
    candles.forEach((c) => { hi = Math.max(hi, c[2]); lo = Math.min(lo, c[3]); });
    const pad = (hi - lo) * 0.08 || hi * 0.01 || 1;
    hi += pad; lo -= pad;
    const y = (p) => padT + ((hi - p) / (hi - lo)) * plotH;
    const slot = plotW / candles.length;
    const x = (i) => padL + slot * (i + 0.5);
    ctx.font = "11px Inter, system-ui, sans-serif";
    // grid + price axis (right, TradingView style)
    ctx.strokeStyle = "rgba(154,163,199,.14)"; ctx.fillStyle = "#9aa3c7"; ctx.lineWidth = 1;
    for (let g = 0; g <= 5; g++) {
      const p = lo + ((hi - lo) * g) / 5, yy = y(p);
      ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(padL + plotW, yy); ctx.stroke();
      ctx.fillText(fmtPrice(p), padL + plotW + 6, yy + 4);
    }
    // time axis
    ctx.textAlign = "center";
    const step = Math.max(1, Math.floor(candles.length / 6));
    for (let i = 0; i < candles.length; i += step) {
      const d = new Date(candles[i][0]);
      const label = chartState.days === 1
        ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
        : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
      ctx.fillText(label, x(i), H - 8);
      ctx.beginPath(); ctx.moveTo(x(i), padT); ctx.lineTo(x(i), padT + plotH); ctx.stroke();
    }
    ctx.textAlign = "left";
    // candles
    const bodyW = Math.max(1, Math.min(14, slot * 0.65));
    candles.forEach((c, i) => {
      const up = c[4] >= c[1], col = up ? UP : DOWN;
      ctx.strokeStyle = col; ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(x(i), y(c[2])); ctx.lineTo(x(i), y(c[3])); ctx.stroke();
      const top = y(Math.max(c[1], c[4])), hgt = Math.max(1, Math.abs(y(c[1]) - y(c[4])));
      ctx.fillRect(x(i) - bodyW / 2, top, bodyW, hgt);
    });
    // last price line + label
    const last = candles[candles.length - 1];
    const lastCol = last[4] >= last[1] ? UP : DOWN;
    ctx.strokeStyle = lastCol; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(padL, y(last[4])); ctx.lineTo(padL + plotW, y(last[4])); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = lastCol;
    ctx.fillRect(padL + plotW + 2, y(last[4]) - 9, padR - 4, 18);
    ctx.fillStyle = "#fff";
    ctx.fillText(fmtPrice(last[4]), padL + plotW + 6, y(last[4]) + 4);
    // crosshair + tooltip
    const i = chartState.hover;
    if (i >= 0 && candles[i]) {
      const c = candles[i];
      ctx.strokeStyle = "rgba(238,240,255,.45)"; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(x(i), padT); ctx.lineTo(x(i), padT + plotH); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(padL, y(c[4])); ctx.lineTo(padL + plotW, y(c[4])); ctx.stroke();
      ctx.setLineDash([]);
      const chg = ((c[4] - c[1]) / c[1]) * 100;
      const d = new Date(c[0]);
      tip.innerHTML = "<strong>" + d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) + "</strong><br>" +
        "O $" + fmtPrice(c[1]) + " · H $" + fmtPrice(c[2]) + "<br>" +
        "L $" + fmtPrice(c[3]) + " · C $" + fmtPrice(c[4]) + "<br>" +
        "<span class=\"" + cls(chg) + "\">" + pct(chg, 2) + "</span>";
      tip.hidden = false;
      const tw = tip.offsetWidth;
      tip.style.left = Math.min(Math.max(4, x(i) + 14), W - tw - 4) + "px";
      tip.style.top = "10px";
    } else {
      tip.hidden = true;
    }
  }

  fetch("/api/rotation", { headers: { accept: "application/json" } })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((data) => render(data, "live"))
    .catch(() => fetch("live-snapshot.json", { headers: { accept: "application/json" } })
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((data) => render(data, "snapshot"))
      .catch(() => render(window.SAMPLE_DATA, "sample")));
})();
