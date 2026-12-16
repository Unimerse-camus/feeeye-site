const SITE_URL = 'https://feeeye.com';
const BOT_USERNAME = 'FeeEyeOfficialBot';
const ADD_TO_GROUP_URL = `https://t.me/${BOT_USERNAME}?startgroup=true`;
const DISCLAIMER = '\n\n⚠️ <i>Not financial advice. Always verify live fees and contract risks before transacting.</i>';

const USDT_FEES = [
  { exchange: 'Binance', sol: 0.01, arb: 0.10, base: 0.10, trc20: 1.50, erc20: 0.60 },
  { exchange: 'Bybit', sol: 0.01, arb: 0.10, base: 0.10, trc20: 1.00, erc20: 4.00 },
  { exchange: 'OKX', sol: 0.40, arb: 0.0023, base: 0.10, trc20: 1.50, erc20: 0.13 },
  { exchange: 'Bitget', sol: 1.00, arb: 0.15, base: 0.15, trc20: 1.50, erc20: 2.00 },
  { exchange: 'KuCoin', sol: 1.50, arb: 1.00, base: 0.60, trc20: 1.99, erc20: 5.50 },
  { exchange: 'Kraken', sol: 0.69, arb: 1.00, base: null, trc20: 1.00, erc20: 0.47 },
  { exchange: 'Coinbase', sol: null, arb: null, base: null, trc20: null, erc20: null, varies: true },
];

const SPOT_TAKER_FEES = [
  { exchange: 'Binance', rate: 0.001, label: '0.10%' },
  { exchange: 'Bybit', rate: 0.001, label: '0.10%' },
  { exchange: 'OKX', rate: 0.001, label: '0.10%' },
  { exchange: 'Bitget', rate: 0.001, label: '0.10%' },
  { exchange: 'KuCoin', rate: 0.001, label: '0.10%' },
  { exchange: 'Kraken', rate: 0.008, label: '0.80%' },
  { exchange: 'Coinbase', rate: 0.009, label: '0.90% (US) / 0.50% (EU/UK)' },
];

const EXCHANGE_PROFILES = {
  binance: {
    slug: 'binance',
    name: 'Binance',
    spot: '0.10% / 0.10%',
    deposits: 'Bank (SEPA/FPS), Card, P2P',
    cheapestUsdt: 'BEP20 / SOL (~$0.01)',
    por: 'Monthly Merkle-tree PoR',
  },
  okx: {
    slug: 'okx',
    name: 'OKX',
    spot: '0.08% / 0.10%',
    deposits: 'Bank (SEPA), Card, P2P',
    cheapestUsdt: 'Arbitrum (~$0.0023)',
    por: 'Monthly zk-STARK PoR',
  },
  bybit: {
    slug: 'bybit',
    name: 'Bybit',
    spot: '0.10% / 0.10%',
    deposits: 'Bank, Card, P2P',
    cheapestUsdt: 'SOL (~$0.01)',
    por: 'Periodic Merkle-tree PoR',
  },
  bitget: {
    slug: 'bitget',
    name: 'Bitget',
    spot: '0.10% / 0.10%',
    deposits: 'Bank, Card, P2P',
    cheapestUsdt: 'BEP20 (~$0.01)',
    por: 'Monthly Merkle-tree PoR',
  },
  kucoin: {
    slug: 'kucoin',
    name: 'KuCoin',
    spot: '0.10% / 0.10%',
    deposits: 'Bank (SEPA), Card, P2P',
    cheapestUsdt: 'PLASMA (~$0.40) / Base (~$0.60)',
    por: 'Monthly PoR (Mazars/Hacken)',
  },
  kraken: {
    slug: 'kraken',
    name: 'Kraken',
    spot: '0.25% / 0.40% (Pro) · 0.80% instant',
    deposits: 'Bank (ACH/SEPA/FPS), Card',
    cheapestUsdt: 'ERC20 (~$0.47)',
    por: 'Bi-annual PoR',
  },
  coinbase: {
    slug: 'coinbase',
    name: 'Coinbase',
    spot: 'US 0.50%/0.90% · EU/UK 0.25%/0.50%',
    deposits: 'Bank (ACH/SEPA/FPS), Card, PayPal',
    cheapestUsdt: 'Dynamic (varies by network)',
    por: 'Publicly audited (NASDAQ: COIN)',
  },
};

