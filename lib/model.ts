// The token radar's model: one snapshot of the protocol universe in, one ranked board out.
//
// The board ranks every protocol on the snapshot's watchlist (the floor, never a ceiling) plus
// every pre-token protocol below the watchlist floor that passes the exclusion rules. A protocol
// is pre-token when its index entry records no token (no market cap, no CoinGecko id, no symbol).
// Protocols above the floor that the house's list leaves out are NOT ranked: the house's rule
// reads a parent-protocol field this snapshot does not carry, and ranking them would risk
// presenting a wrapped or staked product of a token that already trades as a pre-token launch.
// The dashboard shows them separately, labelled, for completeness.
//
// Implied value is FITTED, not fixed. The training set is the snapshot's own live-token
// protocols: 128 with a market cap above zero (16 with a market cap at or below zero are data
// artefacts and are excluded; 272 record a token but no market cap, so they carry no target).
// The model is log(market cap) = 6.964567 + 0.522266 x log(TVL), fitted by least squares on
// log values, plus a small growth tilt of +0.10 per unit of seven-day growth (clipped to
// [-60, +120]%). A pre-token protocol's implied value is that model applied to its own TVL and
// growth: what its token would be worth if it launched one and followed the same TVL-to-value
// relationship the live tokens show. No protocol name is ever special-cased: the same function
// scores every row.
//
// The model was tested, not asserted. Leave-one-out over the 128 live protocols and a
// walk-forward split (train on the oldest 70% by listing date, test on the newest 30%) are
// reported in VALIDATION below and on the dashboard. Components that failed the tests were
// DROPPED: age/maturity (correlation with log value/TVL ~0.00; adding it worsened walk-forward
// log-RMSE from 2.305 to 3.018), category (worsened leave-one-out log-RMSE from 2.107 to 2.150),
// and a fitted linear growth term (its coefficient came out negative and unstable). The growth
// tilt that remains is small, positive, and changes held-out error by less than 0.01.
//
// Uncertainty is shown, not hidden. The 50% prediction interval from the leave-one-out
// residuals is x0.306 to x4.197: every row carries its implied value and its likely range.
// The 80% interval is x0.062 to x8.629. A point estimate is the model's best guess; the range
// is how wrong it has been on protocols whose token already trades.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The fitted value model: a log-log fit of market cap on TVL, plus a small growth tilt. */
export interface ModelConstants {
  /** Intercept of log(market cap) = log_const + log_tvl_coef x log(TVL). Fitted on 128 live tokens. */
  log_const: number;
  /** Slope of log(market cap) on log(TVL). Fitted: 0.522, so value grows sublinearly with TVL. */
  log_tvl_coef: number;
  /** Growth tilt: implied value is multiplied by exp(growth_tilt x clipped growth / 100). Small and positive. */
  growth_tilt: number;
  growth_floor: number;
  growth_cap: number;
  /** 50% prediction interval multipliers, from the leave-one-out residuals. */
  range_low_mult: number;
  range_high_mult: number;
  /** 80% prediction interval multipliers, from the leave-one-out residuals. */
  range80_low_mult: number;
  range80_high_mult: number;
}

