// Shared by the page, service worker and Node sync command. No DOM or storage access.
function check(ok) {
  if (!ok) throw new Error('目录数据不完整或格式异常');
}

const text = (value) => typeof value === 'string' && value.trim().length > 0;
const amount = (value) => Number.isFinite(value) && value >= 0;
const list = (value) => Array.isArray(value) && value.length > 0;

export function validate(c) {
  check(text(c?.updatedAt) && Number.isFinite(Date.parse(c.updatedAt)));
  check(list(c.groups) && c.groups.every(text) && list(c.models));
  const groups = new Set(c.groups);
  const names = new Set();
  check(groups.size === c.groups.length);
  for (const m of c.models) {
    check(text(m?.name) && !names.has(m.name) && text(m.vendor) && list(m.rows));
    names.add(m.name);
    check(typeof m.dynamic === 'boolean' && typeof m.perCall === 'boolean');
    check(m.perSecond === undefined || typeof m.perSecond === 'boolean');
    check(!m.perSecond || m.perCall);
    const seen = new Set();
    for (const r of m.rows) {
      check(groups.has(r?.group) && !seen.has(r.group));
      seen.add(r.group);
      check(amount(r.ratio) && amount(r.input));
      check(m.perCall ? r.output === null : amount(r.output));
      check([r.read, r.write].every((x) => x === null || amount(x)));
    }
  }
  return c;
}

const vendors = [
  [/seedance|seed-audio|seed-tts|seadanco/i, '字节跳动'],
  [/happywan|\bwan[-\d]|qwen/i, '阿里巴巴'],
  [/kling/i, '快手'],
  [/mimo/i, '小米'],
  [/\bhy\d/i, '腾讯'],
  [/grok/i, 'xAI'],
  [/codex|gpt/i, 'OpenAI'],
  [/minimax/i, 'MiniMax'],
  [/deepseek/i, 'DeepSeek'],
  [/gemini/i, 'Google'],
  [/claude/i, 'Anthropic'],
  [/kimi/i, 'Moonshot'],
  [/glm/i, '智谱'],
];

function multiply(...values) {
  check(values.every(amount));
  return Number(values.reduce((a, b) => a * b, 1).toPrecision(14));
}

// Only read literal coefficients. Never execute upstream expressions.
function reference(expr) {
  if (!expr) return null;
  const fixed = /^tier\("base",\s*fixed\(([0-9.]+)\)\)$/.exec(expr);
  if (fixed) return { fixed: Number(fixed[1]), label: '固定费用' };
  const tiers = [...expr.matchAll(/tier\("([\w]+)",\s*([^()]+)\)/g)];
  const tier = tiers.find((t) => t[1] === 'off_peak') ?? tiers[0];
  if (!tier) return null;
  const values = new Map();
  for (const part of tier[2].split('+')) {
    const term = /^(\w+)\s*\*\s*(\d+(?:\.\d+)?)$/.exec(part.trim());
    if (!term || values.has(term[1])) return null;
    values.set(term[1], Number(term[2]));
  }
  if (!values.has('p') || !values.has('c')) return null;
  const limit = /^len\s*(<=?)\s*(\d+)/.exec(expr);
  const label =
    tier[1] === 'off_peak'
      ? '非高峰档，高峰时段另计'
      : limit
        ? `基础档，长度 ${limit[1]} ${limit[2]} tokens`
        : '基础档';
  return { values, label };
}

export function normalize(pricing, status) {
  check(pricing?.success === true && status?.success === true && list(pricing.data));
  const rate = status.data?.price;
  check(amount(rate) && rate > 0);
  const ratios = pricing.group_ratio;
  check(ratios && typeof ratios === 'object' && !Array.isArray(ratios));
  const groups = Object.keys(ratios).sort();
  const byId = new Map((pricing.vendors ?? []).map((v) => [v.id, v.name]));
  const models = pricing.data.map((m) => {
    check([0, 1].includes(m.quota_type) && list(m.enable_groups));
    const name = m.model_name;
    const vendor = byId.get(m.vendor_id) || vendors.find(([re]) => re.test(name))?.[1] || '其他';
    const dynamic = m.billing_mode === 'tiered_expr';
    const ref = dynamic && reference(m.billing_expr);
    const perCall = m.quota_type === 1 || ref?.fixed != null;
    const perSecond = m.billing_price_unit === 'second';
    const rows = [...new Set(m.enable_groups)].sort().map((group) => {
      check(Object.hasOwn(ratios, group));
      const ratio = ratios[group];
      if (ref?.values && !perCall) {
        const price = (k) => (ref.values.has(k) ? multiply(ref.values.get(k), ratio, rate) : null);
        return { group, ratio, input: price('p'), output: price('c'), read: price('cr'), write: price('cc') };
      }
      const input = perCall
        ? multiply(ref?.fixed ?? m.model_price, ratio, rate)
        : multiply(m.model_ratio, 2, ratio, rate);
      const output = perCall ? null : multiply(input, m.completion_ratio);
      const cache = (value) => (perCall || value == null ? null : multiply(input, value));
      return { group, ratio, input, output, read: cache(m.cache_ratio), write: cache(m.create_cache_ratio) };
    });
    return {
      name,
      vendor,
      dynamic,
      perCall,
      perSecond,
      rows,
      reference: dynamic ? (ref?.label ?? '普通倍率估算，未识别具体档位') : '',
    };
  });
  // The upstream order varies even when pricing has not changed.
  models.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return validate({ updatedAt: new Date().toISOString(), groups, models });
}

export async function fetchCatalog(base) {
  async function get(path) {
    const res = await fetch(new URL(path, base), {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: AbortSignal.timeout(typeof window === 'undefined' ? 30000 : 6500),
    });
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    return res.json();
  }
  const [pricing, status] = await Promise.all([get('/api/pricing'), get('/api/status')]);
  return normalize(pricing, status);
}