const EXCHANGE_ALIASES = {
  bn: 'binance',
  binance: 'binance',
  ok: 'okx',
  okx: 'okx',
  bybit: 'bybit',
  bg: 'bitget',
  bitget: 'bitget',
  kc: 'kucoin',
  kucoin: 'kucoin',
  kraken: 'kraken',
  cb: 'coinbase',
  coinbase: 'coinbase',
};

const EVM_CHAINS = {
  eth: { id: '1', name: 'Ethereum' },
  ethereum: { id: '1', name: 'Ethereum' },
  bsc: { id: '56', name: 'BNB Chain' },
  bnb: { id: '56', name: 'BNB Chain' },
  base: { id: '8453', name: 'Base' },
  arb: { id: '42161', name: 'Arbitrum' },
  arbitrum: { id: '42161', name: 'Arbitrum' },
};

const EVM_ADDR_RE = /^0x[a-fA-F0-9]{40}$/;
const SOL_ADDR_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function looksLikeContractInput(text) {
  const parts = (text || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return EVM_ADDR_RE.test(parts[0]) || SOL_ADDR_RE.test(parts[0]);
  }
  if (parts.length === 2 && EVM_CHAINS[parts[0].toLowerCase()]) {
    return EVM_ADDR_RE.test(parts[1]);
  }
  return false;
}

