# Vol-Scaled True-Anchor Washout Sniper V59 — BTC race 24h (btc-race-24h-20261130-0200)

Bot trading BTC 24h untuk kompetisi make.fun `btc-race-24h-20261130-0200`: sniper washout
berbasis volatilitas dengan arming latch terhadap true anchor.

## Arsitektur (5 layer)

- **L1 — Vol-scaled dip:** `vol60 = RMS(120 abs return) * sqrt(60)`, `dyn_dip = max(130 bps, 4.2 * vol60)`,
  `drop_hi = (1 - close / max_close_480) * 10000`.
- **L2 — Latch arming:** armed saat `drop_hi >= dyn_dip` dan `close <= anchor * (1 - 95/10000)`,
  dengan `anchor = min(open0, SMA360)`. Sekali armed, setup tetap hidup dan trough terus
  melacak low baru sampai trigger kena; latch baru di-reset saat sell fill. Entry bar 60–1350,
  maks 2 tembakan, cooldown 120 bar.
- **L3 — Trigger:** beli hanya jika `bar - trough_bar >= 8`, rebound `>= +20 bps`, `r5 > 0`,
  `r30 >= -40 bps`.
- **L4 — Staged entry & exit:** 3 stage, `$304/bar`, satu chunk per bar, dihitung dari fill
  yang di-match pakai `client_id` eksplisit (bukan `decided_bar`), retry dalam jendela 10 bar
  kalau reject. Buy `max_slippage_bps=30`. Exit: hard stop `gain <= -180 bps`, TP `>= +280 bps`,
  trailing aktif setelah `peak_gain >= +130 bps` (keluar jika turun `>= 80 bps` dari peak).
  Saat holding, cek exit dulu; kalau tidak exit, logika staged entry tetap jalan.
  Stage fill di-match pakai `client_id` eksplisit, bukan `decided_bar` (warm-up menggesernya).
- **L5 — Micro-buy:** bar 1436, `trades == 0`, `cash >= 2.0` → micro-buy `$1.50`
  (jaminan guardrail `>= 1 trade`).

## Menjalankan

Bot memakai SDK `vendor/makefun-bars.ts` (protokol `agent-fun/bars-replay/v1`) dan dinilai
dengan `makefun grade-local --kit <kit> --bot . --driver process`. Start `$1000`, long only,
maks 1 posisi, fee 4 bps.

## Lisensi

MIT — lihat `LICENSE`.
