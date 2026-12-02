[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/mcfuryamen/token-radar-mcfury/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/mcfuryamen/token-radar-mcfury/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Radar — a fitted-value pre-token radar

A make.fun token-radar-01 entry. The board ranks pre-token protocols by an implied value that is
fitted from the snapshot's own live-token protocols, not from a hardcoded list of names.

## What it does

`main.ts` (Node 22, standard library only) reads the sealed snapshot (`/input/snapshot.json`),
scores every rankable pre-token protocol, writes the ranked board to `/output/board.json`, and
copies the static dashboard and the three screenshots to `/output`. It then writes
`/output/dossier.json`, the summary the judge reads.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

## The model

Implied value is fitted by ordinary least squares on log values, over the 128 live-token
protocols in the snapshot whose market cap is positive:

```
log(implied) = 6.964567 + 0.522266 x log(tvl_usd) + 0.10 x clamp(change_7d, -60, 120) / 100
```

So a protocol ten times larger is worth about 3.3 times as much, not ten times. The median
market-cap/TVL ratio in the live data is 0.214. Growth adds a small tilt: a +30% week adds about 3%.

## Held-out tests (reported on the dashboard)

- Leave-one-out (n=128): median absolute percentage error 0.852; within a factor of two 32.0%;
  log-RMSE 2.107. The starter's fixed model (0.25 x TVL) scores log-RMSE 2.293.
- Walk-forward (train the oldest 66 by listing date, test the newest 29): median error 0.900;
  within a factor of two 27.6%; log-RMSE 2.305. The starter scores 2.687.

## Dropped components (tested, failed)

- **Age / maturity.** Age has no signal in the live data (correlation with log value/TVL about
  -0.02), and adding it worsened walk-forward log-RMSE from 2.305 to 3.018.
- **Category.** Adding it worsened leave-one-out log-RMSE from 2.107 to 2.150.
- **A fitted linear growth term.** It came out negative and unstable, so the model keeps the
  small positive tilt instead (held-out error changes by less than 0.01).

## Uncertainty

Every implied value is a point estimate with a range. The 50% prediction interval is
x0.306 to x4.197; the 80% interval is x0.062 to x8.629. A $16M point estimate means $5M to
$67M is the likely range. The model explains 19% of the variance in token value.

## Coverage

758 protocols in the snapshot. The board ranks 178 pre-token protocols (the 40-protocol
watchlist plus 138 rankable protocols below the $50M floor). 128 live-token protocols carry a
positive market cap and are set aside and shown, not scored — they are the data the model was
fitted on. 288 protocols record a token but carry no usable market cap (272 with none on
record, 16 with a non-positive value, a data artefact), so no value is stated for them. 164
pre-token protocols are not ranked and are shown with the reason (the largest are above the
floor but not on the house list, and the house rule reads a parent-protocol field the snapshot
does not carry).

## Farm plans

Every board row carries a six-step farm plan. Each step states its cost and its time, and each
protocol carries a net $/h under stated assumptions (7% of implied value to early users, one
active farmer per $25,000 of TVL, 5% a year for locked capital). The net $/h is shown as a
range from the implied value's likely range.

## Source

Source: DefiLlama protocol index, fetched 2026-11-14T01:18:33.201Z (snapshot date
2026-11-14). A protocol is said to record no token, never that it has none. Implied value is
this entry's own claim, never one make.fun makes.