async function sendTelegramMessage(token, chatId, text, replyMarkup = null, replyToMessageId = null) {
  const payload = {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  };
  if (replyMarkup) {
    payload.reply_markup = replyMarkup;
  }
  if (replyToMessageId) {
    payload.reply_to_message_id = replyToMessageId;
    payload.allow_sending_without_reply = true;
  }
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Telegram sendMessage failed (${res.status}): ${body}`);
  }
  return res.json();
}

async function answerInlineQuery(token, inlineQueryId, results) {
  const res = await fetch(`https://api.telegram.org/bot${token}/answerInlineQuery`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      inline_query_id: inlineQueryId,
      results,
      cache_time: 30,
      is_personal: false,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Telegram answerInlineQuery failed (${res.status}): ${body}`);
  }
  return res.json();
}

function makeInlineArticle(id, title, description, response) {
  const item = {
    type: 'article',
    id,
    title,
    description,
    input_message_content: {
      message_text: response.text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    },
  };
  if (response.replyMarkup) {
    item.reply_markup = response.replyMarkup;
  }
  return item;
}

function handleStartOrHelp() {
  const text = [
    '<b>FeeEye Crypto Fee & Risk Bot</b>',
    'Instant exchange fee comparison, live USDT withdrawal checks, and EVM/Solana token security scans.',
    '',
    '<b>Commands:</b>',
    '• <code>/usdt [network]</code> — Compare USDT withdrawal fees (sol, arb, base, trc20, erc20)',
    '• <code>/compare &lt;ex1&gt; &lt;ex2&gt;</code> — Compare 2 exchanges side by side (e.g. <code>/compare kucoin okx</code>)',
    '• <code>/cost [amount]</code> — Calculate spot taker fees across 7 exchanges (default: 1000 USDT)',
    '• <code>/check &lt;contract&gt;</code> — Scan EVM (<code>0x...</code>, optional <code>bsc</code>/<code>base</code>/<code>arb</code>) or Solana tokens',
    '• <code>/fear</code> — Live Crypto Fear & Greed Index',
    '',
    '<b>Quick tips:</b>',
    '• In DM, paste any <code>0x...</code> or Solana contract address directly to scan without typing <code>/check</code>.',
    `• In any chat or group, type <code>@${BOT_USERNAME} usdt</code> or <code>@${BOT_USERNAME} kucoin okx</code> (Inline Mode).`,
    '',
    `More tools: <a href="${SITE_URL}">${SITE_URL}</a>`,
  ].join('\n') + DISCLAIMER;

  const replyMarkup = {
    inline_keyboard: [
      [{ text: '➕ Add FeeEye to Your Group', url: ADD_TO_GROUP_URL }],
      [
        { text: 'FeeEye Home', url: SITE_URL },
        { text: 'USDT Withdrawal Fees', url: `${SITE_URL}/tools/usdt-withdrawal-fees` },
      ],
      [
        { text: '14-Dim Comparator', url: `${SITE_URL}/tools/exchange-comparator` },
        { text: 'Token Security Checker', url: `${SITE_URL}/tools/token-security-checker` },
      ],
    ],
  };

  return { text, replyMarkup };
}

function handleCompare(arg) {
  const parts = (arg || '')
    .trim()
    .toLowerCase()
    .replace(/\bvs\b/g, ' ')
    .split(/[\s,/]+/)
    .filter(Boolean);

  const aKey = EXCHANGE_ALIASES[parts[0]];
  const bKey = EXCHANGE_ALIASES[parts[1]];

  if (!aKey || !bKey || aKey === bKey) {
    return {
      text: [
        '<b>Compare 2 Exchanges Side by Side</b>',
        'Usage: <code>/compare kucoin okx</code>',
        '',
        '<b>Supported exchanges:</b>',
        '<code>binance</code>, <code>okx</code>, <code>kucoin</code>, <code>coinbase</code>, <code>kraken</code>, <code>bybit</code>, <code>bitget</code>',
        '',
        '<b>Popular examples:</b>',
        '• <code>/compare kucoin okx</code>',
        '• <code>/compare coinbase kucoin</code>',
        '• <code>/compare binance okx</code>',
      ].join('\n') + DISCLAIMER,
      replyMarkup: {
        inline_keyboard: [
          [{ text: 'Open 14-Dimension Comparator', url: `${SITE_URL}/tools/exchange-comparator` }],
          [{ text: '➕ Add FeeEye to Group', url: ADD_TO_GROUP_URL }],
        ],
      },
    };
  }

  const exA = EXCHANGE_PROFILES[aKey];
  const exB = EXCHANGE_PROFILES[bKey];
  const [first, second] = [exA.slug, exB.slug].sort();
  const compareUrl = `${SITE_URL}/compare/${first}-vs-${second}`;

  const text = [
    `<b>${exA.name} vs ${exB.name} — Quick Comparison</b>`,
    '',
    `<b>1. Spot Maker / Taker</b>`,
    `• ${exA.name}: ${exA.spot}`,
    `• ${exB.name}: ${exB.spot}`,
    '',
    `<b>2. Cheapest USDT Withdrawal</b>`,
    `• ${exA.name}: ${exA.cheapestUsdt}`,
    `• ${exB.name}: ${exB.cheapestUsdt}`,
    '',
    `<b>3. Deposit Methods</b>`,
    `• ${exA.name}: ${exA.deposits}`,
    `• ${exB.name}: ${exB.deposits}`,
    '',
    `<b>4. Proof of Reserves / Audit</b>`,
    `• ${exA.name}: ${exA.por}`,
    `• ${exB.name}: ${exB.por}`,
    '',
    `Full side-by-side page: <a href="${compareUrl}">${compareUrl}</a>`,
  ].join('\n') + DISCLAIMER;

  const replyMarkup = {
    inline_keyboard: [
      [{ text: `Full ${exA.name} vs ${exB.name} Guide`, url: compareUrl }],
      [
        { text: '14-Dim Comparator', url: `${SITE_URL}/tools/exchange-comparator` },
        { text: '➕ Add to Group', url: ADD_TO_GROUP_URL },
      ],
    ],
  };

  return { text, replyMarkup };
}

function handleUsdt(arg) {
  const rawNet = (arg || '').trim().toLowerCase();
  const netMap = {
    sol: 'sol',
    solana: 'sol',
    arb: 'arb',
    arbitrum: 'arb',
    base: 'base',
    trc: 'trc20',
    trc20: 'trc20',
    tron: 'trc20',
    erc: 'erc20',
    erc20: 'erc20',
    eth: 'erc20',
  };
  const sortKey = netMap[rawNet] || null;
  const rows = [...USDT_FEES];

  if (sortKey) {
    rows.sort((a, b) => {
      const va = a[sortKey] === null ? Infinity : a[sortKey];
      const vb = b[sortKey] === null ? Infinity : b[sortKey];
      return va - vb;
    });
  }

  const fmt = (v) => (v === null ? '—' : `$${(v < 0.01 ? v.toFixed(4) : v.toFixed(2))}`);
  const header = sortKey
    ? `<b>USDT Withdrawal Fees (Sorted by ${sortKey.toUpperCase()})</b>`
    : '<b>USDT Withdrawal Fees Across 7 Exchanges</b>';

  const lines = rows.map((r) => {
    if (sortKey) {
      return `• <b>${r.exchange}</b>: ${r.varies ? 'Varies' : fmt(r[sortKey])} (${sortKey.toUpperCase()})`;
    }
    if (r.varies) return `• <b>${r.exchange}</b>: Varies (dynamic)`;
    return `• <b>${r.exchange}</b>: SOL ${fmt(r.sol)} | ARB ${fmt(r.arb)} | Base ${fmt(r.base)} | TRC20 ${fmt(r.trc20)} | ERC20 ${fmt(r.erc20)}`;
  });

  const text = [
    header,
    ...lines,
    '',
    'Tip: Use <code>/usdt sol</code>, <code>/usdt arb</code>, <code>/usdt base</code>, <code>/usdt trc20</code>, or <code>/usdt erc20</code> to sort.',
    `Live matrix: <a href="${SITE_URL}/tools/usdt-withdrawal-fees">${SITE_URL}/tools/usdt-withdrawal-fees</a>`,
    'Live fees fluctuate with network congestion — verify on the withdrawal page.',
  ].join('\n') + DISCLAIMER;

  const replyMarkup = {
    inline_keyboard: [
      [
        { text: 'Open USDT Matrix', url: `${SITE_URL}/tools/usdt-withdrawal-fees` },
        { text: '➕ Add to Group', url: ADD_TO_GROUP_URL },
      ],
    ],
  };

  return { text, replyMarkup };
}

function handleCost(arg) {
  const parsed = arg ? Number(arg.replace(/[,$]/g, '').trim()) : 1000;
  const amount = Number.isFinite(parsed) && parsed > 0 ? parsed : 1000;

  const lines = SPOT_TAKER_FEES.map((item) => {
    const fee = amount * item.rate;
    return `• <b>${item.exchange}</b> (${item.label}): <b>$${fee.toFixed(2)}</b>`;
  });

  const text = [
    `<b>Spot Taker Fee Estimate for $${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })} USDT</b>`,
    ...lines,
    '',
    'Base entry tiers shown (before VIP or maker discounts).',
    `Full calculator: <a href="${SITE_URL}/tools/total-cost-calculator">${SITE_URL}/tools/total-cost-calculator</a>`,
  ].join('\n') + DISCLAIMER;

  const replyMarkup = {
    inline_keyboard: [
      [
        { text: 'Total Cost Calculator', url: `${SITE_URL}/tools/total-cost-calculator` },
        { text: '➕ Add to Group', url: ADD_TO_GROUP_URL },
      ],
    ],
  };

  return { text, replyMarkup };
}

async function handleCheck(args) {
  const tokens = args.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return {
      text: [
        '<b>Token Security Checker</b>',
        'Usage:',
        '• <code>/check 0x...</code> (Ethereum default)',
        '• <code>/check bsc 0x...</code> | <code>/check base 0x...</code> | <code>/check arb 0x...</code>',
        '• <code>/check &lt;Solana_Mint_Address&gt;</code>',
        '',
        `Web tool: <a href="${SITE_URL}/tools/token-security-checker">${SITE_URL}/tools/token-security-checker</a>`,
      ].join('\n') + DISCLAIMER,
      replyMarkup: {
        inline_keyboard: [
          [
            { text: 'Open Security Checker', url: `${SITE_URL}/tools/token-security-checker` },
            { text: '➕ Add to Group', url: ADD_TO_GROUP_URL },
          ],
        ],
      },
    };
  }

  let chainKey = 'eth';
  let address = tokens[0];
  if (tokens.length >= 2 && EVM_CHAINS[tokens[0].toLowerCase()]) {
    chainKey = tokens[0].toLowerCase();
    address = tokens[1];
  }

  const isEvm = EVM_ADDR_RE.test(address);
  const isSolana = SOL_ADDR_RE.test(address);

  const replyMarkup = {
    inline_keyboard: [
      [
        { text: 'Deep Scan on FeeEye', url: `${SITE_URL}/tools/token-security-checker` },
        { text: '➕ Add to Group', url: ADD_TO_GROUP_URL },
      ],
    ],
  };

  if (isEvm) {
    const chain = EVM_CHAINS[chainKey] || EVM_CHAINS.eth;
    const lowerAddr = address.toLowerCase();

    // 1. Primary: GoPlus public security API
    let info = null;
    try {
      const gpUrl = `https://api.gopluslabs.io/api/v1/token_security/${chain.id}?contract_addresses=${lowerAddr}`;
      const gpRes = await fetch(gpUrl, { headers: { accept: 'application/json', 'user-agent': 'FeeEyeBot/1.0' } });
      if (gpRes.ok) {
        const gpData = await gpRes.json();
        const resObj = gpData?.result;
        if (resObj && typeof resObj === 'object') {
          info = resObj[lowerAddr] || Object.values(resObj)[0] || null;
        }
      }
    } catch (_) {
      info = null;
    }

    if (info && Object.keys(info).length > 0) {
      const flag = (v) => (v === '1' ? '🔴 YES' : v === '0' ? '🟢 NO' : '⚪ Unknown');
      const pct = (v) => (v !== undefined && v !== '' ? `${(Number(v) * 100).toFixed(2)}%` : 'N/A');

      const text = [
        `<b>EVM Token Security (${chain.name})</b>`,
        `Token: <b>${escapeHtml(info.token_name || 'Unknown')}</b> (${escapeHtml(info.token_symbol || '?')})`,
        `Contract: <code>${escapeHtml(address)}</code>`,
        '',
        `• Honeypot: ${flag(info.is_honeypot)}`,
        `• Buy / Sell Tax: <b>${pct(info.buy_tax)}</b> / <b>${pct(info.sell_tax)}</b>`,
        `• Mintable: ${flag(info.is_mintable)}`,
        `• Blacklist / Freeze: ${flag(info.is_blacklisted)}`,
        '',
        `Web scanner: <a href="${SITE_URL}/tools/token-security-checker">${SITE_URL}/tools/token-security-checker</a>`,
      ].join('\n') + DISCLAIMER;

      return { text, replyMarkup };
    }

    // 2. Fallback: Honeypot.is v2 API (resilient when GoPlus rate-limits Cloudflare edge IPs)
    try {
      const hpUrl = `https://api.honeypot.is/v2/IsHoneypot?address=${encodeURIComponent(address)}&chainID=${chain.id}`;
      const hpRes = await fetch(hpUrl, { headers: { accept: 'application/json', 'user-agent': 'FeeEyeBot/1.0' } });
      if (hpRes.ok) {
        const hp = await hpRes.json();
        const tok = hp?.token || {};
        const sim = hp?.simulationResult || {};
        const hpFlag = hp?.honeypotResult?.isHoneypot;
        const risk = hp?.summary?.risk || 'unknown';
        const openSrc = hp?.contractCode?.openSource;
        const isProxy = hp?.contractCode?.isProxy;
        const fmtTax = (v) => (typeof v === 'number' && Number.isFinite(v) ? `${v.toFixed(2)}%` : 'N/A');
        const hpBadge = hpFlag === true ? '🔴 YES' : hpFlag === false ? '🟢 NO' : '⚪ Unknown';
        const openBadge = openSrc === true ? '🟢 Verified' : openSrc === false ? '🔴 Unverified' : '⚪ Unknown';
        const proxyBadge = isProxy === true ? '🟡 YES' : isProxy === false ? '🟢 NO' : '⚪ Unknown';

        const text = [
          `<b>EVM Token Security (${chain.name} · Honeypot.is)</b>`,
          `Token: <b>${escapeHtml(tok.name || 'Unknown')}</b> (${escapeHtml(tok.symbol || '?')})`,
          `Contract: <code>${escapeHtml(address)}</code>`,
          `Risk Level: <b>${escapeHtml(String(risk).toUpperCase())}</b>`,
          '',
          `• Honeypot: ${hpBadge}`,
          `• Buy / Sell Tax: <b>${fmtTax(sim.buyTax)}</b> / <b>${fmtTax(sim.sellTax)}</b>`,
          `• Open Source: ${openBadge}`,
          `• Proxy Contract: ${proxyBadge}`,
          '',
          `Full GoPlus deep scan: <a href="${SITE_URL}/tools/token-security-checker">${SITE_URL}/tools/token-security-checker</a>`,
        ].join('\n') + DISCLAIMER;

        return { text, replyMarkup };
      }
    } catch (_) {
      // fall through
    }

    return {
      text: `No security record returned right now for <code>${escapeHtml(address)}</code> on <b>${chain.name}</b> (API may be rate-limited). Try the browser-side scanner directly: <a href="${SITE_URL}/tools/token-security-checker">${SITE_URL}/tools/token-security-checker</a>` + DISCLAIMER,
      replyMarkup,
    };
  }

  if (isSolana) {
    const url = `https://api.rugcheck.xyz/v1/tokens/${address}/report/summary`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`RugCheck HTTP ${res.status}`);
    const info = await res.json();

    const risks = Array.isArray(info.risks) ? info.risks : [];
    const riskNames = risks.map((r) => `${r.name || 'Risk'} (${r.level || 'info'})`);
    const hasMint = risks.some((r) => /mint/i.test(r.name || ''));
    const hasFreeze = risks.some((r) => /freeze/i.test(r.name || ''));

    const text = [
      '<b>Solana Token Security (RugCheck)</b>',
      `Mint: <code>${escapeHtml(address)}</code>`,
      `Risk Score: <b>${info.score ?? 'N/A'}</b>`,
      '',
      `• Mint Authority Risk: ${hasMint ? '🔴 Detected' : '🟢 Clear / Not Flagged'}`,
      `• Freeze Authority Risk: ${hasFreeze ? '🔴 Detected' : '🟢 Clear / Not Flagged'}`,
      `• Flags (${risks.length}): ${riskNames.length ? escapeHtml(riskNames.slice(0, 5).join(', ')) : 'None'}`,
      '',
      `Web scanner: <a href="${SITE_URL}/tools/token-security-checker">${SITE_URL}/tools/token-security-checker</a>`,
    ].join('\n') + DISCLAIMER;

    return { text, replyMarkup };
  }

  return {
    text: 'Invalid contract address. Provide an EVM <code>0x...</code> address or a valid Solana mint address.' + DISCLAIMER,
    replyMarkup,
  };
}

