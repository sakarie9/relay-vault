import { validate } from './catalog.js';
import { createVault } from './vault.js';
const $ = (s) => document.querySelector(s);
const paths = {
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  key: 'M15 15a6 6 0 1 0-6-6L2 16v6h5v-3h3v-3l1.6-1.6Q13 15 15 15 M16 8h.1',
  settings:
    'M10 2h4l.7 2.5 2.2 1.3 2.6-.6 2 3.6-1.9 2v2.5l1.9 2-2 3.5-2.6-.6-2.2 1.3L14 22h-4l-.7-2.5-2.2-1.3-2.6.6-2-3.5 1.9-2v-2.5l-1.9-2 2-3.6 2.6.6 2.2-1.3z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  moon: 'M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  star: 'm12 2 3.1 6.5 7 1-5.1 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5.1-5 7-1Z',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2',
  chevron: 'm6 9 6 6 6-6',
  sort: 'M8 20V4L4 8m12-4v16l4-4',
  plus: 'M12 4v16M4 12h16',
  x: 'M6 6l12 12M6 18 18 6',
  copy: 'M9 9h12v12H9z M15 6V3H3v12h3',
  eye: 'M2 12Q12 -4 22 12Q12 28 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  edit: 'm4 16 13-13 4 4-13 13-5 1zM14 6l4 4',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  check: 'm4 12 5 5L20 6',
  download: 'M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 17v4h16v-4',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3',
  calculator: 'M5 2h14v20H5zM9 6h6m-6 5h.1m5.9 0h.1M9 16h.1m5.9 0h.1',
};
function icon(n) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${Object.hasOwn(paths, n) ? paths[n] : ''}"/></svg>`;
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function read(k, d) {
  try {
    return JSON.parse(localStorage.getItem('zy.' + k)) ?? d;
  } catch {
    return d;
  }
}
function save(k, v) {
  try {
    localStorage.setItem('zy.' + k, JSON.stringify(v));
  } catch {
    toast('本地存储不可用，偏好未保存');
  }
}
let timer;
function toast(t) {
  clearTimeout(timer);
  $('#toast').textContent = t;
  timer = setTimeout(() => ($('#toast').textContent = ''), 3200);
}
let catalog = { models: [], groups: [] },
  page = 'home',
  limit = 40,
  expanded = new Set(),
  changes = new Map(),
  busy = false;
const prefs = Object.assign(
  { view: 'all', vendor: '', group: '', billing: '', sort: 'default', theme: 'auto' },
  read('prefs', {}),
);
const ratios = new Map();
const groupLabel = (g) => (ratios.has(g) ? `${g} · ${ratios.get(g)}×` : g);
const list = (k) => {
  const arr = read(k, []);
  return Array.isArray(arr) ? arr : [];
};
let favorites = new Set(list('stars')),
  recent = list('recent');
const vault = createVault({
  groups: () => catalog.groups,
  groupLabel,
  picker,
  toast,
  icon,
  changed: render,
  used(name) {
    recent = [name, ...recent.filter((n) => n !== name)].slice(0, 40);
    save('recent', recent);
    if (prefs.view === 'recent') results();
  },
});
const nav = { home: ['grid', '模型目录'], keys: ['key', '我的密钥'], settings: ['settings', '设置'] };
$('nav').innerHTML = Object.entries(nav)
  .map(([k, [i, t]]) => `<a href="#${k}">${icon(i)}${t}</a>`)
  .join('');
