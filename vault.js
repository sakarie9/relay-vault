const STORE = 'zhongy.vault.v1';
const BASE = 'https://ai.zhongygod.com';
const el = (tag, cls, ...children) => {
  const node = document.createElement(tag);
  node.className = cls;
  node.append(...children);
  return node;
};
const text = (cls, value) => el('span', cls, value);
const label = (title, field) => el('label', 'v-field', text('', title), field);
const masked = (key) => '•••• •••• ' + (key.length > 8 ? key.slice(-4) : '••••');
const money = (n) => (n == null ? '—' : '¥' + n.toLocaleString('zh-CN', { maximumSignificantDigits: 8 }));

function rootUrl(value) {
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error('请输入完整的 Base URL');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('Base URL 仅支持 HTTP(S)，不能包含账号、参数或锚点');
  }
  return url.href.replace(/\/+$/, '').replace(/\/v1$/i, '');
}

function normalize(item) {
  const { name, group, key, note = '' } = item ?? {};
  if (
    ![name, group, key, note].every((s) => typeof s === 'string') ||
    !name.trim() ||
    !group.trim() ||
    !key.trim() ||
    /\s/.test(key.trim())
  ) {
    throw new Error('请检查备注名、分组和密钥；密钥中不能有空格');
  }
  const base = item.base_url ?? item.baseUrl ?? BASE;
  if (typeof base !== 'string') throw new Error('Base URL 格式错误');
  if (
    name.length > 120 ||
    group.length > 512 ||
    key.length > 8192 ||
    note.length > 2048 ||
    base.length > 2048
  ) {
    throw new Error('字段过长，请缩短名称、备注、地址或密钥');
  }
  return {
    name: name.trim(),
    group,
    key: key.trim(),
    base_url: rootUrl(base),
    note: note.trim(),
    is_default: item.is_default === true,
  };
}

function parseKeys(value) {
  const obj = JSON.parse(value);
  const list = Array.isArray(obj) ? obj : obj?.keys;
  if (!Array.isArray(list)) throw new Error('备份格式错误');
  return list.map(normalize);
}
const same = (a, b) => a.group === b.group && a.key === b.key && a.base_url === b.base_url;

// Keep one default per group, including after moving/deleting its previous default.
function defaults(list, preferred) {
  const selected = new Map();
  for (const item of list) {
    const current = selected.get(item.group);
    if (!current || (item.is_default && !current.is_default)) selected.set(item.group, item);
  }
  if (preferred) selected.set(preferred.group, preferred);
  return list.map((item) => ({ ...item, is_default: selected.get(item.group) === item }));
}

