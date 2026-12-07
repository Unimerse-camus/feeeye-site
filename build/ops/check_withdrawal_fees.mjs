#!/usr/bin/env node
/**
 * check_withdrawal_fees.mjs — 交易所 USDT 提币费率自动核验与安全写回脚本
 * =====================================================================
 * 从免认证公开接口拉取 Binance / OKX / Bitget / KuCoin 最新 USDT 提币费率，
 * 与 data/exchanges.js 中记录的快照逐条比对，输出 Markdown 报告与 JSON 摘要。
 * 传入 --apply 时，会对满足安全边界 (0 < live <= 50) 的漂移条目精准写回 data/exchanges.js。
 *
 * 用法：
 *   node build/ops/check_withdrawal_fees.mjs
 *   node build/ops/check_withdrawal_fees.mjs --apply --report-file fee-drift-report.md --write-json fee-drift-report.json
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '../..');
const exchangesPath = path.join(root, 'data', 'exchanges.js');

function parseArgs(argv) {
  const args = {
    reportFile: '',
    writeJson: '',
    failOnDrift: false,
    apply: false,
    threshold: 0.25,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--report-file' && argv[i + 1]) args.reportFile = argv[++i];
    else if (a === '--write-json' && argv[i + 1]) args.writeJson = argv[++i];
    else if (a === '--fail-on-drift') args.failOnDrift = true;
    else if (a === '--apply') args.apply = true;
    else if (a === '--threshold' && argv[i + 1]) args.threshold = Number(argv[++i]) || 0.25;
  }
  return args;
}

function loadRecordedExchanges() {
  const ctx = { window: {}, console };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(exchangesPath, 'utf8'), ctx, { filename: 'exchanges.js' });
  return ctx.window.EXCHANGES || {};
}

function normalizeNetwork(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const u = s.toUpperCase();
  if (/ARBITRUM|\bARB\b/.test(u)) return 'Arbitrum';
  if (/OPTIMISM|\bOP\b/.test(u)) return 'Optimism';
  if (/\bBASE\b/.test(u)) return 'Base';
  if (/POLYGON|\bMATIC\b|\bPOL\b/.test(u)) return 'Polygon';
  if (/TRC20|TRC-20|\bTRX\b|\bTRON\b/.test(u)) return 'TRC20';
  if (/BEP20|BEP-20|\bBSC\b|BNB SMART CHAIN/.test(u)) return 'BSC';
  if (/SOLANA|\bSOL\b/.test(u)) return 'SOL';
  if (/ERC20|ERC-20|ETHEREUM|\bETH\b/.test(u)) return 'ERC20';
  if (/\bTON\b|THE OPEN NETWORK/.test(u)) return 'TON';
  if (/\bNEAR\b/.test(u)) return 'NEAR';
  if (/PLASMA/.test(u)) return 'PLASMA';
  return null;
}

function roundFee(v) {
  if (v > 0 && v < 0.01) return Number(v.toFixed(4));
  return Number(v.toFixed(2));
}

function fmtFee(v) {
  if (v == null || !Number.isFinite(v)) return '—';
  return `${roundFee(v)} USDT`;
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function applyDriftsToExchangesFile(drifts, todayStr) {
  const eligible = drifts.filter(
    (d) => d.status === 'drift' && Number.isFinite(d.live) && d.live > 0 && d.live <= 50
  );
  if (eligible.length === 0) return [];

  let text = fs.readFileSync(exchangesPath, 'utf8');
  const applied = [];
  const byExchange = new Map();
  for (const d of eligible) {
    if (!byExchange.has(d.exchange)) byExchange.set(d.exchange, []);
    byExchange.get(d.exchange).push(d);
  }

  for (const [slug, items] of byExchange.entries()) {
    const slugMarker = `"slug": "${slug}"`;
    const startIdx = text.indexOf(slugMarker);
    if (startIdx === -1) continue;
    const nextIdx = text.indexOf('"slug": "', startIdx + slugMarker.length);
    const endIdx = nextIdx === -1 ? text.length : nextIdx;

    let block = text.slice(startIdx, endIdx);
    let blockChanged = false;

    for (const d of items) {
      const nextVal = roundFee(d.live);
      const netRe = new RegExp(
        `("${escapeRegExp(d.network)}"\\s*:\\s*\\{\\s*"amount"\\s*:\\s*)(-?[0-9]+(?:\\.[0-9]+)?)(\\s*,\\s*"model"\\s*:\\s*"[^"]+"\\s*\\})`
      );
      if (netRe.test(block)) {
        block = block.replace(netRe, `$1${nextVal}$3`);
        blockChanged = true;
        applied.push({ exchange: slug, network: d.network, from: d.recorded, to: nextVal });
      }
    }

    if (blockChanged) {
      block = block.replace(/("last_updated"\s*:\s*")[^"]+(")/, `$1${todayStr}$2`);
      text = text.slice(0, startIdx) + block + text.slice(endIdx);
    }
  }

  if (applied.length > 0) {
    fs.writeFileSync(exchangesPath, text, 'utf8');
  }
  return applied;
}

async function fetchJson(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; FeeEyeFeeMonitor/1.0; +https://feeeye.com)',
        'Accept': 'application/json',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchKuCoin() {
  const url = 'https://api.kucoin.com/api/v3/currencies/USDT';
  const json = await fetchJson(url);
  const chains = json?.data?.chains || [];
  const fees = {};
  for (const ch of chains) {
    if (ch.isWithdrawEnabled === false) continue;
    const net = normalizeNetwork(ch.chainName || ch.chainId);
    const fee = Number(ch.withdrawalMinFee);
    if (net && Number.isFinite(fee)) {
      fees[net] = fees[net] == null ? fee : Math.min(fees[net], fee);
    }
  }
  return { exchange: 'kucoin', source: url, fees };
}

async function fetchBitget() {
  const url = 'https://api.bitget.com/api/v2/spot/public/coins?coin=USDT';
  const json = await fetchJson(url);
  const item = Array.isArray(json?.data) ? json.data.find((x) => String(x.coin).toUpperCase() === 'USDT') : null;
  const chains = item?.chains || [];
  const fees = {};
  for (const ch of chains) {
    if (String(ch.withdrawable).toLowerCase() === 'false') continue;
    const net = normalizeNetwork(ch.chain);
    const fee = Number(ch.withdrawFee);
    if (net && Number.isFinite(fee)) {
      fees[net] = fees[net] == null ? fee : Math.min(fees[net], fee);
    }
  }
  return { exchange: 'bitget', source: url, fees };
}

async function fetchBinance() {
  const url = 'https://www.binance.com/bapi/capital/v1/public/capital/getNetworkCoinAll';
  const json = await fetchJson(url);
  const list = Array.isArray(json?.data) ? json.data : [];
  const usdt = list.find((x) => String(x.coin).toUpperCase() === 'USDT');
  const networks = usdt?.networkList || [];
  const fees = {};
  for (const n of networks) {
    if (n.withdrawEnable === false) continue;
    const net = normalizeNetwork(n.network || n.name);
    const fee = Number(n.withdrawFee);
    if (net && Number.isFinite(fee)) {
      fees[net] = fees[net] == null ? fee : Math.min(fees[net], fee);
    }
  }
  return { exchange: 'binance', source: url, fees };
}

async function fetchOkx() {
  const url = 'https://www.okx.com/v2/asset/withdraw/fee-amount-infos';
  const json = await fetchJson(url);
  const rawList = Array.isArray(json?.data) ? json.data : (Array.isArray(json?.data?.list) ? json.data.list : []);
  const fees = {};
  for (const item of rawList) {
    const ccy = String(item.currency || item.ccy || item.currencyName || '').toUpperCase();
    if (ccy !== 'USDT') continue;
    const subChains = Array.isArray(item.chains) ? item.chains : [item];
    for (const ch of subChains) {
      if (ch.canWd === false || ch.withdrawEnable === false) continue;
      const net = normalizeNetwork(ch.chain || ch.network || ch.chainName);
      const fee = Number(ch.minFee ?? ch.fee ?? ch.withdrawFee);
      if (net && Number.isFinite(fee)) {
        fees[net] = fees[net] == null ? fee : Math.min(fees[net], fee);
      }
    }
  }
  return { exchange: 'okx', source: url, fees };
}

function isDrift(recorded, live, threshold) {
  if (recorded == null || live == null) return false;
  const absDiff = Math.abs(live - recorded);
  if (recorded >= 0.05 && live < 0.01) return true;
  if (absDiff < 0.005) return false;
  const base = Math.max(recorded, 0.0001);
  return absDiff / base >= threshold;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const recorded = loadRecordedExchanges();
  const checkedAt = new Date().toISOString();
  const todayStr = checkedAt.slice(0, 10);

  const fetchers = [fetchKuCoin, fetchBitget, fetchBinance, fetchOkx];
  const results = [];
  const drifts = [];
  const unreachable = [];

  for (const fn of fetchers) {
    try {
      const r = await fn();
      const count = Object.keys(r.fees).length;
      if (count === 0) {
        unreachable.push({ exchange: r.exchange, source: r.source, error: 'Returned 0 USDT networks (schema change or geo-block)' });
      } else {
        results.push(r);
      }
    } catch (err) {
      unreachable.push({ exchange: fn.name.replace(/^fetch/, '').toLowerCase(), source: '', error: err?.message || String(err) });
    }
  }

  const comparisons = [];
  for (const r of results) {
    const ex = recorded[r.exchange];
    const recFees = ex?.withdrawal_fees || {};
    const allNets = [...new Set([...Object.keys(recFees), ...Object.keys(r.fees)])].sort();
    for (const net of allNets) {
      const recAmt = recFees[net]?.amount ?? null;
      const liveAmt = r.fees[net] ?? null;
      if (recAmt == null && liveAmt == null) continue;
      let status = 'ok';
      if (recAmt != null && liveAmt == null) {
        status = 'missing_live';
      } else if (recAmt == null && liveAmt != null) {
        status = 'new_network';
      } else if (isDrift(recAmt, liveAmt, args.threshold)) {
        status = 'drift';
      }
      const row = { exchange: r.exchange, network: net, recorded: recAmt, live: liveAmt, status };
      comparisons.push(row);
      if (status === 'drift' || status === 'missing_live') {
        drifts.push(row);
      }
    }
  }

  const appliedUpdates = args.apply ? applyDriftsToExchangesFile(drifts, todayStr) : [];
  const appliedKeys = new Set(appliedUpdates.map((u) => `${u.exchange}:${u.network}`));
  const remainingDrifts = drifts.filter((d) => !appliedKeys.has(`${d.exchange}:${d.network}`));

  const lines = [
    `# FeeEye USDT Withdrawal Fee Drift Report`,
    ``,
    `- **Checked at**: \`${checkedAt}\``,
    `- **Exchanges verified via public API**: ${results.map((r) => r.exchange).join(', ') || 'none'}`,
    `- **Drift threshold**: >= ${Math.round(args.threshold * 100)}% (or >= 0.05 dropped below 0.01 USDT)`,
    `- **Actionable drifts found**: **${drifts.length}**`,
    `- **Auto-applied updates**: **${appliedUpdates.length}**`,
    ``,
  ];

  if (appliedUpdates.length > 0) {
    lines.push(`## Auto-Applied Updates to \`data/exchanges.js\``);
    lines.push(`| Exchange | Network | Previous | Updated Live API |`);
    lines.push(`| :--- | :--- | ---: | ---: |`);
    for (const u of appliedUpdates) {
      lines.push(`| ${u.exchange} | ${u.network} | ${fmtFee(u.from)} | ${fmtFee(u.to)} |`);
    }
    lines.push(``);
  }

  if (remainingDrifts.length > 0) {
    lines.push(`## Remaining Manual-Review Drifts`);
    lines.push(`| Exchange | Network | Recorded (\`data/exchanges.js\`) | Live Public API | Status |`);
    lines.push(`| :--- | :--- | ---: | ---: | :--- |`);
    for (const d of remainingDrifts) {
      lines.push(`| ${d.exchange} | ${d.network} | ${fmtFee(d.recorded)} | ${fmtFee(d.live)} | ${d.status} |`);
    }
    lines.push(``);
  }

  if (comparisons.length > 0) {
    lines.push(`## Full Verified Snapshot`);
    lines.push(`| Exchange | Network | Recorded | Live API | Status |`);
    lines.push(`| :--- | :--- | ---: | ---: | :--- |`);
    for (const c of comparisons) {
      lines.push(`| ${c.exchange} | ${c.network} | ${fmtFee(c.recorded)} | ${fmtFee(c.live)} | ${c.status} |`);
    }
    lines.push(``);
  }

  if (unreachable.length > 0) {
    lines.push(`## Unreachable / Manual-Check Endpoints`);
    for (const u of unreachable) {
      lines.push(`- **${u.exchange}**: ${u.error}`);
    }
    lines.push(``);
  }

  const md = lines.join('\n');
  console.log(md);

  if (args.reportFile) {
    fs.writeFileSync(args.reportFile, md, 'utf8');
  }
  if (args.writeJson) {
    fs.writeFileSync(
      args.writeJson,
      JSON.stringify(
        {
          checked_at: checkedAt,
          verified_exchanges: results.map((r) => r.exchange),
          drifts,
          applied_updates: appliedUpdates,
          remaining_drifts: remainingDrifts,
          unreachable,
          comparisons,
        },
        null,
        2
      ) + '\n',
      'utf8'
    );
  }

  if (args.failOnDrift && remainingDrifts.length > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[check_withdrawal_fees] Fatal error:', err);
  process.exit(1);
});