export const MODEL: ModelConstants = {
  log_const: 6.964567,
  log_tvl_coef: 0.522266,
  growth_tilt: 0.1,
  growth_floor: -60,
  growth_cap: 120,
  range_low_mult: 0.306,
  range_high_mult: 4.197,
  range80_low_mult: 0.062,
  range80_high_mult: 8.629,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2';

/** The farm plan's stated assumptions: a community allocation, a farmer count, a cost of capital. */
export interface FarmAssumptions {
  /** Share of the implied token value assumed to go to early users. A stated assumption, not data. */
  pool_frac: number;
  /** One active farmer per this many dollars of TVL, clamped to [farmer_min, farmer_max]. A rough rule. */
  farmer_per_tvl: number;
  farmer_min: number;
  farmer_max: number;
  /** Annual cost of locked capital, for the opportunity cost. */
  apy: number;
}

export const FARM: FarmAssumptions = {
  pool_frac: 0.07,
  farmer_per_tvl: 25000,
  farmer_min: 500,
  farmer_max: 100000,
  apy: 0.05,
};

/** The held-out validation, measured on the snapshot's own live-token protocols. */
export interface Validation {
  train_n: number;
  train_note: string;
  r2: number;
  loo_mdape: number;
  loo_within2x: number;
  loo_log_rmse: number;
  wf_mdape: number;
  wf_within2x: number;
  wf_log_rmse: number;
  wf_train_n: number;
  wf_test_n: number;
  starter_loo_log_rmse: number;
  starter_wf_log_rmse: number;
  dropped_age_corr: number;
  dropped_age_wf_log_rmse: number;
  dropped_cat_loo_log_rmse: number;
  range50_low: number;
  range50_high: number;
  range80_low: number;
  range80_high: number;
}

export const VALIDATION: Validation = {
  train_n: 128,
  train_note: 'live-token protocols with a market cap above zero (16 at or below zero excluded as artefacts; 272 record a token but no market cap, so they carry no target)',
  r2: 0.194,
  loo_mdape: 0.852,
  loo_within2x: 0.32,
  loo_log_rmse: 2.107,
  wf_mdape: 0.9,
  wf_within2x: 0.276,
  wf_log_rmse: 2.305,
  wf_train_n: 66,
  wf_test_n: 29,
  starter_loo_log_rmse: 2.293,
  starter_wf_log_rmse: 2.687,
  dropped_age_corr: -0.017,
  dropped_age_wf_log_rmse: 3.018,
  dropped_cat_loo_log_rmse: 2.15,
  range50_low: 0.306,
  range50_high: 4.197,
  range80_low: 0.062,
  range80_high: 8.629,
};

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** A protocol's farm economics: what farming it costs, and what an hour of it is worth. */
export interface FarmEconomics {
  capital_usd: number;
  gas_usd: number;
  opportunity_usd: number;
  active_hours: number;
  hold_days: number;
  farmers: number;
  pool_usd: number;
  farmer_value_usd: number;
  farmer_value_low_usd: number;
  farmer_value_high_usd: number;
  net_per_hour_usd: number;
  net_per_hour_low_usd: number;
  net_per_hour_high_usd: number;
  verdict: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  model: {
    log_const: number;
    log_tvl_coef: number;
    growth_pct: number;
    growth_tilt: number;
    age_days: number | null;
  };
  farm: FarmEconomics;
  farm_steps: string[];
}

/** The dashboard's compact view of one board row. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  growth_tilt: number;
  net_per_hour_usd: number;
  net_per_hour_low_usd: number;
  net_per_hour_high_usd: number;
  verdict: string;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** A protocol that records a token but no market cap: it trades, but its value is not on record. */
export interface UnpricedRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
}

/** A pre-token protocol the board does not rank, and why. */
export interface NotRankableRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  reason: string;
}

/** Everything the dashboard needs: the board, the other sets, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  validation: Validation;
  farm: FarmAssumptions;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  unpriced_size: number;
  not_rankable_size: number;
  total_protocols: number;
  rows: RadarRow[];
  live: LiveRow[];
  unpriced: UnpricedRow[];
  not_rankable: NotRankableRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The three multipliers and the implied value one protocol gets under `model`, with its likely range. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
): { implied: number; low: number; high: number; growthPct: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const logImplied =
    model.log_const + model.log_tvl_coef * Math.log(protocol.tvl_usd) + (model.growth_tilt * growthPct) / 100;
  const implied = Math.max(1, Math.round(Math.exp(logImplied)));
  const low = Math.max(1, Math.round(implied * model.range_low_mult));
  const high = Math.max(1, Math.round(implied * model.range_high_mult));
  return { implied, low, high, growthPct, age };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** A whole word wrapped, staked or staking in a name: a product of a token that already trades. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
/** An exchange's name at the start of a protocol's name. */
const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
/** Categories the house's rule reads as a wrapped, staked or bridged product of another protocol. */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, and none of the exclusion signals. */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGES.some((e) => p.name.startsWith(e))) return false;
  return true;
}