export function createVault({ groups, groupLabel = (g) => g, picker, toast, changed, used, icon }) {
  let keys = [],
    snapshot,
    dirty = false,
    unavailable = false;
  const read = () => {
    try {
      snapshot = localStorage.getItem(STORE);
      keys = defaults(parseKeys(snapshot ?? '[]'));
      unavailable = false;
      dirty = keys.length > 0 && localStorage.getItem(STORE + '.dirty') !== '0';
    } catch {
      keys = [];
      unavailable = true;
    }
  };
  read();
  const dialogs = [];
  window.addEventListener('storage', (event) => {
    if (event.key === STORE || event.key === null) {
      dialogs.forEach((d) => d.close());
      read();
      changed();
    }
  });
  function message(msg) {
    const d = dialogs.findLast((dialog) => dialog.open);
    if (!d) return toast(msg);
    const status = d.querySelector('.v-status');
    status.textContent = msg;
    clearTimeout(status.timer);
    status.timer = setTimeout(() => {
      status.textContent = '';
    }, 3000);
  }
  function save(list, preferred) {
    try {
      if (unavailable || localStorage.getItem(STORE) !== snapshot) throw new Error();
      const next = defaults(list, preferred);
      const data = JSON.stringify(next);
      localStorage.setItem(STORE + '.dirty', '1');
      localStorage.setItem(STORE, data);
      snapshot = data;
      keys = next;
      dirty = next.length > 0;
    } catch {
      message('无法保存，请检查浏览器存储或刷新页面后重试');
      return false;
    }
    changed();
    return true;
  }
  function glyph(name) {
    const span = el('span', 'v-icon');
    span.setAttribute('aria-hidden', 'true');
    span.innerHTML = icon(name); // Only the application's built-in SVGs.
    return span;
  }
  function button(title, action, symbol, cls = '') {
    const b = el('button', 'v-btn ' + cls);
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', title);
    if (symbol) b.append(glyph(symbol));
    if (!b.classList.contains('v-square')) b.append(title);
    b.onclick = action;
    return b;
  }
  function dialog(title, ...body) {
    const d = el('dialog', 'v-dialog');
    d.setAttribute('aria-label', title);
    const close = button('关闭', () => d.close(), 'x', 'v-square');
    const status = el('div', 'v-status');
    status.setAttribute('role', 'status');
    d.append(el('div', 'v-dialog-head', el('h2', '', title), close), el('div', 'v-body', ...body), status);
    d.onclose = () => {
      dialogs.splice(dialogs.indexOf(d), 1);
      d.remove();
    };
    document.body.append(d);
    dialogs.push(d);
    d.showModal();
    return d;
  }
  function confirm(title, detail, action, callback, danger = false) {
    const d = dialog(
      title,
      el('p', 'v-detail', detail),
      el(
        'div',
        'v-actions',
        button('取消', () => d.close()),
        button(
          action,
          () => {
            d.close();
            callback();
          },
          null,
          danger ? 'v-danger' : 'v-primary',
        ),
      ),
    );
  }
  function input(value, type = 'text') {
    const field = el('input', 'v-input');
    field.type = type;
    field.value = value;
    field.required = true;
    field.autocomplete = 'off';
    field.spellcheck = false;
    return field;
  }
  async function copy(value, title, model) {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      message('复制失败，请检查剪贴板权限或使用 HTTPS');
      return;
    }
    message(title + '已复制');
    if (model) used(model.name);
  }
  function secret(value, model) {
    let visible = false;
    const display = el('code', 'v-value', masked(value));
    const toggle = button(
      '显示密钥',
      () => {
        visible = !visible;
        display.textContent = visible ? value : masked(value);
        toggle.title = visible ? '隐藏密钥' : '显示密钥';
        toggle.setAttribute('aria-label', toggle.title);
        toggle.setAttribute('aria-pressed', String(visible));
      },
      'eye',
      'v-square',
    );
    return el(
      'div',
      'v-copy',
      display,
      toggle,
      button('复制密钥', () => copy(value, '密钥', model), 'copy', 'v-square'),
    );
  }
  function edit(old = null, fixedGroup = '', done) {
    if (unavailable) return message('无法读取本地密钥，请检查浏览器存储');
    if (!groups().length) return message('请先加载模型目录');
    const name = input(old?.name ?? '');
    name.placeholder = '例如：日常使用';
    name.autofocus = true;
    const initial = fixedGroup || old?.group || '';
    const group = picker(
      '分组',
      [['', '请选择分组'], ...groups().map((g) => [g, groupLabel(g)])],
      groups().includes(initial) ? initial : '',
      true,
    );
    group.classList.add('v-input');
    group.disabled = !!fixedGroup;
    const key = input(old?.key ?? '', 'password');
    key.autocomplete = 'new-password';
    key.placeholder = '粘贴 API Key';
    const toggle = button(
      '显示密钥',
      () => {
        key.type = key.type === 'password' ? 'text' : 'password';
        toggle.title = key.type === 'password' ? '显示密钥' : '隐藏密钥';
        toggle.setAttribute('aria-label', toggle.title);
      },
      'eye',
      'v-square',
    );
    const base = input(old?.base_url ?? BASE, 'url');
    const note = input(old?.note ?? '');
    note.required = false;
    const chosen = input('', 'checkbox');
    chosen.required = false;
    chosen.className = 'v-check';
    const setDefault = () => {
      chosen.disabled =
        !keys.some((k) => k.group === group.value && k !== old) ||
        (old?.is_default && group.value === old.group);
      chosen.checked = chosen.disabled;
    };
    group.onchange = setDefault;
    setDefault();
    const submit = button('保存密钥', null, 'check', 'v-primary');
    submit.type = 'submit';
    const form = el(
      'form',
      'v-stack',
      label('备注名', name),
      label('分组', group),
      el('div', 'v-key-input', label('API Key', key), toggle),
      label('Base URL', base),
      label('备注（可选）', note),
      el('label', 'v-inline', chosen, '设为该分组的默认密钥'),
      text('v-muted', '仅以明文保存在此浏览器，清除站点数据后无法恢复。'),
      submit,
    );
    const d = dialog(old ? '编辑密钥' : '添加密钥', form);
    form.onsubmit = (event) => {
      event.preventDefault();
      if (!group.value) return message('请选择分组');
      let item;
      try {
        item = normalize({
          name: name.value,
          group: group.value,
          key: key.value,
          base_url: base.value,
          note: note.value,
        });
      } catch (error) {
        message(error.message);
        return;
      }
      if (keys.some((k) => k !== old && same(k, item))) return message('此分组已有相同地址和密钥');
      const next = old ? keys.map((k) => (k === old ? item : k)) : [...keys, item];
      if (!save(next, chosen.checked ? item : null)) return;
      d.close();
      done?.(item);
      message('密钥已保存');
    };
  }
  function backup() {
    confirm(
      '导出明文备份',
      '文件包含完整 API 密钥，请妥善保管，不要上传仓库或分享给他人。',
      '确认导出',
      () => {
        const blob = new Blob([JSON.stringify({ version: 1, keys }, null, 2)], { type: 'application/json' });
        const a = el('a', '');
        a.href = URL.createObjectURL(blob);
        a.download = `relay-vault-keys-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        try {
          localStorage.setItem(STORE + '.dirty', '0');
        } catch {
          toast('已发起下载，但无法更新本地备份状态');
          return;
        }
        dirty = false;
        changed();
        toast('已发起下载，请确认备份已保存');
      },
    );
  }
  async function importFile(file) {
    if (!file) return;
    if (file.size > 2_000_000) return message('备份文件不能超过 2 MB');
    let incoming;
    try {
      incoming = parseKeys(await file.text());
    } catch {
      message('文件格式或密钥字段无效，未导入任何数据');
      return;
    }
    const fresh = [];
    for (const k of incoming) {
      if (!keys.some((item) => same(k, item)) && !fresh.some((item) => same(k, item))) fresh.push(k);
    }
    if (!fresh.length) return message('没有可新增的密钥');
    confirm(
      '导入密钥',
      `新增 ${fresh.length} 条，跳过 ${incoming.length - fresh.length} 条重复记录。已有密钥和默认设置不会被覆盖。`,
      '确认导入',
      () => {
        if (save([...keys, ...fresh])) toast(`已导入 ${fresh.length} 条密钥`);
      },
    );
  }
  function card(k) {
    const badges = el('div', 'v-badges', text('v-badge', k.group));
    if (k.is_default) badges.append(text('v-badge v-default', '默认'));
    if (groups().length && !groups().includes(k.group))
      badges.append(text('v-badge v-invalid', '分组已失效'));
    const actions = el('div', 'v-tools');
    if (!k.is_default) actions.append(button('设为默认', () => save(keys, k), 'star', 'v-square'));
    actions.append(
      button('编辑密钥', () => edit(k), 'edit', 'v-square'),
      button(
        '删除密钥',
        () =>
          confirm(
            '删除密钥',
            `确定删除「${k.name}」？此操作无法撤销。`,
            '删除',
            () => {
              if (save(keys.filter((item) => item !== k))) toast('密钥已删除');
            },
            true,
          ),
        'trash',
        'v-square',
      ),
    );
    const node = el(
      'article',
      'v-card',
      el('div', 'v-row', el('h3', '', k.name), actions),
      badges,
      text('v-muted', k.base_url),
      secret(k.key),
    );
    if (k.note) node.append(text('v-muted', k.note));
    return node;
  }
  function render(container) {
    const upload = el('input', '');
    upload.type = 'file';
    upload.accept = '.json,application/json';
    upload.hidden = true;
    upload.onchange = () => {
      importFile(upload.files[0]);
      upload.value = '';
    };
    const add = () => edit();
    const head = el(
      'div',
      'v-head',
      el(
        'div',
        '',
        el('h1', '', '我的密钥'),
        text('v-muted', `${keys.length} 条密钥 · ${new Set(keys.map((k) => k.group)).size} 个分组`),
      ),
    );
    const page = el('div', 'v-page', head);
    container.replaceChildren(page);
    if (unavailable) {
      page.append(
        el('p', 'v-notice', '无法读取本地密钥，请检查站点存储权限或备份。为避免覆盖数据，已暂停写入。'),
      );
      return;
    }
    const download = button('导出', backup, 'download');
    download.disabled = !keys.length;
    head.append(
      el(
        'div',
        'v-tools',
        upload,
        button('导入', () => upload.click(), 'upload'),
        download,
        button('添加密钥', add, 'plus', 'v-primary'),
      ),
    );
    page.append(
      el(
        'div',
        'v-notice',
        glyph('lock'),
        text(
          '',
          '密钥仅以明文保存在此浏览器，不会上传或跨设备同步。清除站点数据将丢失密钥。' +
            (dirty ? ' 最近有变更，请及时导出备份。' : ''),
        ),
      ),
    );
    if (keys.length) page.append(el('div', 'v-grid', ...keys.map(card)));
    else
      page.append(
        el(
          'div',
          'v-empty',
          glyph('key'),
          el('h3', '', '还没有密钥'),
          text('v-muted', '绑定分组后，就能在模型目录中一键复制完整配置。'),
          button('添加第一条密钥', add, 'plus', 'v-primary'),
        ),
      );
  }
  function calculator(model, row) {
    const a = input(model.perCall ? '1' : '100000', 'number');
    const b = input('10000', 'number');
    a.min = b.min = '0';
    const result = el('output', 'v-cost');
    function calculate() {
      const valid = a.validity.valid && (model.perCall || b.validity.valid);
      const price = model.perCall
        ? a.valueAsNumber * row.input
        : (a.valueAsNumber * row.input + b.valueAsNumber * row.output) / 1e6;
      result.textContent =
        '预计费用：' +
        (valid && Number.isFinite(price) && row.input != null && (model.perCall || row.output != null)
          ? money(price)
          : '—');
    }
    a.oninput = b.oninput = calculate;
    calculate();
    const fields = el(
      'div',
      'v-calc-fields',
      label(model.perSecond ? '调用秒数' : model.perCall ? '调用次数' : '输入 Tokens', a),
    );
    if (!model.perCall) fields.append(label('输出 Tokens', b));
    return el(
      'details',
      'v-calc',
      el('summary', '', glyph('calculator'), '费用估算'),
      fields,
      result,
      text(
        'v-muted',
        model.dynamic
          ? `动态计价 · ${model.reference || '参考价'}，不含缓存。`
          : '按当前分组价格估算，不含缓存。',
      ),
    );
  }
  function open(model, row) {
    const options = el('div', 'v-stack');
    const line = (title, value) =>
      el(
        'div',
        'v-field',
        text('', title),
        el(
          'div',
          'v-copy',
          el('code', 'v-value', value),
          button('复制' + title, () => copy(value, title, model), 'copy', 'v-square'),
        ),
      );
    const refresh = (preferred) => {
      const list = keys.filter((k) => k.group === row.group);
      const current =
        list.find((k) => k === preferred || (preferred && same(k, preferred))) ??
        list.find((k) => k.is_default) ??
        list[0];
      const base = current?.base_url ?? BASE;
      const add = button(
        '添加密钥',
        () => edit(null, row.group, refresh),
        'plus',
        current ? 'v-square' : 'v-primary',
      );
      options.replaceChildren();
      if (current) {
        const keyPicker = picker(
          '使用密钥',
          list.map((k, i) => [String(i), k.name + (k.is_default ? ' · 默认' : '')]),
          String(list.indexOf(current)),
        );
        keyPicker.onchange = () => refresh(list[Number(keyPicker.value)]);
        options.append(el('div', 'v-picker', label('使用密钥', keyPicker), add));
      }
      options.append(line('根地址', base), line('/v1 地址', base + '/v1'));
      if (current)
        options.append(
          el('div', 'v-field', text('', 'API Key'), secret(current.key, model)),
          button(
            '复制完整配置',
            () =>
              copy(`Base URL: ${base}/v1\nAPI Key: ${current.key}\nModel: ${model.name}`, '完整配置', model),
            'copy',
            'v-primary',
          ),
        );
      else options.append(text('v-muted', '该分组尚未绑定密钥，添加后即可复制完整配置。'), add);
    };
    refresh();
    dialog(
      'API 配置',
      el(
        'div',
        'v-stack',
        el(
          'div',
          'v-badges',
          text('v-badge v-default', row.group),
          text('v-badge', row.ratio + '×'),
          text(
            'v-muted',
            model.perCall
              ? `${money(row.input)} / ${model.perSecond ? '秒' : '次'}`
              : `输入 ${money(row.input)} · 输出 ${money(row.output)} / 1M`,
          ),
        ),
        line('模型名', model.name),
        options,
        calculator(model, row),
      ),
    );
  }
  return { render, open, has: (group) => keys.some((k) => k.group === group) };
}