const dark = matchMedia('(prefers-color-scheme: dark)');
const themes = [
  ['auto', '跟随浏览器'],
  ['light', '浅色模式'],
  ['dark', '深色模式'],
];
function changeTheme(value) {
  prefs.theme = value;
  save('prefs', prefs);
  theme();
  if (page === 'settings') settings();
}
function theme() {
  const night = prefs.theme === 'dark' || (prefs.theme === 'auto' && dark.matches);
  document.documentElement.dataset.theme = night ? 'dark' : 'light';
  const control = picker('外观', themes, prefs.theme);
  control.insertAdjacentHTML('afterbegin', icon(night ? 'moon' : 'sun'));
  control.onchange = () => changeTheme(control.value);
  $('#tools').replaceChildren(control);
}
dark.onchange = theme;
theme();
$('.search').insertAdjacentHTML('afterbegin', icon('search'));
// Isometric illustration, all content local.
$('.heroArt').innerHTML = `<svg viewBox="0 0 440 180" fill="none"><defs>
<linearGradient id="glass" x2=".8" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#a69aff"/></linearGradient><linearGradient id="side"><stop stop-color="#b1abff"/><stop offset=".52" stop-color="#7764f7"/><stop offset="1" stop-color="#5042e1"/></linearGradient>
<linearGradient id="face" x2=".92" y2=".4"><stop stop-color="#b3acff"/><stop offset="1" stop-color="#6353f5"/></linearGradient>
<g id="tile"><path d="M-80 0v10q0 4 7 8l64 32q9 4 18 0l64-32q7-4 7-8V0" fill="url(#side)"/><path d="M-74 -6l65-32q9-4 18 0L74-6q12 6 0 12L9 38q-9 4-18 0L-74 6q-12-6 0-12" stroke="#fff"/></g>
<g id="cube"><path d="M0 0l18 9v20L0 20" fill="#a79fff"/><path d="M18 9L36 0v20l-18 9" fill="#7066ef"/><path d="M0 0l18-9L36 0 18 9" fill="url(#glass)"/></g></defs>
<g stroke="#a99af7" stroke-dasharray="4 4"><path d="M10 118l92-46 195 97 130-65M92 155L380 11M70 12l299 150"/></g>
<use href="#tile" transform="translate(234 114)" fill="url(#glass)" opacity=".65"/><use href="#tile" transform="translate(234 86)" fill="url(#glass)"/><use href="#tile" transform="translate(234 57)" fill="url(#face)"/>
<path fill="white" d="M199 54l32-16 12 6-32 16zm17 9l32-16 12 6-32 16zm17 9l32-16 7 4-32 16z"/>
<use href="#cube" transform="translate(100 89) scale(.85)"/><use href="#cube" transform="translate(344 50) scale(1.18)"/><use href="#cube" transform="translate(329 135) scale(.5)"/><use href="#cube" transform="translate(151 26) scale(.4)"/></svg>`;
const tabs = {
  all: ['grid', '全部模型'],
  stars: ['star', '收藏'],
  recent: ['clock', '最近使用'],
  owned: ['key', '有密钥'],
};
function picker(title, choices, selected, group = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'pick';
  button.setAttribute('aria-haspopup', 'dialog');
  button.innerHTML = `<span></span><small></small>${icon('chevron')}`;
  function display(value) {
    const label = choices.find(([v]) => v === value)?.[1] || choices[0][1];
    button.value = value;
    button.title = `${title}：${label}`;
    button.setAttribute('aria-label', button.title);
    button.querySelector('span').textContent = group && value ? value : label;
    button.querySelector('small').textContent = group && ratios.has(value) ? `${ratios.get(value)}×` : '';
  }
  display(selected);
  button.onclick = () => {
    const d = document.createElement('dialog');
    d.className = 'pick-menu';
    d.setAttribute('aria-label', title);
    d.innerHTML = `<div><strong>${esc(title)}</strong><button type="button" aria-label="关闭">${icon('x')}</button></div>
      ${choices.length > 9 ? '<input type="search" placeholder="搜索选项…" aria-label="搜索选项" autocomplete="off">' : ''}
      <section></section><p hidden>未找到匹配项</p>`;
    const panel = d.querySelector('section');
    const search = d.querySelector('input');
    for (const [value, label] of choices) {
      const row = document.createElement('button');
      row.type = 'button';
      row.setAttribute('aria-pressed', String(value === button.value));
      row.innerHTML = `<span>${esc(group && value ? value : label)}</span>${group && ratios.has(value) ? `<small>${ratios.get(value)}×</small>` : ''}${icon('check')}`;
      row.onclick = () => {
        d.close();
        if (!button.isConnected) return;
        display(value);
        button.dispatchEvent(new Event('change', { bubbles: true }));
      };
      panel.append(row);
    }
    if (search)
      search.oninput = () => {
        const text = search.value.trim().toLowerCase();
        for (const row of panel.children) row.hidden = !row.textContent.toLowerCase().includes(text);
        d.querySelector('p').hidden = !!panel.querySelector('button:not([hidden])');
      };
    d.querySelector('button').onclick = () => d.close();
    d.onclick = (e) => {
      if (e.target !== d) return;
      const box = d.getBoundingClientRect();
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
        d.close();
    };
    d.onkeydown = (e) => {
      if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
      e.preventDefault();
      const rows = [...panel.querySelectorAll('button:not([hidden])')];
      const i = rows.indexOf(document.activeElement);
      rows[i < 0 ? 0 : (i + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length]?.focus();
    };
    d.onclose = () => d.remove();
    document.body.append(d);
    d.showModal();
    const current = panel.querySelector('[aria-pressed=true]');
    if (!search) current?.focus();
    current?.scrollIntoView({ block: 'nearest' });
  };
  return button;
}
function filters() {
  const items = {
    vendor: [
      ['', '全部厂商'],
      ...[...new Set(catalog.models.map((m) => m.vendor))].sort().map((v) => [v, v]),
    ],
    group: [['', '全部分组'], ...catalog.groups.map((g) => [g, groupLabel(g)])],
    billing: [
      ['', '计费方式'],
      ['token', '按量'],
      ['call', '按次'],
      ['second', '按秒'],
      ['dynamic', '动态计价'],
    ],
    sort: [
      ['default', '默认排序'],
      ['input', '输入价 ↑'],
      ['output', '输出价 ↑'],
      ['read', '缓存读 ↑'],
      ['ratio', '倍率 ↑'],
      ['name', '名称 A-Z'],
    ],
  };
  $('.selects').replaceChildren(
    ...Object.entries(items).map(([k, a]) => {
      if (catalog.updatedAt && !a.some(([v]) => v === prefs[k])) prefs[k] = a[0][0];
      const control = picker(a[0][1], a, prefs[k], k === 'group');
      control.id = k;
      return control;
    }),
  );
}
$('.selects').onchange = (e) => {
  prefs[e.target.id] = e.target.value;
  update();
};
$('#query').oninput = () => {
  limit = 40;
  results();
};
$('#tabs').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) {
    prefs.view = b.dataset.tab;
    update();
  }
};
function update() {
  save('prefs', prefs);
  limit = 40;
  results();
}
const normalized = (s) => s.toLowerCase().replace(/[\s._-]/g, '');
const unit = (m) => (m.perSecond ? '秒' : m.perCall ? '次' : '1M tokens');
const fmt = (n) =>
  n == null
    ? '—'
    : '¥' +
      Number(n.toPrecision(9)).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 14,
      });