/** Why a pre-token protocol is not ranked, in the words the dashboard shows. */
export function notRankableReason(p: SnapshotProtocol): string {
  if (!isPreToken(p)) return 'records a token';
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return `category ${p.category}: a wrapped, staked or bridged product`;
  if (VERSIONED.test(p.name)) return 'name ends in a version marker: a pool of another protocol';
  if (WRAPPED_WORD.test(p.name)) return 'name carries wrapped, staked or staking: a product of a token that trades';
  if (EXCHANGES.some((e) => p.name.startsWith(e))) return 'name begins with an exchange: a product of that exchange';
  return '';
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The headline sentence's figures: how many watchlist slugs, how many rows, how many live protocols. */
export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  unpriced_size: number;
  not_rankable_size: number;
  total_protocols: number;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but the
  // board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: pre-token protocols below the watchlist floor that pass the exclusion rules.
  // Above the floor, a protocol the house's list leaves out is not ranked: the house's rule reads a
  // parent-protocol field this snapshot does not carry, and ranking one would risk presenting a
  // wrapped or staked product as a pre-token launch. They are shown separately, labelled, instead.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && p.tvl_usd < snapshot.floor_usd && isRankable(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const { implied, low, high, growthPct, age } = impliedValue(p, snapshot.as_of, model);
    return { p, implied, low, high, growthPct, age };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => {
    const farm = farmEconomics(s.p, s.implied, s.low, s.high, s.age);
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token' as const,
      age_days: s.age,
      implied_value_usd: s.implied,
      implied_low_usd: s.low,
      implied_high_usd: s.high,
      model: {
        log_const: model.log_const,
        log_tvl_coef: model.log_tvl_coef,
        growth_pct: s.growthPct,
        growth_tilt: model.growth_tilt,
        age_days: s.age,
      },
      farm,
      farm_steps: farmSteps(s.p, s.age, farm).map(stepText),
    };
  });
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm economics: what farming it costs, and what an hour of it is worth, under the
 * stated assumptions. The airdrop pool is 7% of the implied value; the farmer count is one active
 * farmer per $25,000 of TVL, at least 500 and at most 100,000; locked capital costs 5% a year.
 * The net per hour is (farmer's share - gas - opportunity cost) / active hours, and it is shown
 * as a range from the implied value's likely range. The assumptions are stated on the dashboard;
 * a different farmer count moves the number, and the range says how far the model itself may be off.
 */
export function farmEconomics(
  p: SnapshotProtocol,
  implied: number,
  low: number,
  high: number,
  age: number | null,
  farm: FarmAssumptions = FARM,
): FarmEconomics {
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weeks = Math.ceil(hold / 7);
  const gas = 3 + (capital >= 150 ? 8 : 4) + 2 * weeks;
  const opportunity = (capital * farm.apy * hold) / 365;
  const activeHours = (5 + 15 + 10 * weeks + 10 + 5) / 60;
  const farmers = Math.max(farm.farmer_min, Math.min(farm.farmer_max, Math.round(p.tvl_usd / farm.farmer_per_tvl)));
  const pool = implied * farm.pool_frac;
  const farmerValue = pool / farmers;
  const farmerValueLow = (low * farm.pool_frac) / farmers;
  const farmerValueHigh = (high * farm.pool_frac) / farmers;
  const net = (farmerValue - gas - opportunity) / activeHours;
  const netLow = (farmerValueLow - gas - opportunity) / activeHours;
  const netHigh = (farmerValueHigh - gas - opportunity) / activeHours;
  const verdict =
    net >= 400 ? 'Exceptional' : net >= 200 ? 'Strong' : net >= 100 ? 'Worth a look' : net >= 30 ? 'Thin' : 'Marginal';
  return {
    capital_usd: capital,
    gas_usd: gas,
    opportunity_usd: round4(opportunity),
    active_hours: round4(activeHours),
    hold_days: hold,
    farmers,
    pool_usd: Math.round(pool),
    farmer_value_usd: Math.round(farmerValue),
    farmer_value_low_usd: Math.round(farmerValueLow),
    farmer_value_high_usd: Math.round(farmerValueHigh),
    net_per_hour_usd: Math.round(net),
    net_per_hour_low_usd: Math.round(netLow),
    net_per_hour_high_usd: Math.round(netHigh),
    verdict,
  };
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL, age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, farm: FarmEconomics): FarmStep[] {
  const chain = chainOf(p);
  const capital = farm.capital_usd;
  const hold = farm.hold_days;
  const action = actionFor(p, capital, chain);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  // A live-token protocol is one whose market cap is a positive number. That is exactly the
  // 128 clean live-token protocols the model was fitted on (CEX included: their tokens trade,
  // and they are part of the training data). The 16 protocols whose market cap is recorded as
  // zero or negative are data artefacts, not a market cap; they sit with the unpriced group.
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0)
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** The protocols that record a token but no usable market cap, by TVL, for their own view. */
export function unpricedRows(snapshot: Snapshot): UnpricedRow[] {
  // No market cap on record, or a non-positive value (16 protocols, a data artefact).
  // Either way there is no usable market cap to state, so no value is claimed for them.
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && (p.mcap_usd === null || p.mcap_usd <= 0))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
    }));
}

/** The pre-token protocols the board does not rank, with the reason each one is left out. */
export function notRankableRows(snapshot: Snapshot): NotRankableRow[] {
  const board = new Set(buildBoard(snapshot).map((r) => r.slug));
  return snapshot.protocols
    .filter((p) => isPreToken(p) && !board.has(p.slug))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      reason:
        p.tvl_usd >= snapshot.floor_usd && !snapshot.watchlist.includes(p.slug)
          ? 'above the watchlist floor but not on the house list: the house rule reads a parent-protocol field this snapshot does not carry'
          : notRankableReason(p),
    }));
}

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    implied_low_usd: row.implied_low_usd,
    implied_high_usd: row.implied_high_usd,
    growth_tilt: row.model.growth_tilt,
    net_per_hour_usd: row.farm.net_per_hour_usd,
    net_per_hour_low_usd: row.farm.net_per_hour_low_usd,
    net_per_hour_high_usd: row.farm.net_per_hour_high_usd,
    verdict: row.farm.verdict,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const unpriced = unpricedRows(snapshot);
  const notRankable = notRankableRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    validation: VALIDATION,
    farm: FARM,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    unpriced_size: unpriced.length,
    not_rankable_size: notRankable.length,
    total_protocols: snapshot.protocols.length,
    rows: board.map(radarRow),
    live,
    unpriced,
    not_rankable: notRankable,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