async function handleFear() {
  const res = await fetch('https://api.alternative.me/fng/?limit=2');
  if (!res.ok) throw new Error(`Alternative.me HTTP ${res.status}`);
  const payload = await res.json();
  const today = payload?.data?.[0];
  const yesterday = payload?.data?.[1];
  if (!today) throw new Error('Missing Fear & Greed data');

  const val = Number(today.value);
  const emoji = val <= 25 ? '😱' : val <= 45 ? '😨' : val <= 55 ? '😐' : val <= 75 ? '😏' : '🤑';
  const prevLine = yesterday ? `Yesterday: <b>${yesterday.value}</b> (${escapeHtml(yesterday.value_classification)})` : '';

  const text = [
    `${emoji} <b>Crypto Fear &amp; Greed Index</b>`,
    `Today: <b>${escapeHtml(today.value)} / 100</b> — <b>${escapeHtml(today.value_classification)}</b>`,
    prevLine,
    '',
    `Compare trading fees: <a href="${SITE_URL}">${SITE_URL}</a>`,
  ]
    .filter(Boolean)
    .join('\n') + DISCLAIMER;

  const replyMarkup = {
    inline_keyboard: [
      [
        { text: 'Explore FeeEye Tools', url: SITE_URL },
        { text: '➕ Add to Group', url: ADD_TO_GROUP_URL },
      ],
    ],
  };

  return { text, replyMarkup };
}

