(() => {
  const KEY = 'stories';
  const TITLE = 'Users & stories';
  const LEDE = 'Who uses the system, everything each of them needs to do, which platform carries it, and a low-fidelity mock-up of every view. Hover a persona, story or view to light what it connects to; click it for the detail.';
  const PRIORITIES = [['must', 'Must'], ['should', 'Should'], ['later', 'Later']];
  const PRIORITY = Object.fromEntries(PRIORITIES);
  const LEVELS = {yes: 'Supported', partial: 'Partial', no: 'Not supported'};
  const LEVEL_ICON = {yes: 'check', partial: 'half', no: 'close'};
  const KINDS = {customer: 'Customer', business: 'Business', guest: 'Not yet a user', operator: 'Internal'};
  const KIND_ICON = {customer: 'user', business: 'store', guest: 'mail', operator: 'headset'};
  const VERIFY = {kyc: 'Know your customer', kyb: 'Know your business', staff: 'Staff identity', none: 'No verification yet'};
  const VERIFY_SHORT = {kyc: 'KYC', kyb: 'KYB', staff: 'Staff ID', none: 'Unverified'};
  const DEVICES = [['mobile', 'Mobile', 'phone'], ['desktop', 'Desktop', 'monitor']];
  const DESKTOP_W = 1040;
  const STAGE_PAD = 40;
  const TOP = new Set(['appbar', 'topnav']);
  const OVERLAYS = new Set(['sheet', 'modal', 'permission']);
  const PLACED = new Set([...TOP, ...OVERLAYS, 'sidebar', 'tabbar']);
  const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'];
  const BANNER_ICON = {info: 'info', warn: 'alert', ok: 'check', danger: 'alert'};

  const PATHS = {
    back: '<path d="M15 5l-7 7 7 7"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5h4"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z"/><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    chevron: '<path d="M9 5l7 7-7 7"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    home: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-5h4v5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M17.5 14a6.5 6.5 0 0 1 4 6"/>',
    card: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>',
    bank: '<path d="M3 10l9-6 9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    half: '<circle cx="12" cy="12" r="7.5"/><path d="M12 4.5a7.5 7.5 0 0 1 0 15z" fill="currentColor"/>',
    more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/>',
    filter: '<path d="M4 5h16l-6 8v6l-4-2v-4z"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
    face: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M9 10v1M15 10v1M12 10v3h-1M9.5 16a4 4 0 0 0 5 0"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    comment: '<path d="M4 5h16v11H9l-5 4z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    chart: '<path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    doc: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h5"/>',
    split: '<path d="M12 21v-8M12 13L6 5M12 13l6-8M4 5h4M16 5h4"/>',
    phone: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',
    monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    wallet: '<path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4z"/><path d="M4 7V6a2 2 0 0 1 2-2h10M16 13.5h.01"/>',
    store: '<path d="M4 9l1.5-5h13L20 9"/><path d="M4 9h16v1.5a2.7 2.7 0 0 1-5.3 0 2.7 2.7 0 0 1-5.4 0A2.7 2.7 0 0 1 4 10.5zM5 13v7h14v-7"/>',
    headset: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13" width="4" height="6" rx="1.5"/><rect x="17" y="13" width="4" height="6" rx="1.5"/><path d="M19 19a3 3 0 0 1-3 3h-3"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    offline: '<path d="M3 3l18 18"/><path d="M8.5 8.5A6 6 0 0 0 6 13a4 4 0 0 0 1 7.9h10.5M12.5 6.1A6 6 0 0 1 18 11a4 4 0 0 1 2.4 6.6"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    tap: '<path d="M7 8a7 7 0 0 1 0 8M11 6a11 11 0 0 1 0 12M15 4a15 15 0 0 1 0 16"/>',
    share: '<path d="M12 4v11M8 8l4-4 4 4M5 13v7h14v-7"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l2 2M14 9l2 2"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
    box: '<rect x="4" y="4" width="16" height="16" rx="2"/>'
  };
  const glyph = (name, cls = 'stories-glyph') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${PATHS[name] ?? PATHS.box}</svg>`;
  const hash = (text, i) => [...`${text}:${i}`].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const finder = (r, c) => (r < 3 && (c < 3 || c > 7)) || (r > 7 && c < 3);

  const wireKit = el => {
    const w = (...names) => names.filter(Boolean).map(name => `stories-w-${name}`).join(' ');
    const g = name => el('span', {class: w('g'), html: glyph(name, 'stories-w-svg')});
    const avatar = (label, size = 'm') => el('span', {class: w('avatar', `avatar--${size}`)}, typeof label === 'string' ? label.slice(0, 2).toUpperCase() : g('user'));
    const switcher = on => el('span', {class: w('switch', on && 'switch--on')});
    const radio = on => el('span', {class: w('radio', on && 'radio--on')});
    const tick = on => el('span', {class: w('check', on && 'check--on')}, on ? g('check') : null);
    const SPECIAL = {
      chevron: () => g('chevron'),
      toggle: () => switcher(false),
      'toggle-on': () => switcher(true),
      radio: () => radio(false),
      'radio-on': () => radio(true),
      check: () => tick(false),
      'check-on': () => tick(true)
    };
    const cell = value => SPECIAL[value]?.() ?? (String(value ?? '').startsWith('icon:') ? g(String(value).slice(5)) : String(value ?? ''));
    const trail = value => value === undefined || value === null || value === '' ? null : SPECIAL[value] || String(value).startsWith('icon:') ? cell(value) : el('span', {class: w('trail')}, String(value));
    const bars = n => Array.from({length: Math.min(Number(n) || 0, 12)}, (_, i) => el('span', {class: w('bar'), style: {width: `${[94, 82, 88, 64, 76][i % 5]}%`}}));
    const qrNode = (seed, size) => el('span', {class: w('qr', size && `qr--${size}`)}, ...Array.from({length: 121}, (_, i) => el('i', {class: finder(Math.floor(i / 11), i % 11) || hash(seed, i) % 5 < 2 ? 'on' : ''})));
    const stat = n => el('div', {class: w('stat')}, el('span', {class: w('label')}, n.label ?? ''), el('b', {}, n.value ?? ''), n.sub ? el('span', {class: w('sub')}, n.sub) : null);
    const align = n => n.align ? `align-${n.align}` : null;
    const listItem = item => el('div', {class: w('item')},
      item.avatar ? avatar(item.avatar, 's') : item.icon ? el('span', {class: w('item-icon')}, g(item.icon)) : null,
      el('span', {class: w('item-main')},
        el('span', {class: w('item-title')}, item.title ?? ''),
        item.sub ? el('span', {class: w('item-sub')}, item.sub) : null,
        item.body ? el('span', {class: w('item-body')}, item.body) : null),
      item.meta || item.trailing ? el('span', {class: w('item-end')}, item.meta ? el('span', {class: w('item-meta')}, item.meta) : null, trail(item.trailing)) : null);

    const B = {
      appbar: n => el('div', {class: w('appbar', n.large && 'appbar--large')},
        el('span', {class: w('appbar-lead')}, n.left === 'avatar' ? avatar(n.initials ?? true, 's') : n.left ? g(n.left) : null),
        el('span', {class: w('appbar-title')}, n.title ?? ''),
        el('span', {class: w('appbar-actions')}, ...(n.actions ?? []).map(name => g(name)))),
      tabbar: n => el('div', {class: w('tabbar')}, ...(n.items ?? []).map((item, i) => el('span', {class: w('tab', i === (n.active ?? 0) && 'tab--on')}, g(item.icon ?? 'box'), item.label ?? item))),
      topnav: n => el('div', {class: w('topnav')},
        el('span', {class: w('brand')}, el('span', {class: w('logo')}), n.brand ?? ''),
        el('span', {class: w('nav')}, ...(n.items ?? []).map((label, i) => el('span', {class: w('nav-item', i === n.active && 'nav-item--on')}, label))),
        n.search ? el('span', {class: w('nav-search')}, g('search'), typeof n.search === 'string' ? n.search : 'Search') : el('span', {class: w('nav-gap')}),
        el('span', {class: w('appbar-actions')}, ...(n.actions ?? []).map(name => g(name)), n.avatar ? avatar(n.avatar, 's') : null)),
      sidebar: n => el('div', {class: w('sidebar')},
        n.title ? el('span', {class: w('sidebar-title')}, n.title) : null,
        ...(n.items ?? []).map((item, i) => el('span', {class: w('side-item', i === (n.active ?? 0) && 'side-item--on')}, g(item.icon ?? 'box'), item.label ?? item))),
      heading: n => el('div', {class: w('heading', `heading--${n.size ?? 'l'}`, align(n))}, el('b', {}, n.text ?? ''), n.sub ? el('span', {class: w('sub')}, n.sub) : null),
      text: n => el('div', {class: w('text', n.muted && 'text--muted', n.size && `text--${n.size}`, align(n))}, n.text ?? null, ...bars(n.lines)),
      list: n => el('div', {class: w('list', n.inset && 'list--inset')}, n.title ? el('span', {class: w('list-title')}, n.title) : null, ...(n.items ?? []).map(listItem)),
      avatar: n => el('div', {class: w('avatar-block', `align-${n.align ?? 'center'}`)}, avatar(n.label ?? true, n.size ?? 'l'), n.caption ? el('span', {class: w('sub')}, n.caption) : null),
      input: n => el('div', {class: w('field')},
        n.label ? el('span', {class: w('label')}, n.label) : null,
        el('span', {class: w('input', n.multiline && 'input--multi')}, n.icon ? g(n.icon) : null, el('span', {class: w(n.value ? 'value' : 'placeholder')}, n.value ?? n.placeholder ?? ''), trail(n.trailing)),
        n.hint ? el('span', {class: w('hint')}, n.hint) : null),
      select: n => B.input({...n, trailing: 'icon:down'}),
      code: n => el('div', {class: w('code')}, ...Array.from({length: Math.min(Number(n.length) || 6, 8)}, (_, i) => el('span', {class: w('code-cell', i < (n.filled ?? 0) && 'code-cell--on', i === (n.filled ?? 0) && 'code-cell--cursor')}, i < (n.filled ?? 0) ? String((i * 7 + 3) % 10) : ''))),
      button: n => el('span', {class: w('button', `button--${n.variant ?? 'secondary'}`, n.full && 'button--full', n.size && `button--${n.size}`)}, n.icon ? g(n.icon) : null, n.label ?? ''),
      buttons: (n, k) => el('div', {class: w('buttons', n.stack && 'buttons--stack', n.justify && `justify-${n.justify}`)}, ...(n.items ?? []).map(item => k.one({t: 'button', ...item}))),
      card: (n, k) => el('div', {class: w('card', n.muted && 'card--muted', n.dashed && 'card--dashed')},
        n.title || n.meta ? el('div', {class: w('card-head')}, el('b', {}, n.title ?? ''), n.meta ? el('span', {class: w('item-meta')}, n.meta) : null) : null,
        ...k.kids(n.children)),
      amount: n => el('div', {class: w('amount', `amount--${n.size ?? 'l'}`, `align-${n.align ?? 'center'}`)}, el('b', {}, n.value ?? '$0'), n.sub ? el('span', {class: w('sub')}, n.sub) : null),
      keypad: () => el('div', {class: w('keypad')}, ...KEYPAD.map(key => el('span', {class: w('key')}, key === 'back' ? g('back') : key))),
      toggle: n => el('div', {class: w('setting')}, el('span', {class: w('item-main')}, el('span', {class: w('item-title')}, n.label ?? ''), n.sub ? el('span', {class: w('item-sub')}, n.sub) : null), switcher(Boolean(n.on))),
      checkbox: n => el('div', {class: w('checkrow')}, tick(Boolean(n.on)), el('span', {}, n.label ?? '')),
      banner: n => el('div', {class: w('banner', `banner--${n.tone ?? 'info'}`)}, g(n.icon ?? BANNER_ICON[n.tone] ?? 'info'), el('span', {class: w('banner-text')}, n.text ?? ''), n.action ? el('span', {class: w('banner-action')}, n.action) : null),
      sheet: (n, k) => el('div', {class: w('sheet')}, el('span', {class: w('grabber')}), n.title ? el('b', {class: w('sheet-title')}, n.title) : null, ...k.kids(n.children)),
      modal: (n, k) => el('div', {class: w('modal')}, el('div', {class: w('modal-head')}, el('b', {}, n.title ?? ''), g('close')), ...k.kids(n.children)),
      permission: n => el('div', {class: w('permission')},
        el('b', {}, n.title ?? ''),
        n.text ? el('span', {}, n.text) : null,
        el('span', {class: w('permission-actions')}, el('span', {}, n.deny ?? 'Don’t allow'), el('span', {class: w('permission-allow')}, n.allow ?? 'Allow'))),
      empty: n => el('div', {class: w('empty')}, el('span', {class: w('empty-icon')}, g(n.icon ?? 'box')), el('b', {}, n.title ?? ''), n.body ? el('span', {}, n.body) : null, n.action ? B.button({label: n.action, variant: 'primary'}) : null),
      segmented: n => el('div', {class: w('seg')}, ...(n.items ?? []).map((label, i) => el('span', {class: w('seg-item', i === (n.active ?? 0) && 'seg-item--on')}, label))),
      chips: n => el('div', {class: w('chips')}, ...(n.items ?? []).map((label, i) => el('span', {class: w('chip', [].concat(n.active ?? []).includes(i) && 'chip--on')}, label))),
      media: n => el('div', {class: w('media', `media--${n.ratio ?? 'wide'}`)},
        el('span', {class: w('media-x'), html: '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M0 0L100 100M100 0L0 100"/></svg>'}),
        el('span', {class: w('media-label')}, n.icon ? g(n.icon) : null, n.label ?? '')),
      qr: n => el('div', {class: w('qr-block', `align-${n.align ?? 'center'}`)}, qrNode(n.label ?? 'code', n.size), n.label ? el('span', {class: w('sub')}, n.label) : null),
      divider: () => el('hr', {class: w('divider')}),
      spacer: n => el('div', {class: w('spacer', `spacer--${n.size ?? 'm'}`)}),
      row: (n, k) => el('div', {class: w('row', `justify-${n.justify ?? 'start'}`, n.wrap && 'row--wrap')}, ...k.kids(n.children)),
      columns: (n, k) => el('div', {class: w('columns'), style: {gridTemplateColumns: (n.cols ?? []).map(c => `minmax(0, ${Number(c.span) || 1}fr)`).join(' ')}}, ...(n.cols ?? []).map(c => el('div', {class: w('col')}, ...k.kids(c.children)))),
      stat,
      stats: n => el('div', {class: w('stats'), style: {gridTemplateColumns: `repeat(${Math.max((n.items ?? []).length, 1)}, minmax(0, 1fr))`}}, ...(n.items ?? []).map(stat)),
      table: n => el('table', {class: w('table')},
        el('thead', {}, el('tr', {}, ...(n.columns ?? []).map(c => el('th', {}, c)))),
        el('tbody', {}, ...(n.rows ?? []).map((row, i) => el('tr', {class: i === n.highlight ? w('tr--on') : ''}, ...[].concat(row).map(value => el('td', {}, cell(value))))))),
      steps: n => el('div', {class: w('steps')}, el('span', {class: w('steps-bar')}, ...Array.from({length: Math.min(Number(n.count) || 3, 8)}, (_, i) => el('i', {class: i < (n.active ?? 1) ? 'on' : ''}))), n.label ? el('span', {class: w('sub')}, n.label) : null),
      link: n => el('div', {class: w('link', `align-${n.align ?? 'start'}`)}, el('span', {}, n.text ?? '')),
      timeline: n => el('div', {class: w('timeline')}, ...(n.items ?? []).map(item => el('div', {class: w('tl-item', item.done === false && 'tl-item--todo')},
        el('span', {class: w('tl-dot')}),
        el('span', {class: w('item-main')}, el('span', {class: w('item-title')}, item.title ?? ''), item.meta ? el('span', {class: w('item-sub')}, item.meta) : null))))
    };
    const unknown = n => el('div', {class: w('unknown')}, `Unknown component: ${n.t ?? 'no type'}`);
    const build = (n, k) => {
      const item = n && typeof n === 'object' ? n : {};
      const node = (B[item.t] ?? unknown)(item, k);
      if (item.note) {
        node.append(k.pin(item.note));
        node.classList.add('stories-w-pinned');
      }
      return node;
    };
    const status = () => el('div', {class: w('status')}, el('b', {}, '9:41'), el('span', {class: w('island')}), el('span', {class: w('status-icons')}, el('i'), el('i'), el('i')));
    const chrome = path => el('div', {class: w('chrome')}, el('span', {class: w('dots')}, el('i'), el('i'), el('i')), el('span', {class: w('url')}, g('lock'), path), el('span', {class: w('chrome-end')}));

    const frame = (layout, device, path) => {
      const notes = [];
      const k = {
        kids: list => (list ?? []).map(n => build(n, k)),
        one: n => build(n, k),
        pin: note => el('span', {class: w('pin'), title: note}, String(notes.push(note)))
      };
      const items = Array.isArray(layout) ? layout : [];
      const take = test => k.kids(items.filter(n => test(n?.t)));
      const desktop = device === 'desktop';
      const top = take(t => TOP.has(t));
      const side = desktop ? take(t => t === 'sidebar') : [];
      const body = take(t => !PLACED.has(t));
      const bottom = desktop ? [] : take(t => t === 'tabbar');
      const over = take(t => OVERLAYS.has(t));
      const content = desktop ? el('div', {class: w('main')}, ...side, el('div', {class: w('body')}, ...body)) : el('div', {class: w('body')}, ...body);
      return {
        notes,
        node: el('div', {class: w('frame', `frame--${device}`)},
          desktop ? chrome(path) : status(),
          el('div', {class: w('screen')}, ...top, content, ...bottom, over.length ? el('div', {class: w('overlay')}, ...over) : null),
          desktop ? null : el('span', {class: w('home')}))
      };
    };
    return {frame};
  };

  const render = (root, data, ctx) => {
    const {el, questions, answers, plural, motion, facts, bullets, lights: lightOn, section: block} = ctx;
    const kit = wireKit(el);
    const ref = ctx.ref;
    const personas = data.personas ?? [];
    const areas = data.areas ?? [];
    const stories = areas.flatMap(area => (area.stories ?? []).map(story => ({...story, area: area.id})));
    const platform = data.platform ?? null;
    const needs = platform?.needs ?? [];
    const flows = data.flows ?? [];
    const views = data.views ?? [];
    const index = list => new Map(list.map(item => [item.id, item]));
    const personaById = index(personas);
    const areaById = index(areas);
    const needById = index(needs);
    const viewById = index(views);
    const flowById = index(flows);
    const fork = platform?.fork ? questions.get(platform.fork) ?? null : null;
    const own = questions.forTab(KEY);
    const host = data.host ?? 'app.example';
    const pathOf = v => `${host}${v.path ?? '/'}`;

    const approach = () => fork ? answers.effective(fork.id) : null;
    const decided = () => Boolean(fork && answers.resolved(fork.id));
    const approachLabel = key => platform?.columns?.[key] ?? (fork ? questions.option(fork.id, key)?.label : null) ?? key ?? 'No approach';
    const supportOf = (need, key = approach()) => need?.support?.[key] ?? null;
    const needsOf = item => (item.needs ?? []).map(id => needById.get(id)).filter(Boolean);
    const viewsOf = item => (item.views ?? []).map(id => viewById.get(id)).filter(Boolean);
    const qsOf = item => (item.questions ?? []).map(id => questions.get(id)).filter(Boolean);
    const openOf = item => qsOf(item).filter(answers.isOpen);
    const gapsOf = item => needsOf(item).filter(n => supportOf(n)?.level === 'no');
    const storiesOfPersona = id => stories.filter(s => s.persona === id);
    const storiesOfView = id => stories.filter(s => (s.views ?? []).includes(id));
    const storiesOfNeed = id => stories.filter(s => (s.needs ?? []).includes(id));
    const viewsOfNeed = id => views.filter(v => (v.needs ?? []).includes(id));
    const storiesIn = area => stories.filter(s => s.area === area.id);
    const asOf = p => p?.as ?? (p ? `a ${p.label.toLowerCase()}` : 'someone');
    const storyRefs = s => [ref(s.id), ...(s.views ?? []).map(ref), ...(s.needs ?? []).map(ref), ...(personaById.has(s.persona) ? [ref(s.persona)] : [])];
    const needRefs = n => [ref(n.id), ...storiesOfNeed(n.id).map(s => ref(s.id)), ...viewsOfNeed(n.id).map(v => ref(v.id))];

    const prioTag = s => el('span', {class: `stories-prio stories-prio--${PRIORITY[s.priority] ? s.priority : 'should'}`}, PRIORITY[s.priority] ?? 'Should');
    const scrollToNode = node => requestAnimationFrame(() => node.scrollIntoView({block: 'start', behavior: motion()}));
    const pressed = (buttons, value) => buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.value === value)));
    const readDevice = () => {
      try {
        return localStorage.getItem(`design-map:${ctx.map.id}:stories-device`) === 'desktop' ? 'desktop' : 'mobile';
      } catch {
        return 'mobile';
      }
    };
    const saveDevice = value => {
      try {
        localStorage.setItem(`design-map:${ctx.map.id}:stories-device`, value);
      } catch {}
    };

    const qChip = q => {
      const chip = el('button', {
        type: 'button',
        class: `stories-qchip${q.kind === 'fork' ? ' stories-qchip--fork' : ''}`,
        title: q.q,
        'aria-label': `Question ${q.id}: ${q.q}`,
        onclick: event => {
          event.stopPropagation();
          ctx.openQuestion(q);
        }
      }, q.kind === 'fork' ? el('span', {class: 'stories-qchip-icon', html: ctx.icon('fork')}) : null, el('code', {}, q.id));
      lightOn(chip, () => q.targets);
      return ctx.live(chip, () => chip.classList.toggle('stories-qchip--done', answers.isDone(q)));
    };
    const verifyBadge = v => el('span', {class: `stories-verify stories-verify--${v.kind ?? 'none'}`, title: VERIFY[v.kind] ?? 'Verification'}, el('span', {html: glyph('shield')}), VERIFY_SHORT[v.kind] ?? v.kind);
    const verifyDetail = v => el('div', {class: 'stories-verify-detail'},
      v.when ? facts([['When', v.when]]) : null,
      v.checks?.length ? el('div', {}, el('span', {class: 'dm-q-label'}, 'What is checked'), bullets(v.checks)) : null,
      v.gated?.length ? el('div', {}, el('span', {class: 'dm-q-label'}, 'Locked until verified'), bullets(v.gated)) : null,
      v.note ? el('p', {class: 'stories-muted'}, v.note) : null);

    const levelPill = (sup, key) => el('span', {class: `stories-level stories-level--${sup?.level ?? 'unknown'}`}, el('span', {html: glyph(LEVEL_ICON[sup?.level] ?? 'more')}), sup ? `${LEVELS[sup.level] ?? sup.level} on ${approachLabel(key)}` : `Not stated for ${approachLabel(key)}`);
    const needItem = n => {
      const status = el('span', {class: 'stories-need-status'});
      const node = el('li', {},
        lightOn(el('button', {type: 'button', class: 'stories-link-row', onclick: () => openNeed(n)},
          el('span', {class: 'stories-link-icon', html: glyph(n.icon)}),
          el('span', {class: 'stories-link-main'}, el('b', {}, n.label), n.permission ? el('small', {}, `Asks for ${n.permission}`) : el('small', {}, 'No permission prompt')),
          status), () => needRefs(n)));
      return ctx.live(node, () => status.replaceChildren(...(fork ? [levelPill(supportOf(n), approach())] : [])));
    };
    const needList = list => list.length ? el('ul', {class: 'stories-link-list'}, ...list.map(needItem)) : el('p', {class: 'stories-muted'}, 'No device permissions or platform needs.');
    const storyLink = s => el('li', {},
      lightOn(el('button', {type: 'button', class: 'stories-link-row', onclick: () => openStory(s)},
        prioTag(s),
        el('span', {class: 'stories-link-main'}, el('b', {}, s.title), el('small', {}, personaById.get(s.persona)?.label ?? s.persona))), () => storyRefs(s)));
    const storyLinks = list => list.length ? el('ul', {class: 'stories-link-list'}, ...list.map(storyLink)) : el('p', {class: 'stories-muted'}, 'None yet.');

    const openPersona = p => {
      const v = p.verification;
      const list = storiesOfPersona(p.id);
      ctx.drawer.open({
        title: p.label,
        kicker: [el('span', {class: 'stories-kind'}, KINDS[p.kind] ?? p.kind ?? 'Persona'), v ? verifyBadge(v) : null],
        key: `persona:${p.id}`,
        body: el('div', {class: 'stories-drawer'},
          p.context ? el('p', {class: 'stories-drawer-lede'}, p.context) : null,
          facts([['Device', p.device], ['Good looks like', p.good]]),
          p.goals?.length ? block('Goals', bullets(p.goals)) : null,
          p.never?.length ? block('Will not tolerate', bullets(p.never)) : null,
          v ? block(VERIFY[v.kind] ?? 'Verification', verifyDetail(v)) : null,
          block(`Stories (${list.length})`, storyLinks(list)),
          qsOf(p).length ? block('Questions about this persona', ctx.questionList(qsOf(p))) : null,
          ctx.refList(p.summary ? [p.summary] : [], 'On the summary'))
      });
      ctx.highlight([ref(p.id), ...list.map(s => ref(s.id))]);
    };

    const openStory = s => {
      const persona = personaById.get(s.persona);
      const area = areaById.get(s.area);
      const qs = qsOf(s);
      ctx.drawer.open({
        title: s.title,
        kicker: [prioTag(s), area ? el('span', {class: 'dm-kicker-text'}, area.label) : null],
        key: `story:${s.id}`,
        body: el('div', {class: 'stories-drawer'},
          el('p', {class: 'stories-sentence'}, 'As ', el('b', {}, asOf(persona)), `, I want ${s.want}`, s.soThat ? ` so that ${s.soThat}` : '', '.'),
          persona ? el('p', {class: 'stories-drawer-persona'}, el('span', {class: 'dm-q-label'}, 'Persona'), el('button', {type: 'button', class: 'dm-link', onclick: () => openPersona(persona)}, persona.label)) : null,
          s.acceptance?.length ? block('Acceptance', el('ul', {class: 'stories-checks'}, ...s.acceptance.map(text => el('li', {}, el('span', {html: glyph('check')}), el('span', {}, text))))) : null,
          qs.length ? block('Hinges on', ctx.progress(qs), ctx.questionList(qs)) : null,
          ctx.refList((s.views ?? []).map(ref), 'Views'),
          needsOf(s).length ? block('Platform needs', needList(needsOf(s))) : null,
          s.note ? el('p', {class: 'stories-muted'}, s.note) : null,
          ctx.refList(s.refs ?? [], 'On the summary'))
      });
      ctx.highlight(storyRefs(s));
    };

    const openNeed = n => {
      const key = approach();
      ctx.drawer.open({
        title: n.label,
        kicker: [el('span', {class: 'dm-kicker-text'}, 'Platform need'), n.permission ? el('span', {class: 'stories-kind'}, `Prompts for ${n.permission}`) : null],
        key: `need:${n.id}`,
        body: el('div', {class: 'stories-drawer'},
          n.what ? el('p', {class: 'stories-drawer-lede'}, n.what) : null,
          fork ? block('By approach', el('ul', {class: 'stories-support'}, ...fork.options.map(o => el('li', {class: o.id === key ? 'stories-support--on' : ''},
            el('span', {class: 'stories-support-head'}, el('b', {}, approachLabel(o.id)), o.id === key ? el('span', {class: 'stories-kind'}, decided() ? 'chosen' : 'assumed') : null, levelPill(supportOf(n, o.id), o.id)),
            supportOf(n, o.id)?.note ? el('span', {class: 'stories-support-note'}, supportOf(n, o.id).note) : null)))) : null,
          block(`Stories that need it (${storiesOfNeed(n.id).length})`, storyLinks(storiesOfNeed(n.id))),
          ctx.refList(viewsOfNeed(n.id).map(v => ref(v.id)), 'Views'))
      });
      ctx.highlight(needRefs(n));
    };

    const personaCard = p => {
      const list = storiesOfPersona(p.id);
      const blocked = el('span', {class: 'stories-persona-blocked'});
      const v = p.verification;
      const card = el('button', {type: 'button', class: `stories-persona stories-persona--${p.kind ?? 'customer'}`, onclick: () => openPersona(p)},
        el('span', {class: 'stories-persona-top'},
          el('span', {class: 'stories-persona-icon', html: glyph(p.icon ?? KIND_ICON[p.kind] ?? 'user')}),
          el('span', {class: 'stories-kind'}, KINDS[p.kind] ?? p.kind ?? 'Persona'),
          v ? verifyBadge(v) : null),
        el('b', {class: 'stories-persona-label'}, p.label),
        p.sub ? el('span', {class: 'stories-persona-sub'}, p.sub) : null,
        p.device ? el('span', {class: 'stories-persona-fact'}, el('span', {html: glyph(/phone|mobile/i.test(p.device) ? 'phone' : 'monitor')}), p.device) : null,
        v?.summary ? el('span', {class: 'stories-persona-fact'}, el('span', {html: glyph('shield')}), v.summary) : null,
        el('span', {class: 'stories-persona-foot'}, el('span', {}, plural(list.length, 'story', 'stories')), blocked));
      ctx.registerElement(p.id, card, {label: p.label});
      lightOn(card, () => [ref(p.id), ...list.map(s => ref(s.id))]);
      return ctx.live(card, () => {
        const n = list.filter(s => openOf(s).length > 0).length;
        blocked.textContent = n ? `${n} blocked` : '';
        blocked.hidden = !n;
      });
    };

    const rowNodes = new Map(stories.map(s => {
      const persona = personaById.get(s.persona);
      const gap = el('span', {class: 'stories-gap'});
      const row = el('div', {class: 'stories-story'},
        lightOn(el('button', {type: 'button', class: 'stories-story-main', onclick: () => openStory(s)},
          prioTag(s),
          el('span', {class: 'stories-story-text'},
            el('b', {class: 'stories-story-title'}, s.title),
            el('span', {class: 'stories-story-want'}, el('span', {class: 'stories-story-who'}, persona?.label ?? s.persona ?? 'Someone'), ` wants ${s.want}`))), () => storyRefs(s)),
        el('span', {class: 'stories-story-side'},
          el('span', {class: 'stories-story-needs'}, ...needsOf(s).map(n => el('span', {class: 'stories-need-dot', title: n.label, html: glyph(n.icon)}))),
          gap,
          el('span', {class: 'stories-story-qs'}, ...qsOf(s).map(qChip))));
      ctx.registerElement(s.id, row, {label: s.title, reveal: () => revealStory(s)});
      return [s.id, ctx.live(row, () => {
        const gaps = gapsOf(s);
        gap.hidden = !gaps.length;
        gap.textContent = gaps.length ? `Gap on ${approachLabel(approach())}` : '';
        gap.title = gaps.length ? `Not supported: ${gaps.map(n => n.label).join(', ')}` : '';
        row.classList.toggle('stories-story--blocked', openOf(s).length > 0);
      })];
    }));

    const areaMeta = new Map(areas.map(area => [area.id, el('span', {class: 'stories-area-meta'})]));
    const areaNodes = new Map(areas.map(area => [area.id, ctx.collapsible({
      title: area.label,
      meta: areaMeta.get(area.id),
      open: false,
      level: 4,
      variant: 'card',
      className: 'stories-area-section',
      body: el('div', {class: 'stories-story-list'},
        area.what ? el('p', {class: 'stories-area-what'}, area.what) : null,
        ...storiesIn(area).map(s => rowNodes.get(s.id)))
    })]));

    const filter = {persona: null, priority: 'all', blocked: false};
    const filtering = () => Boolean(filter.persona) || filter.priority !== 'all' || filter.blocked;
    const matches = s => (!filter.persona || s.persona === filter.persona) && (filter.priority === 'all' || s.priority === filter.priority) && (!filter.blocked || openOf(s).length > 0);
    const countNode = el('span', {class: 'stories-filter-count', 'aria-live': 'polite'});
    const noMatch = el('p', {class: 'stories-nomatch', hidden: true}, 'No story matches these filters.');
    const applyFilter = () => {
      stories.forEach(s => {
        rowNodes.get(s.id).hidden = !matches(s);
      });
      areas.forEach(area => {
        const list = storiesIn(area);
        const shown = list.filter(s => !rowNodes.get(s.id).hidden).length;
        const blocked = list.filter(s => openOf(s).length > 0).length;
        areaNodes.get(area.id).hidden = filtering() && shown === 0;
        areaMeta.get(area.id).replaceChildren(
          el('span', {}, filtering() ? `${shown} of ${list.length} shown` : `${plural(list.length, 'story', 'stories')} · ${list.filter(s => s.priority === 'must').length} must`),
          ...(blocked ? [el('span', {class: 'stories-blocked-pill'}, `${blocked} blocked`)] : []));
      });
      const visible = stories.filter(s => !rowNodes.get(s.id).hidden).length;
      countNode.textContent = filtering() ? `${visible} of ${stories.length} stories` : plural(stories.length, 'story', 'stories');
      noMatch.hidden = visible > 0;
    };
    const personaButtons = [['', 'Everyone'], ...personas.map(p => [p.id, p.label])].map(([value, label]) => el('button', {
      type: 'button',
      class: 'stories-pchip',
      dataset: {value},
      'aria-pressed': String(value === ''),
      onclick: () => setFilter({persona: value || null})
    }, label));
    const priorityButtons = [['all', 'All'], ...PRIORITIES].map(([value, label]) => el('button', {
      type: 'button',
      class: 'dm-seg-button',
      dataset: {value},
      'aria-pressed': String(value === 'all'),
      onclick: () => setFilter({priority: value})
    }, label));
    const blockedButton = el('button', {type: 'button', class: 'stories-toggle', 'aria-pressed': 'false', onclick: () => setFilter({blocked: !filter.blocked})},
      el('span', {class: 'stories-toggle-mark', html: glyph('check')}), 'Blocked on a question');
    const setFilter = patch => {
      Object.assign(filter, patch);
      pressed(personaButtons, filter.persona ?? '');
      pressed(priorityButtons, filter.priority);
      blockedButton.setAttribute('aria-pressed', String(filter.blocked));
      applyFilter();
      if (filtering()) areaNodes.forEach(node => node.dmSetOpen(!node.hidden));
    };
    const resetFilters = () => setFilter({persona: null, priority: 'all', blocked: false});
    const revealStory = s => {
      if (rowNodes.get(s.id)?.hidden) resetFilters();
      areaNodes.get(s.area)?.dmSetOpen(true);
    };
    const openArea = area => {
      if (areaNodes.get(area.id).hidden) resetFilters();
      areaNodes.get(area.id).dmSetOpen(true);
      scrollToNode(areaNodes.get(area.id));
    };
    const setAll = open => areaNodes.forEach(node => node.dmSetOpen(open && !node.hidden));

    const areaCard = area => {
      const list = storiesIn(area);
      const blocked = el('span', {class: 'stories-area-blocked'});
      const counts = PRIORITIES.map(([key, label]) => [key, label, list.filter(s => s.priority === key).length]);
      const card = el('button', {type: 'button', class: 'stories-area', onclick: () => openArea(area)},
        el('span', {class: 'stories-area-head'}, el('span', {class: 'stories-area-icon', html: glyph(area.icon ?? 'box')}), el('b', {}, area.label)),
        el('span', {class: 'stories-area-count'}, el('b', {}, String(list.length)), list.length === 1 ? ' story' : ' stories'),
        el('span', {class: 'stories-prio-bar', 'aria-hidden': 'true'}, ...counts.filter(([, , n]) => n).map(([key, , n]) => el('i', {class: `stories-prio-seg stories-prio-seg--${key}`, style: {flexGrow: String(n)}}))),
        el('span', {class: 'stories-prio-legend'}, counts.filter(([, , n]) => n).map(([, label, n]) => `${n} ${label.toLowerCase()}`).join(' · ')),
        blocked);
      ctx.registerElement(area.id, card, {label: area.label});
      lightOn(card, () => [ref(area.id), ...list.map(s => ref(s.id))]);
      return ctx.live(card, () => {
        const n = list.filter(s => openOf(s).length > 0).length;
        blocked.className = `stories-area-blocked${n ? ' stories-area-blocked--on' : ''}`;
        blocked.textContent = n ? `${n} blocked on decisions` : 'Nothing blocked';
      });
    };

    const needChip = n => lightOn(el('button', {type: 'button', class: 'stories-needchip', onclick: () => openNeed(n)}, el('span', {html: glyph(n.icon)}), n.label), () => needRefs(n));
    const matrixCell = (n, o) => {
      const sup = supportOf(n, o.id);
      const level = sup?.level ?? 'unknown';
      const td = el('td', {
        class: `stories-cell stories-cell--${level}`,
        dataset: {col: o.id},
        tabIndex: sup?.note ? 0 : null,
        'aria-label': `${n.label} with ${approachLabel(o.id)}: ${LEVELS[level] ?? 'not stated'}. ${sup?.note ?? ''}`.trim()
      },
      el('span', {class: 'stories-cell-level'}, el('span', {html: glyph(LEVEL_ICON[level] ?? 'more')}), LEVELS[level] ?? 'Not stated'),
      sup?.note ? el('span', {class: 'stories-cell-note'}, sup.note) : null);
      if (sup?.note) ctx.tooltip.attach(td, () => el('div', {}, el('div', {class: 'dm-tooltip-sec'}, approachLabel(o.id)), el('h3', {}, n.label), el('p', {}, sup.note)));
      return td;
    };
    const needHead = n => {
      const button = lightOn(el('button', {type: 'button', class: 'stories-need-head', onclick: () => openNeed(n)},
        el('span', {class: 'stories-link-icon', html: glyph(n.icon)}),
        el('span', {class: 'stories-link-main'}, el('b', {}, n.label), el('small', {}, n.permission ? `Prompts for ${n.permission}` : plural(storiesOfNeed(n.id).length, 'story', 'stories')))), () => needRefs(n));
      ctx.registerElement(n.id, button, {label: n.label});
      return button;
    };
    const matrix = () => {
      const notesToggle = el('button', {type: 'button', class: 'stories-toggle', 'aria-pressed': 'false', onclick: () => {
        const on = notesToggle.getAttribute('aria-pressed') !== 'true';
        notesToggle.setAttribute('aria-pressed', String(on));
        wrap.classList.toggle('stories-matrix--notes', on);
      }}, el('span', {class: 'stories-toggle-mark', html: glyph('check')}), 'Show notes');
      const wrap = el('div', {class: 'stories-matrix-wrap'},
        el('div', {class: 'stories-matrix-tools'},
          el('span', {class: 'stories-matrix-legend'}, ...Object.entries(LEVELS).map(([level, label]) => el('span', {class: `stories-cell-level stories-cell--${level}`}, el('span', {html: glyph(LEVEL_ICON[level])}), label))),
          notesToggle),
        el('div', {class: 'stories-matrix-scroll'},
          el('table', {class: 'stories-matrix'},
            el('caption', {class: 'dm-sr-only'}, 'Platform needs against each approach'),
            el('thead', {}, el('tr', {}, el('th', {scope: 'col'}, 'Need'), ...fork.options.map(o => el('th', {scope: 'col', class: 'stories-mcol', dataset: {col: o.id}}, el('span', {}, approachLabel(o.id)), el('small', {class: 'stories-mcol-state'}))))),
            el('tbody', {}, ...needs.map(n => el('tr', {}, el('th', {scope: 'row'}, needHead(n)), ...fork.options.map(o => matrixCell(n, o))))))));
      return ctx.live(wrap, () => {
        const key = approach();
        wrap.querySelectorAll('[data-col]').forEach(node => node.classList.toggle('stories-col--on', node.dataset.col === key));
        wrap.querySelectorAll('.stories-mcol').forEach(node => {
          node.querySelector('.stories-mcol-state').textContent = node.dataset.col === key ? decided() ? 'Chosen' : 'Assumed' : '';
        });
      });
    };
    const platformSection = () => {
      if (!platform) return ctx.emptyState({title: 'No platform decision yet', body: 'Add a platform block to stories.json: a fork question, the platform needs and how each approach supports them.'});
      const status = el('span', {class: 'dm-status'});
      const gaps = el('div', {class: 'stories-gaps', 'aria-live': 'polite'});
      const head = el('div', {class: 'stories-platform-head'},
          el('div', {class: 'stories-platform-q'},
            el('span', {class: 'stories-platform-tags'}, el('span', {class: 'dm-tag dm-tag--fork'}, 'Fork'), el('code', {class: 'dm-q-id'}, fork.id), status),
            el('h4', {}, fork.q),
            el('p', {}, fork.decides)),
          el('button', {type: 'button', class: 'dm-button', onclick: () => ctx.openQuestion(fork)}, el('span', {html: ctx.icon('note')}), el('span', {}, 'Note or other answer')));
      const card = el('div', {class: 'stories-platform'},
        head,
        platform.summary ? el('p', {class: 'stories-platform-summary'}, platform.summary) : null,
        el('div', {class: 'stories-platform-body'},
          ctx.forkImpact(fork),
          el('div', {class: 'stories-platform-side'},
            gaps,
            platform.desktop ? el('p', {class: 'stories-platform-desktop'}, el('span', {html: glyph('monitor')}), el('span', {}, platform.desktop)) : null)),
        matrix());
      if (platform.id) ctx.registerElement(platform.id, head, {label: platform.label ?? 'Platform decision'});
      head.addEventListener('mouseenter', () => ctx.highlight(fork.targets));
      head.addEventListener('mouseleave', () => ctx.clearHighlight());
      return ctx.live(card, () => {
        const key = approach();
        status.className = `dm-status ${decided() ? 'dm-status--done' : key ? 'dm-status--assumed' : 'dm-status--open'}`;
        status.textContent = decided() ? `Chosen: ${approachLabel(key)}` : key ? `Assuming ${approachLabel(key)}` : 'Open';
        const no = needs.filter(n => supportOf(n, key)?.level === 'no');
        const partial = needs.filter(n => supportOf(n, key)?.level === 'partial');
        const hit = stories.filter(s => gapsOf(s).length > 0);
        gaps.replaceChildren(...[
          el('p', {class: 'stories-gaps-head'}, el('b', {}, approachLabel(key)), decided() ? ' (chosen)' : ' (assumed)'),
          el('p', {class: 'stories-gaps-count'},
            el('span', {class: 'stories-cell--yes'}, `${needs.length - no.length - partial.length} supported`), ' · ',
            el('span', {class: 'stories-cell--partial'}, `${partial.length} partial`), ' · ',
            el('span', {class: 'stories-cell--no'}, `${no.length} not supported`)),
          no.length ? el('div', {class: 'stories-gaps-list'}, el('span', {class: 'dm-q-label'}, 'Not supported'), ...no.map(needChip)) : null,
          partial.length ? el('div', {class: 'stories-gaps-list'}, el('span', {class: 'dm-q-label'}, 'Partial'), ...partial.map(needChip)) : null,
          el('p', {class: 'stories-gaps-foot'}, hit.length ? `${plural(hit.length, 'story depends', 'stories depend')} on something this approach cannot do.` : 'Every story is covered by this approach.')
        ].filter(Boolean));
      });
    };

    const device = {current: readDevice()};
    root.dataset.device = device.current;
    const fit = () => root.querySelectorAll('.stories-stage-art').forEach(art => art.style.setProperty('--stories-fit', String(Math.min(1, Math.max(art.clientWidth - STAGE_PAD, 200) / DESKTOP_W))));
    const deviceButtons = DEVICES.map(([value, label, icon]) => el('button', {
      type: 'button',
      class: 'dm-seg-button stories-device-button',
      dataset: {value},
      'aria-pressed': String(value === device.current),
      onclick: () => setDevice(value)
    }, el('span', {html: glyph(icon)}), label));
    const setDevice = value => {
      device.current = value;
      root.dataset.device = value;
      pressed(deviceButtons, value);
      saveDevice(value);
      requestAnimationFrame(fit);
    };
    const scaled = (node, kind, label = null) => el('div', {
      class: `stories-scale stories-scale--${kind} stories-dev--${kind}`,
      ...(label ? {role: 'img', 'aria-label': label} : {'aria-hidden': 'true'})
    }, node);

    const groups = [
      ...flows.map(f => ({key: f.id, flow: f, list: views.filter(v => v.flow === f.id)})),
      ...(views.some(v => !flowById.has(v.flow)) ? [{key: '', flow: {label: 'Other views'}, list: views.filter(v => !flowById.has(v.flow))}] : [])
    ];
    const groupOf = v => flowById.has(v.flow) ? v.flow : '';
    const stages = new Map(groups.map(group => [group.key, el('div', {class: 'stories-stage', hidden: true})]));
    const selected = {view: null};

    const thumbs = new Map(views.map(v => {
      const served = storiesOfView(v.id);
      const gap = el('span', {class: 'stories-gap'});
      const button = el('button', {
        type: 'button',
        class: 'stories-thumb',
        'aria-expanded': 'false',
        'aria-label': `${v.label}: show the mock-up, serves ${plural(served.length, 'story', 'stories')}`,
        onclick: () => selected.view === v ? closeStage() : select(v)
      },
      el('span', {class: 'stories-thumb-art'}, scaled(kit.frame(v.mobile, 'mobile', pathOf(v)).node, 'mobile'), scaled(kit.frame(v.desktop, 'desktop', pathOf(v)).node, 'desktop')),
      el('span', {class: 'stories-thumb-cap'},
        el('b', {}, v.label),
        el('span', {class: 'stories-thumb-meta'}, el('span', {}, plural(served.length, 'story', 'stories')), ...needsOf(v).map(n => el('span', {class: 'stories-need-dot', title: n.label, html: glyph(n.icon)}))),
        gap));
      ctx.registerElement(v.id, button, {label: v.label, reveal: () => select(v, {scroll: false})});
      lightOn(button, () => [ref(v.id), ...served.map(s => ref(s.id)), ...(v.needs ?? []).map(ref)]);
      return [v.id, ctx.live(button, () => {
        const gaps = gapsOf(v);
        gap.hidden = !gaps.length;
        gap.textContent = gaps.length ? `Gap on ${approachLabel(approach())}` : '';
      })];
    }));

    const notesBlock = (notes, kind) => notes.length ? el('section', {class: `dm-drawer-section stories-dev--${kind}`}, el('h3', {}, 'Notes on this layout'), el('ol', {class: 'stories-notes'}, ...notes.map(text => el('li', {}, text)))) : null;
    const stageContent = v => {
      const at = views.indexOf(v);
      const served = storiesOfView(v.id);
      const mobile = kit.frame(v.mobile, 'mobile', pathOf(v));
      const desktop = kit.frame(v.desktop, 'desktop', pathOf(v));
      const flow = flowById.get(v.flow);
      return el('div', {class: 'stories-stage-inner'},
        el('div', {class: 'stories-stage-art'}, scaled(mobile.node, 'mobile', `${v.label}, mobile wireframe`), scaled(desktop.node, 'desktop', `${v.label}, desktop wireframe`)),
        el('div', {class: 'stories-stage-info'},
          el('div', {class: 'stories-stage-nav'},
            el('span', {class: 'stories-stage-flow'}, flow?.label ?? 'View', ` · ${at + 1} of ${views.length}`),
            el('span', {class: 'stories-stage-buttons'},
              el('button', {type: 'button', class: 'dm-icon-button', 'aria-label': 'Previous view', disabled: at <= 0, onclick: () => select(views[at - 1])}, el('span', {html: glyph('back')})),
              el('button', {type: 'button', class: 'dm-icon-button', 'aria-label': 'Next view', disabled: at >= views.length - 1, onclick: () => select(views[at + 1])}, el('span', {html: glyph('chevron')})),
              el('button', {type: 'button', class: 'dm-icon-button', 'aria-label': 'Close the mock-up', onclick: closeStage, html: ctx.icon('close')}))),
          el('h4', {class: 'stories-stage-title'}, v.label),
          v.what ? el('p', {class: 'stories-stage-what'}, v.what) : null,
          block(`Serves ${plural(served.length, 'story', 'stories')}`, storyLinks(served)),
          block('Permissions and platform needs', needList(needsOf(v))),
          notesBlock(mobile.notes, 'mobile'),
          notesBlock(desktop.notes, 'desktop'),
          qsOf(v).length ? block('Questions', ctx.questionList(qsOf(v))) : null));
    };
    const select = (v, {scroll = true} = {}) => {
      selected.view = v;
      stages.forEach((stage, key) => {
        stage.hidden = key !== groupOf(v);
        stage.replaceChildren(...(key === groupOf(v) ? [stageContent(v)] : []));
      });
      thumbs.forEach((node, id) => {
        node.classList.toggle('stories-thumb--on', id === v.id);
        node.setAttribute('aria-expanded', String(id === v.id));
      });
      requestAnimationFrame(fit);
      if (scroll) requestAnimationFrame(() => stages.get(groupOf(v)).scrollIntoView({block: 'nearest', behavior: motion()}));
    };
    const closeStage = () => {
      const was = selected.view;
      selected.view = null;
      stages.forEach(stage => {
        stage.hidden = true;
        stage.replaceChildren();
      });
      thumbs.forEach(node => {
        node.classList.remove('stories-thumb--on');
        node.setAttribute('aria-expanded', 'false');
      });
      if (was) thumbs.get(was.id)?.focus({preventScroll: true});
    };
    const flowSection = group => {
      const head = el('header', {class: 'stories-flow-head'},
        el('h4', {}, group.flow.label),
        el('span', {class: 'stories-flow-count'}, plural(group.list.length, 'view')),
        group.flow.what ? el('p', {}, group.flow.what) : null);
      if (group.flow.id) ctx.registerElement(group.flow.id, head, {label: group.flow.label});
      if (group.flow.id) lightOn(head, () => [ref(group.flow.id), ...group.list.map(v => ref(v.id))]);
      return el('section', {class: 'stories-flow'}, head, el('div', {class: 'stories-thumbs'}, ...group.list.map(v => thumbs.get(v.id))), stages.get(group.key));
    };

    const section = (key, title, meta, body, actions = null) => ctx.collapsible({title, meta, actions, open: true, level: 3, id: `stories-${key}`, className: `stories-section stories-section--${key}`, body});
    const personaSection = section('personas', 'Personas', el('span', {}, `${plural(personas.length, 'persona')}, internal staff included`),
      personas.length ? el('div', {class: 'stories-personas'}, ...personas.map(personaCard)) : ctx.emptyState({title: 'No personas yet'}));
    const storySection = section('capabilities', 'Capabilities and stories', countNode,
      el('div', {class: 'stories-capabilities'},
        el('div', {class: 'stories-areas'}, ...areas.map(areaCard)),
        el('div', {class: 'stories-filters'},
          el('div', {class: 'stories-pchips', role: 'group', 'aria-label': 'Filter stories by persona'}, ...personaButtons),
          el('div', {class: 'stories-filter-end'},
            el('div', {class: 'dm-seg', role: 'group', 'aria-label': 'Filter stories by priority'}, ...priorityButtons),
            blockedButton,
            el('button', {type: 'button', class: 'dm-button dm-button--quiet', onclick: () => setAll(true)}, 'Expand all'),
            el('button', {type: 'button', class: 'dm-button dm-button--quiet', onclick: () => setAll(false)}, 'Collapse all'))),
        noMatch,
        el('div', {class: 'stories-area-list'}, ...areas.map(area => areaNodes.get(area.id)))));
    const platformNode = section('platform', 'Platform', el('span', {}, 'mobile first: what the web covers and what needs a native app'), platformSection());
    const viewSection = section('views', 'Views', el('span', {}, `${plural(views.length, 'view')} in ${plural(flows.length, 'flow')}`),
      el('div', {class: 'stories-views'},
        el('p', {class: 'stories-views-intro'}, 'Low-fidelity wireframes of every view. Click one to open it full size with the stories it serves, the permissions it asks for and the notes pinned on it.'),
        ...groups.map(flowSection)),
      el('div', {class: 'dm-seg', role: 'group', 'aria-label': 'Show mock-ups as'}, ...deviceButtons));

    const glanceValue = el('span', {class: 'stories-glance-value'});
    const glanceSub = el('span', {class: 'stories-glance-sub'});
    ctx.live(glanceValue, () => {
      glanceValue.textContent = fork ? approachLabel(approach()) : 'Not set';
      glanceSub.textContent = fork ? decided() ? 'chosen' : 'assumed until answered' : 'add a platform fork';
    });
    const glanceItem = (label, value, sub, target) => el('button', {
      type: 'button',
      class: 'stories-glance-item',
      onclick: () => {
        target.dmSetOpen(true);
        scrollToNode(target);
      }
    }, el('span', {class: 'stories-glance-label'}, label), value, sub);
    const glance = el('nav', {class: 'stories-glance', 'aria-label': 'Users and stories at a glance'},
      glanceItem('Personas', el('span', {class: 'stories-glance-value'}, String(personas.length)), el('span', {class: 'stories-glance-sub'}, `${personas.filter(p => p.kind === 'operator').length} internal`), personaSection),
      glanceItem('Stories', el('span', {class: 'stories-glance-value'}, String(stories.length)), el('span', {class: 'stories-glance-sub'}, `${stories.filter(s => s.priority === 'must').length} must, in ${plural(areas.length, 'area')}`), storySection),
      glanceItem('Platform', glanceValue, glanceSub, platformNode),
      glanceItem('Views', el('span', {class: 'stories-glance-value'}, String(views.length)), el('span', {class: 'stories-glance-sub'}, 'mobile and desktop mock-ups'), viewSection));

    root.append(...[
      ctx.tabHeader({title: TITLE, lede: data.lede ?? LEDE, aside: own.length ? ctx.progress(own) : null}),
      glance,
      personaSection,
      storySection,
      platformNode,
      viewSection,
      own.length ? section('questions', 'Questions on this tab', ctx.progress(own), ctx.questionList(own, {groupBy: 'category', filters: true})) : null,
    ].filter(Boolean));

    ctx.live(countNode, applyFilter);
    new ResizeObserver(fit).observe(root);
    ctx.onShow(() => requestAnimationFrame(fit));
  };

  DesignMap.registerTab({key: KEY, title: TITLE, render});
})();
