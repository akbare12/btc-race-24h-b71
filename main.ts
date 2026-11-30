import { runBars } from './vendor/makefun-bars.ts';
// Vol-Scaled True-Anchor Washout Sniper V59 — btc-race-24h-20261130-0200 (akun trial b71).
// L1 vol-scaled dip, L2 latch arming vs true anchor, L3 trough+rebound trigger, L4 staged entry
// satu chunk per bar + hard stop / TP / trailing, L5 micro-buy penjamin guardrail.
const KV = 4.2, OFF = 95, TP = 280, SL = 180, CH = 304_000_000n, STG = 3, TB = 8, RB = 20, TRA = 130, TRG = 80, CD = 120, W0 = 60, W1 = 1350, MICRO = 1_500_000n;
let SYM = 'CBBTC', PS = 5, closes: number[] = [], armed = false, trough = 0, troughBar = -1, shots = 0, lastShot = -1e9, lastSell = -1e9, peakGain = 0, trades = 0, microDone = false, open0 = 0;
let staging: { start: number; filled: number; pend: string | null; pendBar: number } | null = null;
const sma = (n: number) => { const a = closes.slice(-n); return a.reduce((s, v) => s + v, 0) / a.length; };
const mx = (n: number) => Math.max(...closes.slice(-n));
const ret = (k: number) => { const n = closes.length; return n > k ? (closes[n - 1] / closes[n - 1 - k] - 1) * 10000 : 0; };
const vol60 = () => { const rs: number[] = []; for (let k = 1; k <= 120 && k < closes.length; k++) rs.push(Math.abs(closes[closes.length - k] / closes[closes.length - k - 1] - 1)); return Math.sqrt(rs.reduce((s, v) => s + v * v, 0) / Math.max(1, rs.length)) * Math.sqrt(60) * 10000; };
runBars({ onHello(s) { const h = s.hello.symbols[0]; SYM = h.symbol; PS = h.price_scale; }, onBatch(s, b) {
  const bar = b.bars.find((x) => x.symbol === SYM); if (!bar) return [];
  const c = Number(BigInt(bar.c)) / 10 ** PS, o = Number(BigInt(bar.o)) / 10 ** PS; closes.push(c);
  if (closes.length === 1) open0 = o;
  const i = s.seq - s.warmupBars; if (s.warmingUp || i < 0) return [];
  // Fill di-match pakai client_id eksplisit (pelajaran b60 rev1): decided_bar harness tidak
  // selalu sama dengan indeks scored saat ada warm-up bars, jadi jangan pakai decided_bar.
  for (const f of b.fills) { if (f.status === 'filled') { trades++; if (f.side === 'sell') { armed = false; staging = null; peakGain = 0; lastSell = i; } else if (staging && f.client_id === staging.pend) { staging.filled++; staging.pend = null; } } else if (staging && f.client_id === staging.pend) staging.pend = null; }
  const held = s.positions.get(SYM), qty = held ? held.qty : 0n, holding = qty > 0n, orders: any[] = [];
  if (holding) { const gain = Number((s.value(SYM, qty) - held!.cost) * 10000n / held!.cost); peakGain = Math.max(peakGain, gain);
    if (gain <= -SL || gain >= TP || (peakGain >= TRA && peakGain - gain >= TRG)) { orders.push({ side: 'sell', symbol: SYM, qty, max_slippage_bps: 100, client_id: `x${i}` }); lastSell = i; armed = false; staging = null; peakGain = 0; return orders; } }
  else peakGain = 0;
  // Staging: satu chunk per bar, dihitung dari fill (client_id), retry jendela 10 bar. Cabang holding
  // di atas TIDAK pernah return [] sebelum staging dicek (pelajaran b63 rev1).
  if (staging) { if (staging.filled >= STG) staging = null;
    else if (staging.pend && i - staging.pendBar > 10) staging = null;
    else if (!staging.pend && i - staging.start > 10) staging = null;
    else if (!staging.pend) { const cid = `c${i}`; staging.pend = cid; staging.pendBar = i; orders.push({ side: 'buy', symbol: SYM, notional_quote_units: CH, max_slippage_bps: 30, client_id: cid }); return orders; } }
  if (!holding && !staging) {
    if (i === 1436 && trades === 0 && !microDone && s.cash >= 2_000_000n) { microDone = true; return [{ side: 'buy', symbol: SYM, notional_quote_units: MICRO, max_slippage_bps: 30, client_id: `m${i}` }]; }
    const anchor = Math.min(open0 || c, sma(360)), dh = (1 - c / mx(480)) * 10000, dd = Math.max(130, KV * vol60());
    if (!armed && shots < 2 && i >= W0 && i <= W1 && i - lastShot >= CD && i - lastSell >= CD && dh >= dd && c <= anchor * (1 - OFF / 10000)) { armed = true; trough = c; troughBar = i; }
    if (armed) { if (c < trough) { trough = c; troughBar = i; } const reb = (c - trough) / trough * 10000;
      if (i - troughBar >= TB && reb >= RB && ret(5) > 0 && ret(30) >= -40 && i <= W1) { armed = false; shots++; lastShot = i; staging = { start: i, filled: 0, pend: `c${i}`, pendBar: i }; return [{ side: 'buy', symbol: SYM, notional_quote_units: CH, max_slippage_bps: 30, client_id: `c${i}` }]; } }
  }
  return orders;
} }).catch((e) => { console.error(e); process.exit(1); });
