// Small dependency-free SVG charts for the Soundbox sales ledger.
window.RakshaCharts = (() => {
  const { esc, inr } = window.RakshaApi;

  // 90 daily bars, the last 30 days highlighted, with a 7-day moving average line.
  function salesChart(sales, { height = 150 } = {}) {
    if (!sales || !Array.isArray(sales.series) || !sales.series.length) return '<div class="mute">No sales history yet.</div>';
    const pts = sales.series;
    const w = 720;
    const h = height;
    const pad = { l: 8, r: 8, t: 10, b: 20 };
    const max = Math.max(...pts.map((p) => p.amountInr)) || 1;
    const bw = (w - pad.l - pad.r) / pts.length;
    const y = (v) => pad.t + (h - pad.t - pad.b) * (1 - v / max);
    const bars = pts.map((p, i) => {
      const recent = i >= pts.length - 30;
      const x = pad.l + i * bw;
      return `<rect x="${x.toFixed(1)}" y="${y(p.amountInr).toFixed(1)}" width="${Math.max(1, bw - 1).toFixed(1)}" height="${(h - pad.b - y(p.amountInr)).toFixed(1)}" rx="1" class="${recent ? 'bar-recent' : 'bar-old'}"><title>${esc(p.date)}: ${esc(inr(p.amountInr))} from ${Number(p.paymentsCount) || 0} payments</title></rect>`;
    }).join('');
    const avg = pts.map((_, i) => {
      const win = pts.slice(Math.max(0, i - 6), i + 1);
      return win.reduce((s, p) => s + p.amountInr, 0) / win.length;
    });
    const line = avg.map((v, i) => `${i ? 'L' : 'M'}${(pad.l + i * bw + bw / 2).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const label = (i) => `<text x="${(pad.l + i * bw).toFixed(1)}" y="${h - 4}" class="axis">${esc(pts[i].date.slice(5))}</text>`;
    return `
      <svg class="sales-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Daily Soundbox collections for ${pts.length} days">
        <line x1="${pad.l}" x2="${w - pad.r}" y1="${h - pad.b}" y2="${h - pad.b}" class="base"/>
        ${bars}
        <path d="${line}" class="avg"/>
        ${label(0)}${label(pts.length - 30)}${label(pts.length - 1).replace('<text ', '<text text-anchor="end" ')}
      </svg>`;
  }

  function salesSummary(sales) {
    if (!sales) return '';
    const up = sales.trendPct >= 0;
    return `
      <div class="sales-kpis">
        <div><span>Last 30 days</span><b>${inr(sales.last30Inr)}</b></div>
        <div><span>30 days before</span><b>${inr(sales.prev30Inr)}</b></div>
        <div><span>Trend</span><b class="${up ? 'up' : 'down'}">${up ? '▲' : '▼'} ${Math.abs(sales.trendPct)}%</b></div>
        <div><span>Average a day</span><b>${inr(sales.avgDailyInr)}</b></div>
        <div><span>Payments (30 days)</span><b>${Number(sales.paymentsLast30).toLocaleString('en-IN')}</b></div>
      </div>
      <div class="mute" style="font-size:11.5px">Source: ${esc(sales.source)}, ${esc(sales.fromDate)} to ${esc(sales.toDate)}. Bars: daily collections (last 30 days darker). Line: 7-day average.</div>`;
  }

  return { salesChart, salesSummary };
})();
