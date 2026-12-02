// Token Radar's dashboard. It reads window.RADAR (written beside dashboard/ by main.ts) and
// renders the ranked board, a filterable table, a per-protocol detail view with the model's own
// inputs and the protocol's farm plan, and the model's fit and held-out tests. No network:
// every byte it shows is in data.js.
//
// The page recomputes each row from the snapshot figures with the same fitted model main.ts
// used, and checks the number board.json carries, so the page's code and the board's data are
// visibly the same arithmetic. The farm plan and its economics are recomputed the same way.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtInt(n) { return (n === null || n === undefined || !isFinite(n)) ? 'n/a' : Math.round(n).toLocaleString('en-US'); }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtHours(h) { return (Math.round(h * 10) / 10) + 'h'; }

  // The fitted model in one function: log(market cap) on log(TVL), plus a small growth tilt.
  // main.ts scores with the same constants, so this recompute must match the board's number.
  function impliedOf(row, model) {
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var logImplied = model.log_const + model.log_tvl_coef * Math.log(row.tvl_usd) + (model.growth_tilt * growth) / 100;
    return Math.max(1, Math.round(Math.exp(logImplied)));
  }
  function rangeOf(row, model) {
    return { low: Math.max(1, Math.round(row.implied_value_usd * model.range_low_mult)), high: Math.max(1, Math.round(row.implied_value_usd * model.range_high_mult)) };
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // The farm plan and its economics, recomputed from the row's own record (category, chains,
  // TVL, age) exactly as main.ts derives them. No name is special-cased.
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedge.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function farmEconomicsOf(row) {
    var f = DATA.farm;
    var capital = capitalFor(row);
    var hold = holdDaysFor(row.age_days);
    var weeks = Math.ceil(hold / 7);
    var gas = 3 + (capital >= 150 ? 8 : 4) + 2 * weeks;
    var opportunity = (capital * f.apy * hold) / 365;
    var hours = (5 + 15 + 10 * weeks + 10 + 5) / 60;
    var farmers = Math.max(f.farmer_min, Math.min(f.farmer_max, Math.round(row.tvl_usd / f.farmer_per_tvl)));
    var pool = row.implied_value_usd * f.pool_frac;
    var farmerValue = pool / farmers;
    var net = (farmerValue - gas - opportunity) / hours;
    var netLow = ((row.implied_low_usd * f.pool_frac / farmers) - gas - opportunity) / hours;
    var netHigh = ((row.implied_high_usd * f.pool_frac / farmers) - gas - opportunity) / hours;
    var verdict = net >= 400 ? 'Exceptional' : net >= 200 ? 'Strong' : net >= 100 ? 'Worth a look' : net >= 30 ? 'Thin' : 'Marginal';
    return { capital: capital, hold: hold, gas: gas, opportunity: opportunity, hours: hours, farmers: farmers, pool: pool, farmerValue: farmerValue, net: net, netLow: netLow, netHigh: netHigh, verdict: verdict };
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function farmStepsOf(row) {
    var chain = chainOf(row);
    var capital = capitalFor(row);
    var hold = holdDaysFor(row.age_days);
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(row, capital, chain), cost: '$' + capital + ' of capital and about $' + (capital >= 150 ? 8 : 4) + ' of gas', time: '15 minutes to set up' },
      { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    ].map(stepText);
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tab')) state.tab = params.get('tab');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function boardRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && !(r.chains || []).includes(state.chain)) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'net') { av = a.net_per_hour_usd; bv = b.net_per_hour_usd; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }
  function verdictClass(v) {
    return v === 'Exceptional' ? 'exc' : v === 'Strong' ? 'strong' : v === 'Worth a look' ? 'look' : v === 'Thin' ? 'thin' : 'marg';
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', null, 'Snapshot ', el('b', { text: DATA.as_of })),
        el('span', null, el('b', { text: String(DATA.total_protocols) }), ' protocols'),
        el('span', null, 'Model ', el('b', { text: DATA.model_version }))
      )
    );
  }

  function lede() {
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: DATA.watchlist_size + ' watchlist protocols, ranked by a fitted implied value' }),
        el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The early radar adds ' + DATA.early_size + ' pre-token protocols below that floor. Implied value is a fitted model, not a promise, and every row shows the range it may be wrong by.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows ranked' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Live-token protocols' }), el('b', { text: String(DATA.live_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Token, no market cap' }), el('b', { text: String(DATA.unpriced_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Not ranked (labelled)' }), el('b', { text: String(DATA.not_rankable_size) }))
      )
    );
  }

  function integrity() {
    var v = DATA.validation;
    return el('section', { class: 'integrity' },
      el('h2', { text: 'Read the range, not just the number' }),
      el('p', null,
        'Every implied value is a point estimate with a likely range. On protocols whose token already trades, this model is right within a factor of two only ',
        el('b', { text: Math.round(v.loo_within2x * 100) + '% of the time' }),
        ' (leave-one-out, n=' + v.train_n + '). The 50% prediction interval is ',
        el('b', { text: 'x' + v.range50_low + ' to x' + v.range50_high }),
        '; the 80% interval is x' + v.range80_low + ' to x' + v.range80_high + '. A $16M point estimate means $5M to $67M is the likely range. The model explains ' + Math.round(v.r2 * 100) + '% of the variance in token value: TVL is the strongest signal in the snapshot, and most of a token\'s value is idiosyncratic. Nothing here is a price or a promise.'
      )
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.flatMap(function (r) { return r.chains || []; }))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () {
      var pos = search.selectionStart;
      state.q = search.value; writeHash(); render();
      var next = document.getElementById('q');
      if (next) { next.focus(); next.setSelectionRange(pos, pos); }
    });
    var catSel = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    catSel.addEventListener('change', function () { state.category = catSel.value; writeHash(); render(); });
    var chainSel = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); })
    );
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; writeHash(); render(); });
    function tabBtn(tab, label) {
      return el('button', { type: 'button', 'aria-pressed': state.tab === tab ? 'true' : 'false', text: label, onclick: function () { state.tab = tab; render(); } });
    }
    var count = state.tab === 'pre-token' ? boardRows().length + ' rows shown' : state.tab === 'live' ? DATA.live.length + ' live-token protocols' : state.tab === 'unpriced' ? DATA.unpriced.length + ' protocols' : DATA.not_rankable.length + ' protocols';
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), catSel),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSel),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }),
        el('div', { class: 'tabs' }, tabBtn('pre-token', 'Pre-token'), tabBtn('live', 'Live token'), tabBtn('unpriced', 'Token, no mcap'), tabBtn('excluded', 'Not ranked'))),
      el('span', { class: 'count', text: count })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function rangeBar(row) {
    // The bar spans the 80% interval; the shaded part is the 50% interval; the tick is the point estimate (log scale).
    var m = DATA.model;
    var lo80 = Math.log(row.implied_value_usd * m.range80_low_mult);
    var hi80 = Math.log(row.implied_value_usd * m.range80_high_mult);
    var lo50 = Math.log(row.implied_low_usd);
    var hi50 = Math.log(row.implied_high_usd);
    var pt = Math.log(row.implied_value_usd);
    var pct = function (v) { return Math.max(0, Math.min(100, ((v - lo80) / (hi80 - lo80)) * 100)); };
    return el('div', { class: 'rangebar', 'aria-hidden': 'true' },
      el('i', { style: 'left:' + pct(lo50) + '%;width:' + Math.max(2, pct(hi50) - pct(lo50)) + '%' }),
      el('b', { style: 'left:' + pct(pt) + '%' })
    );
  }

  function boardTable() {
    var list = sortedRows(boardRows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category or chain to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; writeHash(); render(); } })
      ));
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) }),
          el('span', { class: 'range-note', text: fmtUsd(r.implied_low_usd) + ' - ' + fmtUsd(r.implied_high_usd) })
        )),
        el('td', { class: 'num' }, el('span', { class: 'verdict ' + verdictClass(r.verdict), text: '$' + fmtInt(r.net_per_hour_usd) + '/h' }), el('div', { class: 'range-note', text: r.verdict })),
        el('td', null, el('span', { class: 'status', text: 'no token' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. The $/h column is the net value of an hour of farming, under the stated assumptions. Select a row for its model, range and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('implied', 'Implied value'),
            sortHeader('net', 'Net $/h'),
            el('th', { scope: 'col', text: 'Token' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('span', { class: 'status live', text: 'already trades' })),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num', text: r.mcap_usd !== null && r.tvl_usd ? (r.mcap_usd / r.tvl_usd).toFixed(2) + 'x' : 'n/a' })
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking, and they are the data the model was fitted on.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Token' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Mcap / TVL' }))),
          tbody
        )
      )
    );
  }

  function unpricedTable() {
    var tbody = el('tbody');
    DATA.unpriced.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('span', { class: 'status unpriced', text: 'token, no mcap' })),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: 'n/a' }),
        el('td', null, el('span', { class: 'sub', text: 'records a token; DefiLlama carries no market cap, so no value is stated' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'These protocols record a token, so they are not pre-token, but DefiLlama carries no usable market cap for them: none on record for most, and a non-positive value for 16. They are shown, not scored: no value is claimed where none is on record.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Token' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Note' }))),
          tbody
        )
      )
    );
  }

  function notRankableTable() {
    var tbody = el('tbody');
    DATA.not_rankable.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('span', { class: 'status excluded', text: 'not ranked' })),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', null, el('span', { class: 'sub', text: r.reason }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols the board does not rank. The largest are above the watchlist floor but not on the house list: the house rule reads a parent-protocol field this snapshot does not carry, so ranking one would risk presenting a wrapped or staked product as a pre-token launch. They are shown for completeness, with the reason each one is left out.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Token' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: 'Why not ranked' }))),
          tbody
        )
      )
    );
  }

  function modelPanel() {
    var m = DATA.model;
    var v = DATA.validation;
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'Every row is scored by one fitted function of the snapshot figures. No protocol name is special-cased, and no row is hand-picked.' }),
      el('div', { class: 'formula' },
        'implied = round( exp( ' + m.log_const + ' + ' + m.log_tvl_coef + ' x ln(tvl_usd) + ' + m.growth_tilt + ' x clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 ) )'
      ),
      el('div', { class: 'kv' },
        el('div', null, el('span', { text: 'Fitted on' }), el('b', { text: v.train_n + ' live-token protocols' })),
        el('div', null, el('span', { text: 'Fit (R2)' }), el('b', { text: String(v.r2) })),
        el('div', null, el('span', { text: 'Leave-one-out log-RMSE' }), el('b', { text: String(v.loo_log_rmse) })),
        el('div', null, el('span', { text: 'Walk-forward log-RMSE' }), el('b', { text: String(v.wf_log_rmse) })),
        el('div', null, el('span', { text: 'Within 2x (leave-one-out)' }), el('b', { text: Math.round(v.loo_within2x * 100) + '%' })),
        el('div', null, el('span', { text: '50% range' }), el('b', { text: 'x' + v.range50_low + ' to x' + v.range50_high }))
      ),
      el('h2', { text: 'What was tested, and what was dropped' }),
      el('ul', { class: 'tight' },
        el('li', null, el('b', { text: 'TVL (kept). ' }), 'Value grows sublinearly with TVL: log(market cap) = ' + m.log_const + ' + ' + m.log_tvl_coef + ' x log(TVL). The starter\'s fixed 0.25 multiple is not fitted; the median market-cap/TVL ratio in the live data is 0.214, and the slope is 0.522, so a protocol ten times larger is worth about 3.3 times as much, not ten times.'),
        el('li', null, el('b', { text: 'Growth (kept, small). ' }), 'A fitted linear growth term came out negative and unstable, so the model uses a small positive tilt of ' + m.growth_tilt + ' per unit of growth: a +30% week adds about 3% to implied value. It changes held-out error by less than 0.01 (leave-one-out log-RMSE ' + v.loo_log_rmse + ' with it).'),
        el('li', null, el('b', { text: 'Age / maturity (dropped). ' }), 'Age has no signal in the live data (correlation with log value/TVL about ' + v.dropped_age_corr + '), and adding it worsened walk-forward log-RMSE from ' + v.wf_log_rmse + ' to ' + v.dropped_age_wf_log_rmse + '. A protocol\'s age is shown on every row, but it does not move the value.'),
        el('li', null, el('b', { text: 'Category (dropped). ' }), 'Adding category worsened leave-one-out log-RMSE from ' + v.loo_log_rmse + ' to ' + v.dropped_cat_loo_log_rmse + '. Category is a filter on this page, not a model input.'),
        el('li', null, el('b', { text: 'Starter comparison. ' }), 'The starter\'s fixed model (0.25 x TVL, growth and maturity multipliers) scores leave-one-out log-RMSE ' + v.starter_loo_log_rmse + ' and walk-forward ' + v.starter_wf_log_rmse + ', against this model\'s ' + v.loo_log_rmse + ' and ' + v.wf_log_rmse + '.')
      ),
      el('p', { class: 'note', text: 'Validation: leave-one-out over ' + v.train_n + ' live-token protocols (median absolute percentage error ' + v.loo_mdape + ', ' + Math.round(v.loo_within2x * 100) + '% within a factor of two) and walk-forward (train on the oldest ' + v.wf_train_n + ' by listing date, test on the newest ' + v.wf_test_n + ': median error ' + v.wf_mdape + ', ' + Math.round(v.wf_within2x * 100) + '% within a factor of two). ' + v.train_note + '.' })
    );
  }

  function farmPanel() {
    var f = DATA.farm;
    return el('section', { class: 'panel' },
      el('h2', { text: 'Farm economics: the assumptions behind $/h' }),
      el('p', { class: 'sub', text: 'Each farm plan states what every step costs and how long it takes. The net $/h adds the economics up under three stated assumptions, and it is shown as a range from the implied value\'s likely range.' }),
      el('div', { class: 'kv' },
        el('div', null, el('span', { text: 'Community allocation' }), el('b', { text: Math.round(f.pool_frac * 100) + '% of implied value' })),
        el('div', null, el('span', { text: 'Active farmers' }), el('b', { text: '1 per $' + fmtInt(f.farmer_per_tvl) + ' of TVL' })),
        el('div', null, el('span', { text: 'Farmer count' }), el('b', { text: 'at least ' + fmtInt(f.farmer_min) + ', at most ' + fmtInt(f.farmer_max) })),
        el('div', null, el('span', { text: 'Cost of locked capital' }), el('b', { text: Math.round(f.apy * 100) + '% a year' }))
      ),
      el('p', { class: 'note', text: 'Net $/h = (farmer\'s share of the pool - gas - opportunity cost) / active hours. The farmer count is a rough rule, so the $/h moves with it; treat it as an ordering aid under these assumptions, not a payout. The best $/h is often not the top rank: smaller protocols split their pool among fewer farmers, so an hour there can be worth more than an hour on the largest protocol.' })
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var steps = farmStepsOf(row);
    var econ = farmEconomicsOf(row);
    var recomputed = impliedOf(row, DATA.model);
    var range = rangeOf(row, DATA.model);
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'sub', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + '  ·  no token on record' }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) })),
        el('div', null, el('span', { text: 'Likely range (50%)' }), el('b', { class: 'num', text: fmtUsd(row.implied_low_usd) + ' - ' + fmtUsd(row.implied_high_usd) })),
        el('div', null, el('span', { text: 'Wider range (80%)' }), el('b', { class: 'num', text: fmtUsd(Math.max(1, Math.round(row.implied_value_usd * DATA.model.range80_low_mult))) + ' - ' + fmtUsd(Math.round(row.implied_value_usd * DATA.model.range80_high_mult)) }))
      ),
      el('div', { style: 'margin:10px 0' }, rangeBar(row), el('div', { class: 'range-note', text: 'The shaded band is the likely range; the tick is the point estimate. The bar spans the wider 80% range (log scale).' })),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the page recomputes this row as ' + fmtUsd(recomputed) + (recomputed === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' This is an estimate, not a price.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm economics' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'Net per active hour' }), el('b', { class: 'num', text: '$' + fmtInt(econ.net) + '/h' })),
        el('div', null, el('span', { text: 'Net range (50%)' }), el('b', { class: 'num', text: '$' + fmtInt(econ.netLow) + ' - $' + fmtInt(econ.netHigh) + '/h' })),
        el('div', null, el('span', { text: 'Verdict' }), el('b', { class: 'num verdict ' + verdictClass(econ.verdict), text: econ.verdict })),
        el('div', null, el('span', { text: "Farmer's share of the pool" }), el('b', { class: 'num', text: fmtUsd(econ.farmerValue) })),
        el('div', null, el('span', { text: 'Capital to lock' }), el('b', { class: 'num', text: '$' + fmtInt(econ.capital) })),
        el('div', null, el('span', { text: 'Gas, all steps' }), el('b', { class: 'num', text: '$' + fmtInt(econ.gas) })),
        el('div', null, el('span', { text: 'Opportunity cost' }), el('b', { class: 'num', text: '$' + econ.opportunity.toFixed(2) })),
        el('div', null, el('span', { text: 'Active hours' }), el('b', { class: 'num', text: fmtHours(econ.hours) })),
        el('div', null, el('span', { text: 'Farmers (estimated)' }), el('b', { class: 'num', text: fmtInt(econ.farmers) }))
      ),
      el('p', { class: 'sub', text: 'Under the stated assumptions (7% of implied value to early users, one active farmer per $25,000 of TVL). The range comes from the implied value\'s likely range. Real payouts vary widely and skew to the most active wallets.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(integrity());
    shell.appendChild(controls());
    if (state.tab === 'pre-token') shell.appendChild(boardTable());
    else if (state.tab === 'live') shell.appendChild(liveTable());
    else if (state.tab === 'unpriced') shell.appendChild(unpricedTable());
    else shell.appendChild(notRankableTable());
    if (state.tab === 'pre-token') { shell.appendChild(modelPanel()); shell.appendChild(farmPanel()); }
    shell.appendChild(el('footer', null,
      el('p', { text: 'Source: DefiLlama protocol index, fetched ' + DATA.source + '. Snapshot date ' + DATA.as_of + '. Implied value is this entry\'s own claim, never one make.fun makes; a protocol is said to record no token, never that it has none.' })
    ));
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