const low = (rows, k = 'input') =>
  rows.reduce((a, r) => (r[k] != null && (a == null || r[k] < a) ? r[k] : a), null);
const by = (a, b) => (a === b ? 0 : a == null ? 1 : b == null ? -1 : a - b);
const logos = {
  Anthropic:
    '<path d="M12 6v20M2 16h20M5 9l14 14M5 23 19 9M7 6l10 20M2 20l20-8M2 12l20 8M7 26 17 6" transform="translate(4)" stroke="#db744f" stroke-width="2.4"/>',
  Google:
    '<path fill="url(#gem)" d="M16 0Q17 15 32 16Q17 17 16 32Q15 17 0 16Q15 15 16 0"/><defs><linearGradient id="gem" x2=".8" y2="1"><stop stop-color="#e95c69"/><stop offset=".5" stop-color="#7655ed"/><stop offset="1" stop-color="#27baff"/></linearGradient></defs>',
  OpenAI: Array.from(
    { length: 6 },
    (_, i) =>
      `<path transform="rotate(${60 * i} 16 16)" stroke="currentColor" stroke-width="2.05" fill="none" d="M11.6 18.5V9.9a6.8 6.8 0 0 1 12.8-3.2L26 9.5"/>`,
  ).join(''),
  DeepSeek:
    '<path fill="#477cff" d="M2 10Q9 4 18 16Q22 19 25 12Q22 6 31 5L29 10L32 13L28 14C25 31 6 29 2 10M7 14Q11 22 18 21L9 13Z"/>',
};
function logo(v) {
  return `<span class="logo">${Object.hasOwn(logos, v) ? `<svg viewBox="0 0 32 32" aria-hidden="true">${logos[v].replaceAll('gem', 'gem' + ++logoId)}</svg>` : esc(v.slice(0, 2))}</span>`;
}
let logoId = 0;
const popular = [
  'claude-opus-5-5',
  'gpt-6.1-sol',
  'gemini-4-carbon-medium',
  'deepseek-v4-pro',
  'claude-sonnet-5-5',
  'grok-4.7',
  'kimi-k2.7-code-highspeed',
];
function rank(m) {
  const i = popular.indexOf(m.name);
  return i < 0 ? 100 - m.rows.length : i;
}
function results() {
  if (!catalog.updatedAt) return;
  $('#tabs').innerHTML = Object.entries(tabs)
    .map(
      ([k, [i, t]]) => `<button data-tab="${k}" aria-pressed="${prefs.view === k}">${icon(i)}${t}</button>`,
    )
    .join('');
  const { view, vendor, group, billing, sort } = prefs,
    term = normalized($('#query').value),
    sorted = ['ratio', 'input', 'output', 'read'].includes(sort);
  const matches = [];
  catalog.models.forEach((m, id) => {
    if (
      (vendor && vendor !== m.vendor) ||
      (term && !normalized(m.name).includes(term)) ||
      (view === 'stars' && !favorites.has(m.name)) ||
      (view === 'recent' && !recent.includes(m.name))
    )
      return;
    if (
      billing &&
      !(billing === 'dynamic'
        ? m.dynamic
        : billing === (m.perSecond ? 'second' : m.perCall ? 'call' : 'token'))
    )
      return;
    const rows = m.rows.filter(
      (r) => (!group || group === r.group) && (view !== 'owned' || vault.has(r.group)),
    );
    if (!rows.length) return;
    rows.sort(
      (a, b) =>
        Number(vault.has(b.group)) - Number(vault.has(a.group)) ||
        by(a[sorted ? sort : 'input'], b[sorted ? sort : 'input']) ||
        a.group.localeCompare(b.group),
    );
    matches.push({ id, m, rows, value: low(rows, sort) });
  });
  matches.sort((a, b) =>
    sorted
      ? (sort === 'ratio' ? 0 : unit(a.m).localeCompare(unit(b.m))) || by(a.value, b.value)
      : sort === 'name'
        ? a.m.name.localeCompare(b.m.name)
        : view === 'recent'
          ? recent.indexOf(a.m.name) - recent.indexOf(b.m.name)
          : rank(a.m) - rank(b.m),
  );
  $('#count').textContent = `共 ${matches.length} 个模型`;
  $('#results').innerHTML = matches.length
    ? `<div class="head grid"><span>模型名称</span><span>可用分组</span><span>最低输入价</span><span>最低输出价</span><span>缓存读取</span></div>${matches.slice(0, limit).map(card).join('')}${matches.length > limit ? '<button class="more">加载更多 ↓</button>' : ''}`
    : `<div class="empty">${icon('search')}<h3>${view === 'stars' ? '暂无符合条件的收藏' : view === 'recent' ? '暂无匹配的使用记录' : view === 'owned' ? '暂无匹配的密钥分组' : '未找到匹配的模型'}</h3><button class="reset">查看全部模型</button>${view === 'owned' ? ' · <a href="#keys">管理密钥</a>' : ''}</div>`;
}
function card({ m, id, rows }) {
  const open = expanded.has(id),
    star = favorites.has(m.name),
    mine = low(m.rows.filter((r) => vault.has(r.group))),
    min = low(m.rows),
    change = changes.get(m.name);
  return `<article data-id="${id}"><div class="summary"><button class="grid expand" aria-expanded="${open}">
 <span class="model">${logo(m.vendor)}<span><strong>${esc(m.name)}</strong><small>${esc(m.vendor)} ${m.dynamic ? '<em>动态计价</em>' : ''}${change ? `<em>${change}</em>` : ''}</small></span></span>
 <span class="groupCount">${rows.length} 个分组</span><span class="price"><i>${m.perCall ? '单价' : '输入'}</i>${fmt(low(rows))}${m.perCall ? ` / ${unit(m)}` : ''}${mine != null ? `<small>我的最低 ${fmt(mine)}</small>` : ''}</span><span class="price"><i>输出</i>${fmt(low(rows, 'output'))}</span><span class="price"><i>缓存读</i>${fmt(low(rows, 'read'))}</span>${icon('chevron')}</button>
 <button class="favorite" title="${star ? '取消收藏' : '收藏'}" aria-pressed="${star}">${icon('star')}</button></div>
 ${open ? `<div class="details"><div class="hint">人民币 / ${unit(m)} ${m.dynamic ? ' · ' + esc(m.reference || '参考价') + '，实际按动态规则计费' : ''}</div><div class="row labels">${['分组', '倍率', '输入 / 单价', '输出', '缓存读', '缓存写', '操作'].map((s) => `<span>${s}</span>`).join('')}</div>${rows.map((r) => `<div class="row"><b>${esc(r.group)} ${r.input != null && min === r.input ? '<em>全站最低</em>' : ''}${vault.has(r.group) ? `<em>${mine != null && mine === r.input ? '我的最低' : '有密钥'}</em>` : ''}</b><span>${r.ratio}×</span>${['input', 'output', 'read', 'write'].map((k, j) => `<span><i>${[m.perCall ? '单价' : '输入', '输出', '缓存读', '缓存写'][j]}</i>${fmt(r[k])}</span>`).join('')}<button data-row="${m.rows.indexOf(r)}">${icon(vault.has(r.group) ? 'copy' : 'key')}配置</button></div>`).join('')}</div>` : ''}</article>`;
}
$('#results').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.matches('.more')) {
    limit += 40;
    results();
    return;
  }
  if (b.matches('.reset')) {
    Object.assign(prefs, { group: '', vendor: '', billing: '', view: 'all' });
    $('#query').value = '';
    filters();
    update();
    return;
  }
  const id = Number(b.closest('article').dataset.id),
    m = catalog.models[id];
  if (b.dataset.row != null) return vault.open(m, m.rows[Number(b.dataset.row)]);
  if (b.matches('.favorite')) {
    favorites.has(m.name) ? favorites.delete(m.name) : favorites.add(m.name);
    save('stars', [...favorites]);
  } else expanded.has(id) ? expanded.delete(id) : expanded.add(id);
  results();
  $(`article[data-id="${id}"] .${b.classList[0]}`)?.focus({ preventScroll: true });
};
const build = '__APP_BUILD__';
function versionLabel(info) {
  const date = new Date(info.date).toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });
  return `${date} · <a href="https://github.com/${info.repo}/commit/${info.sha}" target="_blank" rel="noopener noreferrer"><u><code>${info.sha.slice(0, 8)}</code></u></a>`;
}
async function checkVersion(button) {
  const result = button ? $('#latest') : document.createElement('span');
  if (button) button.disabled = true;
  result.textContent = '正在检查站点版本…';
  try {
    const response = await fetch(`./version.json?t=${Date.now()}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw Error();
    const latest = await response.json();
    if (
      latest.repo !== build.repo ||
      typeof latest.sha !== 'string' ||
      !/^[a-f0-9]{40}$/.test(latest.sha) ||
      !Number.isFinite(Date.parse(latest.date))
    )
      throw Error();
    if (latest.sha === build.sha) {
      result.textContent = '当前版本与站点最新版本一致';
      return;
    }
    if (!button && Date.parse(latest.date) < Date.parse(build.date)) return;
    result.innerHTML = `站点最新：${versionLabel(latest)}`;
    if (!navigator.serviceWorker?.controller) {
      result.append(' · 请重新打开应用');
      return;
    }
    try {
      await navigator.serviceWorker.register(`./sw.js?v=${latest.sha}`, {
        type: 'module',
        updateViaCache: 'none',
      });
      result.append(' · 已请求更新，安装成功后自动刷新');
    } catch {
      result.append(' · 更新请求失败，请稍后重试');
    }
  } catch {
    result.textContent = '暂时无法获取站点版本，请联网后重试';
  } finally {
    if (button) button.disabled = false;
  }
}
function settings() {
  $('#settings').innerHTML = `<h1>设置</h1><div class="box"><h3>外观</h3><div id="theme"></div>
    <h3>目录与计价</h3>
    <p>GitHub Actions 每天北京时间约 04:17 检查 ZhongY API 公开接口，并在下方显示最近一次成功检查时间。目录变更时间仅在内容变化时更新。按量价格为人民币 / 百万 tokens，按次、按秒单独计价。— 表示无报价。</p>
    <p id="checked"></p>
    <h3>隐私与备份</h3>
    <p>密钥仅以明文保存在本浏览器，不会上传或跨设备同步。同一域名下的其他同源页面也能读取密钥。清除站点数据会丢失密钥，请定期导出并妥善保管明文备份。</p>
    <button id="clear">清空最近使用记录</button>
    <h3>安装到主屏幕</h3>
    <p>使用浏览器菜单中的「安装应用」或 Safari 分享菜单中的「添加到主屏幕」。首次联网加载后可离线查看目录。</p></div>
    <div class="box"><h2>关于 RelayVault</h2>
    <p id="current-build">当前版本：${build.sha ? versionLabel(build) : '本地预览'}</p>
    <button id="check-version" ${build.sha ? '' : 'hidden'}>检查应用更新</button>
    <p id="latest" role="status"></p>
    <p>RelayVault 可用于查询模型、比较分组价格和管理 API 配置。本站仅供本人日常使用，不提供 API 中转、密钥分发或充值服务。</p>
    <p><strong>数据来源：</strong><a href="https://ai.zhongygod.com/" target="_blank" rel="noopener noreferrer"><u>ZhongY API</u></a> 的公开接口（/api/pricing 和 /api/status）。RelayVault 是独立的个人项目，非 ZhongY API 官方产品，与其无隶属或合作关系。</p>
    <p>目录可能有延迟，动态价格和费用估算仅供参考。模型可用性、计费规则和实际扣费以上游平台为准。</p>
    <p>GitHub 仓库：<a href="https://github.com/sakarie9/relay-vault" rel="noopener noreferrer" target="_blank"><u>sakarie9/relay-vault</u></a></p>
    <p>© 2026 sakarie9 · <a href="./LICENSE.txt" rel="noopener noreferrer" target="_blank"><u>MIT 许可证</u></a>（项目代码）</p></div>`;
  const control = picker('外观', themes, prefs.theme);
  $('#check-version').onclick = (event) => checkVersion(event.currentTarget);
  control.onchange = () => changeTheme(control.value);
  $('#theme').replaceChildren(control);
  showCheck();
  $('#clear').onclick = () => {
    recent = [];
    save('recent', []);
    toast('使用记录已清空');
  };
}
function render() {
  page = location.hash.slice(1);
  if (!Object.hasOwn(nav, page)) page = 'home';
  document.title = 'RelayVault · ' + nav[page][1];
  for (const k in nav) {
    $('#' + k).hidden = k !== page;
    $(`nav a[href="#${k}"]`).toggleAttribute('aria-current', page === k);
  }
  if (page === 'home') {
    filters();
    results();
  } else if (page === 'keys') vault.render($('#keys'));
  else settings();
}
window.onhashchange = () => {
  render();
  scrollTo(0, 0);
};
document.addEventListener('keydown', (e) => {
  if (
    page === 'home' &&
    e.key === '/' &&
    !e.ctrlKey &&
    !e.metaKey &&
    !$('dialog[open]') &&
    !e.target.matches('input,textarea,select,[contenteditable]')
  ) {
    e.preventDefault();
    $('#query').focus();
  }
});
function compare(c) {
  const snapshot = Object.fromEntries(c.models.map((m) => [m.name, [unit(m), low(m.rows)]])),
    old = read('snapshot', null);
  changes.clear();
  if (old?.at === c.updatedAt) {
    changes = new Map(
      list('changes').filter((a) => Array.isArray(a) && ['新增', '降价', '涨价'].includes(a[1])),
    );
    return;
  }
  if (old?.prices)
    for (const [name, [u, p]] of Object.entries(snapshot)) {
      const v = old.prices[name];
      if (!v) changes.set(name, '新增');
      else if (u === v[0] && p != null && v[1] != null && p !== v[1])
        changes.set(name, p < v[1] ? '降价' : '涨价');
    }
  save('snapshot', { at: c.updatedAt, prices: snapshot });
  save('changes', [...changes]);
}
const stamp = (value) =>
  new Date(value).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
function showCheck() {
  if ($('#checked'))
    $('#checked').textContent = catalog.checkedAt
      ? `上次成功检查上游：${stamp(catalog.checkedAt)}`
      : '当前快照未记录上游检查时间';
}
function showStatus(cached, checking = false) {
  const status = $('#status');
  status.dataset.cached = String(cached || !navigator.onLine);
  const source =
    checking && navigator.onLine
      ? '本地缓存 · 正在检查更新'
      : cached || !navigator.onLine
        ? '离线缓存'
        : '每日自动同步';
  status.textContent = catalog.updatedAt
    ? `${source} · 目录变更 ${stamp(catalog.updatedAt)}`
    : '目录暂不可用';
  showCheck();
}
const catalogURL = new URL('./data/catalog.json', import.meta.url);
async function showSavedCatalog() {
  try {
    const saved = await caches.match(catalogURL.href);
    if (!saved) return;
    const c = validate(await saved.json());
    // A fast network result always wins, even if cache parsing finishes later.
    if (!catalog.updatedAt) applyCatalog(c, true, busy);
  } catch {
    // Missing storage or an incompatible snapshot must not block network loading.
  }
}
function applyCatalog(c, cached, checking = false) {
  if (catalog.updatedAt && Date.parse(c.updatedAt) < Date.parse(catalog.updatedAt)) {
    showStatus(true);
    return;
  }
  if (catalog.updatedAt === c.updatedAt) {
    if (c.checkedAt && (!catalog.checkedAt || c.checkedAt > catalog.checkedAt))
      catalog.checkedAt = c.checkedAt;
    showStatus(cached);
    return;
  }
  const panel = $('dialog[open]');
  if (panel) {
    panel.addEventListener(
      'close',
      () => {
        if (!checking || !catalog.updatedAt) applyCatalog(c, cached, checking && busy);
      },
      { once: true },
    );
    return;
  }
  catalog = c;
  ratios.clear();
  for (const model of c.models) for (const row of model.rows) ratios.set(row.group, row.ratio);
  compare(c);
  expanded.clear();
  $('#stats').innerHTML =
    `<b>${c.models.length}</b> 个模型 <span>·</span> <b>${c.groups.length}</b> 个分组 <span>·</span> 人民币 / 百万 tokens`;
  showStatus(cached, checking);
  render();
}
async function load() {
  if (busy) return;
  busy = true;
  try {
    const r = await fetch(catalogURL, { cache: 'no-cache', signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw Error();
    applyCatalog(validate(await r.json()), r.headers.get('X-Catalog-Source') === 'cache');
  } catch {
    if (!catalog.updatedAt) $('#stats').textContent = '暂时无法加载目录，请联网后重试';
    showStatus(true);
  } finally {
    busy = false;
  }
}
render();
showSavedCatalog();
load();
let lastCheck = Date.now(),
  registration;
function checkSite(force = false) {
  if (document.hidden || (!force && Date.now() - lastCheck < 60_000)) return;
  lastCheck = Date.now();
  load();
  if (build.sha) checkVersion();
  else registration?.update().catch(() => {});
}
addEventListener('pageshow', () => checkSite());
document.addEventListener('visibilitychange', () => checkSite());
addEventListener('online', () => checkSite(true));
addEventListener('offline', () => showStatus(true));
if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker;
  let controlled = !!sw.controller;
  function reloadWhenSafe() {
    const panel = $('dialog[open]');
    if (panel) return panel.addEventListener('close', reloadWhenSafe, { once: true });
    if (document.hidden) return document.addEventListener('visibilitychange', reloadWhenSafe, { once: true });
    try {
      if ($('#query').value) sessionStorage.setItem('rv.restoreQuery', $('#query').value);
    } catch {
      /* optional */
    }
    location.reload();
  }
  sw.addEventListener('controllerchange', () => {
    if (controlled && sw.controller) reloadWhenSafe();
    controlled = !!sw.controller;
  });
  const workerURL = build.sha ? `./sw.js?v=${build.sha}` : './sw.js';
  sw.register(workerURL, { type: 'module', updateViaCache: 'none' })
    .then((reg) => {
      registration = reg;
      if (build.sha && controlled) checkVersion();
    })
    .catch(() => {
      if (!controlled) toast('暂时无法启用离线缓存');
    });
  try {
    const query = sessionStorage.getItem('rv.restoreQuery');
    if (query) $('#query').value = query;
    sessionStorage.removeItem('rv.restoreQuery');
  } catch {
    /* Browser storage may be disabled. */
  }
}