async function handleInlineQuery(token, inlineQuery) {
  const q = (inlineQuery?.query || '').trim();
  const lower = q.toLowerCase();
  const results = [];

  if (!q) {
    results.push(
      makeInlineArticle('usdt-all', 'USDT Withdrawal Fees (7 Exchanges)', 'Compare SOL, ARB, Base, TRC20 & ERC20 fees', handleUsdt('')),
      makeInlineArticle('cmp-kc-okx', 'KuCoin vs OKX — Fee Comparison', 'Spot fees, cheapest USDT network & PoR', handleCompare('kucoin okx')),
      makeInlineArticle('cmp-cb-kc', 'Coinbase vs KuCoin — Fee Comparison', 'Spot fees, cheapest USDT network & PoR', handleCompare('coinbase kucoin')),
      makeInlineArticle('cost-1000', 'Spot Taker Fees for $1,000 USDT', 'Compare base entry taker fees across 7 exchanges', handleCost('1000')),
    );
  } else if (looksLikeContractInput(q) || lower.startsWith('check ')) {
    const checkArg = lower.startsWith('check ') ? q.slice(6).trim() : q;
    const resp = await handleCheck(checkArg);
    results.push(
      makeInlineArticle('check-token', `Token Security Scan: ${checkArg.slice(0, 20)}`, 'Honeypot, tax, mint & freeze-authority flags', resp),
    );
  } else if (lower.startsWith('usdt')) {
    const net = q.slice(4).trim();
    results.push(
      makeInlineArticle('usdt-q', `USDT Withdrawal Fees${net ? ` (${net.toUpperCase()})` : ''}`, 'Live comparison across 7 major exchanges', handleUsdt(net)),
    );
  } else if (lower.startsWith('cost')) {
    const amt = q.slice(4).trim() || '1000';
    results.push(
      makeInlineArticle('cost-q', `Spot Taker Fee Estimate ($${amt})`, 'Base entry taker fees across 7 exchanges', handleCost(amt)),
    );
  } else {
    const cmpArg = lower.startsWith('compare ') ? q.slice(8).trim() : q;
    const cmpResp = handleCompare(cmpArg);
    results.push(
      makeInlineArticle('cmp-q', `Compare: ${cmpArg}`, 'Side-by-side fees, USDT withdrawal & PoR', cmpResp),
      makeInlineArticle('usdt-fallback', 'USDT Withdrawal Fees (7 Exchanges)', 'Compare SOL, ARB, Base, TRC20 & ERC20 fees', handleUsdt('')),
    );
  }

  await answerInlineQuery(token, inlineQuery.id, results);
}

export async function onRequestPost(context) {
  const token = context?.env?.TELEGRAM_BOT_TOKEN;
  if (!token) {
    return jsonResponse({ ok: true, skipped: 'missing_token' });
  }

  const secret = context?.env?.TELEGRAM_WEBHOOK_SECRET;
  if (secret) {
    const headerSecret = context.request.headers.get('x-telegram-bot-api-secret-token');
    if (headerSecret !== secret) {
      return jsonResponse({ ok: false, error: 'unauthorized' }, 401);
    }
  }

  try {
    const update = await context.request.json();

    if (update?.inline_query) {
      await handleInlineQuery(token, update.inline_query);
      return jsonResponse({ ok: true, inline: true });
    }

    const msg = update?.message || update?.edited_message;
    const chatId = msg?.chat?.id;
    const rawText = (msg?.text || '').trim();
    const isGroup = msg?.chat?.type === 'group' || msg?.chat?.type === 'supergroup';

    if (!chatId || !rawText) {
      return jsonResponse({ ok: true, ignored: true });
    }

    // In private chats, pasting a raw EVM or Solana contract address auto-runs /check
    if (!rawText.startsWith('/')) {
      if (!isGroup && looksLikeContractInput(rawText)) {
        const response = await handleCheck(rawText);
        await sendTelegramMessage(token, chatId, response.text, response.replyMarkup);
        return jsonResponse({ ok: true, auto_check: true });
      }
      return jsonResponse({ ok: true, ignored: true });
    }

    const [rawCmd, ...rest] = rawText.split(/\s+/);
    const cmd = rawCmd.split('@')[0].toLowerCase();
    const argStr = rest.join(' ');

    let response = null;
    if (cmd === '/start' || cmd === '/help') {
      response = handleStartOrHelp();
    } else if (cmd === '/compare' || cmd === '/cmp') {
      response = handleCompare(argStr);
    } else if (cmd === '/usdt') {
      response = handleUsdt(argStr);
    } else if (cmd === '/cost') {
      response = handleCost(argStr);
    } else if (cmd === '/check') {
      response = await handleCheck(argStr);
    } else if (cmd === '/fear') {
      response = await handleFear();
    } else if (!isGroup) {
      response = handleStartOrHelp();
    }

    if (!response) {
      return jsonResponse({ ok: true, ignored_group_cmd: true });
    }

    await sendTelegramMessage(
      token,
      chatId,
      response.text,
      response.replyMarkup,
      isGroup ? msg.message_id : null,
    );
    return jsonResponse({ ok: true });
  } catch (err) {
    console.error('tg-webhook error:', err);
    return jsonResponse({ ok: true, error: err?.message || 'internal_error' });
  }
}
