const DesignMap = (() => {
  const TAB_DEFS = new Map();
  const registerTab = def => {
    TAB_DEFS.set(def.key, def);
  };

  const ESCAPES = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};
  const esc = text => String(text ?? '').replace(/[&<>"']/g, ch => ESCAPES[ch]);

  const ICONS = {
    chevron: '<path d="M6 9l6 6 6-6"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
    fork: '<circle cx="6" cy="5" r="2"/><circle cx="18" cy="5" r="2"/><circle cx="12" cy="19" r="2"/><path d="M6 7v1a4 4 0 0 0 4 4h4a4 4 0 0 0 4-4V7M12 12v5"/>',
    note: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h5"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
    empty: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16M9 14h6"/>'
  };
  const svg = (body, cls = '') => `<svg class="dm-icon ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;
  const icon = (name, cls = '') => svg(ICONS[name] ?? '', cls);

  const applyProp = (node, key, value) => {
    if (value === null || value === undefined || value === false) return;
    if (key === 'class') node.className = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value);
    else if (key === 'html') node.innerHTML = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key in node && !key.includes('-')) node[key] = value;
    else node.setAttribute(key, value === true ? '' : String(value));
  };
  const el = (tag, props = {}, ...children) => {
    const node = document.createElement(tag);
    Object.entries(props ?? {}).forEach(([key, value]) => applyProp(node, key, value));
    node.append(...children.flat(Infinity).filter(child => child !== null && child !== undefined && child !== false).map(child => child instanceof Node ? child : document.createTextNode(String(child))));
    return node;
  };

  const counter = {n: 0};
  const uid = prefix => `${prefix}-${++counter.n}`;
  const nowIso = () => new Date().toISOString();
  const time = iso => Date.parse(iso ?? '') || 0;
  const parseRef = ref => {
    const at = String(ref).indexOf(':');
    return at < 0 ? {tab: String(ref), id: ''} : {tab: ref.slice(0, at), id: ref.slice(at + 1)};
  };
  const motion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  const capital = text => text ? `${text.charAt(0).toUpperCase()}${text.slice(1)}` : '';
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

  const liveBindings = new Set();
  const live = (node, update) => {
    liveBindings.add({node, update, mounted: false});
    update();
    return node;
  };
  const refreshLive = () => liveBindings.forEach(binding => {
    if (binding.mounted && !binding.node.isConnected) {
      liveBindings.delete(binding);
      return;
    }
    binding.mounted = binding.mounted || binding.node.isConnected;
    binding.update();
  });
  const disclose = ({toggle, body, node = null, fill = null}) => {
    const filled = {done: !fill};
    const setOpen = next => {
      if (next && !filled.done) {
        filled.done = true;
        body.append(fill());
      }
      body.hidden = !next;
      toggle.setAttribute('aria-expanded', String(next));
      node?.classList.toggle('dm-is-open', next);
    };
    toggle.addEventListener('click', () => setOpen(body.hidden));
    return setOpen;
  };
  const releaseLive = container => liveBindings.forEach(binding => {
    if (container.contains(binding.node)) liveBindings.delete(binding);
  });

  const normaliseQuestion = (question, tab) => ({
    kind: 'question',
    importance: 3,
    options: [],
    targets: [],
    depends: [],
    ...question,
    tab
  });
  const isDecision = q => q?.tier === 'decision';
  const compareKeys = (ka, kb) => {
    const at = ka.findIndex((value, i) => value !== kb[i]);
    if (at < 0) return 0;
    return ka[at] < kb[at] ? -1 : 1;
  };
  const unique = items => [...new Set(items)];
  const hasAnswer = answer => Boolean(answer.choice) || answer.text.trim().length > 0;
  const choiceFrom = (state, answer) => state.key === 'answered' ? answer.choice || null : state.key === 'settled' ? state.choice : null;

  const createQuestions = (map, tabs) => {
    const list = tabs.flatMap(({key, data}) => (data?.questions ?? []).map(q => normaliseQuestion(q, key)));
    const byId = new Map(list.map(q => [q.id, q]));
    const position = new Map(list.map((q, i) => [q.id, i]));
    const firstRank = new Map((map.first ?? []).map((id, i) => [id, i]));
    const categories = map.categories ?? [];
    const rankKey = q => [isDecision(q) ? 0 : 1, firstRank.get(q.id) ?? Infinity, -q.importance, q.kind === 'fork' ? 0 : 1, position.get(q.id)];
    const compare = (a, b) => compareKeys(rankKey(a), rankKey(b));
    const resolve = item => typeof item === 'string' ? byId.get(item) : item;
    const resolveAll = items => (items ?? list).map(resolve).filter(Boolean);
    return {
      get: id => byId.get(id),
      all: () => list,
      resolve,
      firstRank: id => firstRank.get(id) ?? Infinity,
      decisions: items => resolveAll(items).filter(isDecision),
      assumptions: items => resolveAll(items).filter(q => !isDecision(q)),
      position: id => position.get(id) ?? Infinity,
      forTab: key => list.filter(q => q.tab === key),
      targeting: ref => list.filter(q => q.targets.includes(ref)),
      changing: ref => list.filter(q => q.options.some(o => (o.changes ?? []).includes(ref))),
      ranked: items => (items ?? list).map(resolve).filter(Boolean).sort(compare),
      option: (qid, oid) => byId.get(qid)?.options.find(o => o.id === oid),
      categories,
      category: key => categories.find(c => c.key === key)
    };
  };

  const EMPTY_ANSWER = Object.freeze({choice: null, text: '', updated_at: null});
  const mergeAnswers = (...sources) => sources.reduce(
    (merged, source) => Object.entries(source ?? {}).reduce(
      (out, [id, answer]) => time(answer?.updated_at) >= time(out[id]?.updated_at) ? {...out, [id]: answer} : out,
      merged
    ),
    {}
  );

  const createAnswers = ({mapId, embedded, persist, onStatus, onChange}) => {
    const storageKey = `design-map:${mapId}:answers`;
    const readLocal = () => {
      try {
        return JSON.parse(localStorage.getItem(storageKey) ?? 'null')?.answers ?? {};
      } catch {
        return {};
      }
    };
    const store = {answers: mergeAnswers(readLocal(), embedded?.answers), timer: null, pending: false, version: 0};
    const doc = () => ({map: mapId, updated_at: nowIso(), answers: store.answers});
    const writeLocal = () => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(doc()));
        return true;
      } catch {
        return false;
      }
    };
    const send = keepalive => fetch('/answers', {
      method: 'PUT',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(doc()),
      keepalive
    });
    const save = async () => {
      store.pending = false;
      onStatus('saving');
      try {
        const res = await send(false);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        onStatus('saved');
      } catch {
        onStatus('error');
        store.pending = true;
        store.timer = setTimeout(save, 4000);
      }
    };
    const schedule = () => {
      clearTimeout(store.timer);
      store.pending = true;
      store.timer = setTimeout(save, 600);
    };
    const persistChange = () => {
      const stored = writeLocal();
      if (persist === 'server') schedule();
      else onStatus(stored ? 'local' : 'unsaved');
    };
    const get = id => ({...EMPTY_ANSWER, ...store.answers[id], text: store.answers[id]?.text ?? ''});
    const isAnswered = id => hasAnswer(get(id));
    const set = (id, patch) => {
      const next = {...get(id), ...patch, updated_at: nowIso()};
      store.answers = {...store.answers, [id]: next};
      store.version += 1;
      persistChange();
      onChange();
    };
    window.addEventListener('pagehide', () => {
      if (persist === 'server' && store.pending) send(true).catch(() => null);
    });
    const start = () => {
      writeLocal();
      if (persist === 'server' && JSON.stringify(store.answers) !== JSON.stringify(embedded?.answers ?? {})) schedule();
      else onStatus(persist === 'server' ? 'saved' : 'local');
    };
    return {get, set, isAnswered, doc, start, version: () => store.version};
  };

  const STATE_ORDER = ['live', 'waiting', 'answered', 'settled', 'moot', 'assumed'];
  const MOVES = {
    settles: (was, key) => key === 'settled' && was !== 'settled',
    rulesOut: (was, key) => key === 'moot' && was !== 'moot',
    unlocks: (was, key) => was === 'waiting' && ['live', 'assumed'].includes(key),
    reopened: (was, key) => ['settled', 'moot'].includes(was) && ['live', 'waiting', 'assumed'].includes(key)
  };
  const keysOf = states => new Map([...states].map(([id, s]) => [id, s.key]));
  const transitions = (id, before, after) => Object.fromEntries(Object.entries(MOVES).map(([name, test]) => [
    name,
    [...after].filter(([qid, key]) => qid !== id && test(before.get(qid), key)).map(([qid]) => qid)
  ]));

  const createFlow = (questions, answers) => {
    const list = questions.all();
    const dependants = new Map(list.map(q => [q.id, list.filter(d => d.depends.some(dep => dep.question === q.id))]));
    const settlements = list.flatMap(q => q.options.flatMap(o => Object.entries(o.settles ?? {}).map(([target, to]) => ({source: q.id, option: o.id, target, to}))));
    const settlersOf = new Map(list.map(q => [q.id, settlements.filter(s => s.target === q.id)]));
    const memo = {version: -1, states: new Map()};

    const evaluate = get => {
      const states = new Map();
      const visiting = new Set();
      const stateOf = id => {
        if (states.has(id)) return states.get(id);
        if (visiting.has(id) || !questions.get(id)) return {key: 'waiting', on: []};
        visiting.add(id);
        const result = decide(questions.get(id));
        visiting.delete(id);
        states.set(id, result);
        return result;
      };
      const choiceOf = id => choiceFrom(stateOf(id), get(id));
      const rulesOut = dep => Boolean(dep.is) && (stateOf(dep.question).key === 'moot' || (choiceOf(dep.question) !== null && !dep.is.includes(choiceOf(dep.question))));
      const holds = dep => stateOf(dep.question).key !== 'moot' && choiceOf(dep.question) === null;
      const decide = q => {
        if (hasAnswer(get(q.id))) return {key: 'answered'};
        const ruled = q.depends.find(rulesOut);
        if (ruled) return {key: 'moot', by: ruled.question};
        const settler = settlersOf.get(q.id).find(s => choiceOf(s.source) === s.option);
        if (settler) return {key: 'settled', by: settler.source, choice: settler.to};
        const on = q.depends.filter(holds).map(dep => dep.question);
        if (on.length) return {key: 'waiting', on};
        return {key: isDecision(q) ? 'live' : 'assumed'};
      };
      list.forEach(q => stateOf(q.id));
      return states;
    };
    const states = () => {
      const version = answers.version();
      if (memo.version !== version) Object.assign(memo, {version, states: evaluate(answers.get)});
      return memo.states;
    };
    const state = item => states().get(questions.resolve(item)?.id) ?? {key: 'live'};
    const resolved = id => choiceFrom(state(id), answers.get(id));
    const effective = id => resolved(id) ?? questions.get(id)?.default ?? null;
    const isOpen = item => {
      const q = questions.resolve(item);
      return isDecision(q) && ['live', 'waiting'].includes(state(q).key);
    };
    const isDone = item => ['answered', 'settled', 'moot'].includes(state(item).key);
    const isOverridden = item => {
      const q = questions.resolve(item);
      return Boolean(q) && !isDecision(q) && answers.isAnswered(q.id);
    };

    const closure = (from, step) => {
      const grow = (seen, frontier) => {
        const next = unique(frontier.flatMap(step)).filter(id => id !== from && !seen.has(id));
        return next.length ? grow(new Set([...seen, ...next]), next) : seen;
      };
      return [...grow(new Set(), [from])];
    };
    const pending = ids => ids.filter(id => state(id).key !== 'answered');
    const dependantIds = id => (dependants.get(id) ?? []).map(q => q.id);
    const settleTargets = id => (questions.get(id)?.options ?? []).flatMap(o => Object.keys(o.settles ?? {}));
    const reach = id => pending(closure(id, d => [...dependantIds(d), ...settleTargets(d)])).length;
    const unlocks = id => pending(closure(id, dependantIds));
    const snapshot = () => keysOf(states());
    const preview = (id, oid) => transitions(id, snapshot(), keysOf(evaluate(qid => qid === id ? {choice: oid, text: '', updated_at: null} : answers.get(qid))));
    const impact = id => {
      const previews = (questions.get(id)?.options ?? []).map(o => preview(id, o.id));
      return {
        unlocks: unlocks(id),
        settles: unique(previews.flatMap(p => p.settles)),
        rulesOut: unique(previews.flatMap(p => p.rulesOut))
      };
    };
    const rankKey = q => [questions.firstRank(q.id), -reach(q.id), -q.importance, q.id];
    const next = () => list
      .filter(q => isDecision(q) && state(q).key === 'live')
      .map(q => ({q, key: rankKey(q)}))
      .sort((a, b) => compareKeys(a.key, b.key))
      .map(entry => entry.q);
    const byState = items => [...items].sort((a, b) => compareKeys(
      [STATE_ORDER.indexOf(state(a).key), questions.position(a.id)],
      [STATE_ORDER.indexOf(state(b).key), questions.position(b.id)]
    ));
    return {state, resolved, effective, isOpen, isDone, isOverridden, impact, preview, next, byState, snapshot};
  };

  const boot = payload => {
    const map = payload.map;
    const tabs = payload.tabs;
    const order = tabs.map(t => t.key);
    const persist = payload.persist === 'server' && location.protocol.startsWith('http') ? 'server' : 'file';
    const panels = new Map();
    const tabButtons = new Map();
    const showHooks = new Map(order.map(key => [key, new Set()]));
    const elements = new Map();
    const view = {active: null};
    const questions = createQuestions(map, tabs);
    const concernIndex = payload.concerns ?? {};
    const titleOf = key => TAB_DEFS.get(key)?.title ?? key;

    const statusNode = el('span', {class: 'dm-save', 'aria-live': 'polite'});
    const STATUS = {
      saving: ['Saving', 'dm-save--busy'],
      saved: ['Saved to answers.json', 'dm-save--ok'],
      error: ['Not saved, retrying', 'dm-save--error'],
      local: ['Saved in this browser', 'dm-save--ok'],
      unsaved: ['Browser storage is off: download your answers', 'dm-save--error']
    };
    const setStatus = key => {
      const [text, cls] = STATUS[key];
      statusNode.className = `dm-save ${cls}`;
      statusNode.innerHTML = `${icon(key === 'error' || key === 'unsaved' ? 'alert' : 'check')}<span>${esc(text)}</span>`;
    };
    const store = createAnswers({mapId: map.id, embedded: payload.answers, persist, onStatus: setStatus, onChange: refreshLive});
    const flow = createFlow(questions, store);
    const answers = {...store, effective: flow.effective, resolved: flow.resolved, state: flow.state, isOpen: flow.isOpen, isDone: flow.isDone, isOverridden: flow.isOverridden};

    const toastNode = document.getElementById('dm-toast');
    const toastState = {timer: null};
    const toast = message => {
      toastNode.textContent = message;
      toastNode.classList.add('dm-show');
      clearTimeout(toastState.timer);
      toastState.timer = setTimeout(() => toastNode.classList.remove('dm-show'), 2200);
    };

    const elementLabel = ref => elements.get(ref)?.label ?? parseRef(ref).id;
    const registerElement = (tab, id, node, meta = {}) => {
      const ref = `${tab}:${id}`;
      node.dataset.dmEl = ref;
      elements.set(ref, {ref, tab, id, node, label: meta.label ?? id, reveal: meta.reveal ?? null});
      return ref;
    };
    const litState = {lit: [], within: [], panels: []};
    const registeredAncestors = node => {
      const parent = node.parentElement?.closest('[data-dm-el]');
      return parent ? [parent, ...registeredAncestors(parent)] : [];
    };
    const highlight = (refs, {scope = 'all', tab = null} = {}) => {
      const home = tab ?? view.active;
      const lit = unique(refs ?? []).filter(ref => scope !== 'tab' || parseRef(ref).tab === home).map(ref => elements.get(ref)).filter(Boolean);
      const nodes = lit.map(entry => entry.node);
      const within = unique(nodes.flatMap(registeredAncestors));
      const dimmed = unique(lit.map(entry => panels.get(entry.tab))).filter(Boolean);
      litState.lit.forEach(node => node.classList.remove('dm-lit'));
      litState.within.forEach(node => node.classList.remove('dm-lit-within'));
      litState.panels.forEach(panel => panel.classList.remove('dm-dim'));
      nodes.forEach(node => node.classList.add('dm-lit'));
      within.forEach(node => node.classList.add('dm-lit-within'));
      dimmed.forEach(panel => panel.classList.add('dm-dim'));
      Object.assign(litState, {lit: nodes, within, panels: dimmed});
    };
    const flash = node => {
      node.classList.remove('dm-flash');
      void node.offsetWidth;
      node.classList.add('dm-flash');
      setTimeout(() => node.classList.remove('dm-flash'), 1700);
    };
    const openAncestors = node => {
      const parent = node.parentElement?.closest('.dm-collapse');
      if (!parent) return;
      parent.dmSetOpen?.(true);
      openAncestors(parent);
    };

    const tooltipNode = document.getElementById('dm-tooltip');
    const tip = {anchor: null};
    const isBoxed = anchor => typeof anchor?.getBoundingClientRect === 'function';
    const anchorRect = anchor => isBoxed(anchor)
      ? anchor.getBoundingClientRect()
      : {left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y};
    const placeTooltip = anchor => {
      const r = anchorRect(anchor);
      const w = tooltipNode.offsetWidth;
      const h = tooltipNode.offsetHeight;
      const left = r.right + 12 + w < innerWidth ? r.right + 12 : Math.max(8, r.left - w - 12);
      const top = Math.max(8, Math.min(r.top, innerHeight - h - 8));
      Object.assign(tooltipNode.style, {left: `${left}px`, top: `${top}px`});
    };
    const tooltip = {
      show: (anchor, content) => {
        tip.anchor = anchor;
        tooltipNode.replaceChildren(content instanceof Node ? content : document.createTextNode(String(content)));
        tooltipNode.classList.add('dm-show');
        placeTooltip(anchor);
      },
      hide: () => {
        tip.anchor = null;
        tooltipNode.classList.remove('dm-show');
      },
      attach: (anchor, content) => {
        const show = () => tooltip.show(anchor, content());
        ['mouseenter', 'focus'].forEach(type => anchor.addEventListener(type, show));
        ['mouseleave', 'blur'].forEach(type => anchor.addEventListener(type, tooltip.hide));
        return anchor;
      }
    };
    window.addEventListener('scroll', () => {
      if (isBoxed(tip.anchor)) placeTooltip(tip.anchor);
      else if (tip.anchor) tooltip.hide();
    }, {passive: true, capture: true});

    const drawerNode = document.getElementById('dm-drawer');
    const drawerTitle = document.getElementById('dm-drawer-title');
    const drawerKicker = document.getElementById('dm-drawer-kicker');
    const drawerBody = document.getElementById('dm-drawer-body');
    const drawerClose = document.getElementById('dm-drawer-close');
    drawerClose.innerHTML = icon('close');
    const drawerState = {opener: null, onClose: null, key: null, timer: null};
    const releaseDrawer = () => {
      releaseLive(drawerKicker);
      releaseLive(drawerBody);
    };
    const drawer = {
      open: ({title, kicker = null, body, onClose = null, key = null}) => {
        const previous = drawerState.onClose;
        drawerState.onClose = null;
        previous?.();
        clearTimeout(drawerState.timer);
        releaseDrawer();
        drawerState.opener = drawerNode.contains(document.activeElement) ? drawerState.opener : document.activeElement;
        drawerState.onClose = onClose;
        drawerState.key = key;
        drawerTitle.textContent = title;
        drawerKicker.replaceChildren(...[kicker].flat().filter(Boolean).map(k => k instanceof Node ? k : document.createTextNode(String(k))));
        drawerBody.replaceChildren(body);
        drawerBody.scrollTop = 0;
        drawerNode.classList.add('dm-open');
        tooltip.hide();
        requestAnimationFrame(() => drawerTitle.focus({preventScroll: true}));
      },
      close: () => {
        if (!drawerNode.classList.contains('dm-open')) return;
        drawerNode.classList.remove('dm-open');
        const callback = drawerState.onClose;
        drawerState.onClose = null;
        drawerState.key = null;
        callback?.();
        releaseDrawer();
        drawerState.timer = setTimeout(() => {
          if (drawerNode.classList.contains('dm-open')) return;
          drawerKicker.replaceChildren();
          drawerBody.replaceChildren();
        }, 400);
        highlight([]);
        if (drawerState.opener?.isConnected) drawerState.opener.focus({preventScroll: true});
      },
      isOpen: key => drawerNode.classList.contains('dm-open') && (key === undefined || drawerState.key === key)
    };
    drawerClose.addEventListener('click', drawer.close);

    const activate = (key, {focus = false, push = true} = {}) => {
      if (!panels.has(key)) return;
      const changed = view.active !== key;
      view.active = key;
      tabButtons.forEach((button, k) => {
        button.setAttribute('aria-selected', String(k === key));
        button.tabIndex = k === key ? 0 : -1;
      });
      panels.forEach((panel, k) => {
        panel.hidden = k !== key;
      });
      if (push && parseRef(decodeURIComponent(location.hash.slice(1))).tab !== key) history.pushState(null, '', `#${key}`);
      if (changed) {
        tooltip.hide();
        highlight([]);
        showHooks.get(key).forEach(fn => fn());
      }
      if (focus) tabButtons.get(key).focus();
    };
    const jump = ref => {
      const {tab, id} = parseRef(ref);
      if (!panels.has(tab)) return;
      activate(tab, {push: false});
      history.replaceState(null, '', `#${id ? `${tab}:${id}` : tab}`);
      const entry = elements.get(ref);
      if (!entry) return;
      openAncestors(entry.node);
      entry.reveal?.();
      requestAnimationFrame(() => {
        entry.node.scrollIntoView({behavior: motion(), block: 'center', inline: 'center'});
        flash(entry.node);
      });
    };
    const route = () => {
      const {tab, id} = parseRef(decodeURIComponent(location.hash.slice(1)));
      const key = panels.has(tab) ? tab : order[0];
      activate(key, {push: false});
      if (id) jump(`${key}:${id}`);
    };

    const tabBadge = key => el('span', {class: 'dm-tab-badge', dataset: {tab: key}}, titleOf(key));
    const pendingChips = {list: [], open: true};
    const paintChip = ({node, label, ref, tab}) => {
      node.classList.toggle('dm-ref--unmapped', !elements.has(ref));
      node.title = `Show ${elementLabel(ref)} on ${titleOf(tab)}`;
      label.textContent = elementLabel(ref);
    };
    const resolveChips = () => {
      pendingChips.open = false;
      pendingChips.list.forEach(paintChip);
      pendingChips.list = [];
    };
    const refChip = (ref, from) => {
      const {tab} = parseRef(ref);
      const label = el('span', {class: 'dm-ref-label'});
      const node = el('button', {
        type: 'button',
        class: 'dm-ref',
        dataset: {ref},
        onclick: event => {
          event.stopPropagation();
          jump(ref);
        },
        onmouseenter: () => highlight([ref]),
        onmouseleave: () => highlight([]),
        onfocus: () => highlight([ref]),
        onblur: () => highlight([])
      }, tab !== from ? tabBadge(tab) : null, label);
      const chip = {node, label, ref, tab};
      paintChip(chip);
      if (pendingChips.open) pendingChips.list.push(chip);
      return node;
    };
    const refList = (refs, from, label) => refs.length ? el('div', {class: 'dm-refs'}, el('span', {class: 'dm-refs-label'}, label), ...refs.map(ref => refChip(ref, from))) : null;

    const importanceMeter = q => el('span', {
      class: 'dm-importance',
      title: `Importance ${q.importance} of 5`,
      'aria-label': `Importance ${q.importance} of 5`,
      html: [1, 2, 3, 4, 5].map(i => `<i class="${i <= q.importance ? 'on' : ''}"></i>`).join('')
    });
    const kindTag = q => q.kind === 'fork' ? el('span', {class: 'dm-tag dm-tag--fork'}, 'Fork') : null;
    const tierTag = q => isDecision(q) ? el('span', {class: 'dm-tag dm-tag--decision'}, 'Decision') : null;
    const optionLabel = (qid, oid) => questions.option(qid, oid)?.label ?? oid;
    const chosenLabel = q => {
      const answer = answers.get(q.id);
      return answer.choice ? optionLabel(q.id, answer.choice) : '';
    };
    const pill = (key, text) => ({key, cls: `dm-status--${key}`, text});
    const statusOf = item => {
      const q = questions.resolve(item);
      if (!q) return pill('open', 'Open');
      const s = flow.state(q);
      if (s.key === 'answered') return pill('done', chosenLabel(q) || 'Answered in note');
      if (s.key === 'moot') return pill('moot', `Ruled out by ${s.by}`);
      if (s.key === 'settled') return pill('settled', `Settled by ${s.by}: ${optionLabel(q.id, s.choice)}`);
      if (isDecision(q)) return s.key === 'waiting' ? pill('waiting', `Waits on ${s.on.join(', ')}`) : pill('open', 'Open');
      return pill('assumed', q.default ? `Assuming ${optionLabel(q.id, q.default)}` : 'Assumed');
    };
    const paintStatus = (node, item, wrap = false) => {
      const state = statusOf(item);
      node.className = `dm-status ${state.cls}${wrap ? ' dm-status--wrap' : ''}`;
      node.title = state.text;
      node.innerHTML = `${state.key === 'done' || state.key === 'settled' ? icon('check') : ''}<span>${esc(state.text)}</span>`;
    };
    const statusPill = (item, {wrap = false} = {}) => {
      const node = el('span', {class: 'dm-status'});
      return live(node, () => paintStatus(node, item, wrap));
    };
    const optionItem = (q, o, group, from, {pick, chosen, extra}) => {
      const inputId = uid('dm-opt');
      const input = el('input', {
        type: 'radio',
        class: 'dm-option-input',
        name: group,
        value: o.id,
        id: inputId,
        onchange: () => pick(o.id)
      });
      const node = el('div', {class: 'dm-option', dataset: {option: o.id}},
        el('label', {class: 'dm-option-choice', for: inputId},
          input,
          el('span', {class: 'dm-option-mark', 'aria-hidden': 'true'}),
          el('span', {class: 'dm-option-main'},
            el('span', {class: 'dm-option-label'}, o.label, q.default === o.id ? el('span', {class: 'dm-option-default'}, isDecision(q) ? 'assumed until decided' : 'assumed') : null),
            o.when ? el('span', {class: 'dm-option-when'}, `Tips this way when ${o.when}.`) : null,
            el('span', {class: 'dm-option-impact'}, o.impact),
            extra ? extra(o) : null)),
        refList(o.changes ?? [], from, 'Changes'));
      const show = () => highlight(o.changes ?? []);
      const restore = () => highlight(q.targets);
      node.addEventListener('mouseenter', show);
      node.addEventListener('mouseleave', restore);
      input.addEventListener('focus', show);
      input.addEventListener('blur', restore);
      return live(node, () => {
        const on = chosen() === o.id;
        input.checked = on;
        node.classList.toggle('dm-is-chosen', on);
      });
    };
    const forkImpact = (item, {from = view.active, pick = null, chosen = null, extra = null} = {}) => {
      const q = questions.resolve(item);
      const group = uid(`dm-q-${q.id}`);
      const handlers = {
        pick: pick ?? (oid => answers.set(q.id, {choice: oid})),
        chosen: chosen ?? (() => answers.get(q.id).choice),
        extra
      };
      return el('div', {class: 'dm-options', role: 'radiogroup', 'aria-label': q.q}, ...q.options.map(o => optionItem(q, o, group, from, handlers)));
    };

    const noteField = q => {
      const fieldId = uid('dm-note');
      const area = el('textarea', {
        class: 'dm-note-input',
        id: fieldId,
        rows: 2,
        placeholder: q.options.length ? 'Add a note, or answer in your own words' : 'Write your answer'
      });
      const pending = {timer: null};
      const commit = () => {
        clearTimeout(pending.timer);
        if (area.value !== answers.get(q.id).text) answers.set(q.id, {text: area.value});
      };
      area.addEventListener('input', () => {
        clearTimeout(pending.timer);
        pending.timer = setTimeout(commit, 350);
      });
      area.addEventListener('blur', commit);
      const node = el('div', {class: 'dm-note'},
        el('label', {class: 'dm-note-label', for: fieldId}, q.options.length ? 'Note or other answer' : 'Your answer'),
        area);
      return live(node, () => {
        if (document.activeElement !== area) area.value = answers.get(q.id).text;
      });
    };

    const isLocked = q => {
      const key = flow.state(q).key;
      return key === 'moot' || (key === 'waiting' && isDecision(q));
    };
    const qLink = id => el('button', {type: 'button', class: 'dm-link dm-q-ref', title: questions.get(id)?.q ?? id, onclick: () => openQuestion(id)}, id);
    const joined = ids => ids.map((id, i) => [i ? ', ' : '', qLink(id)]);
    const resolvedText = id => {
      const choice = flow.resolved(id);
      return choice ? optionLabel(id, choice) : null;
    };
    const stateNote = q => {
      const node = el('p', {class: 'dm-q-state'});
      return live(node, () => {
        const s = flow.state(q);
        const textOnly = s.key === 'waiting' ? s.on.filter(id => answers.isAnswered(id) && !answers.get(id).choice) : [];
        const lines = {
          moot: () => ['Ruled out by ', qLink(s.by), resolvedText(s.by) ? ` (${resolvedText(s.by)})` : '', '. It no longer applies.'],
          settled: () => ['Settled by ', qLink(s.by), ` (${resolvedText(s.by) ?? s.by}): ${optionLabel(q.id, s.choice)}. Choose another option to override it.`],
          waiting: () => [
            isDecision(q) ? 'Waits on ' : `Assuming ${q.default ? optionLabel(q.id, q.default) : 'the default'} until `,
            joined(s.on),
            isDecision(q) ? ' is decided. You can read it now and answer it once it opens.' : ' is decided. You can override it at any time.',
            textOnly.length ? ` ${textOnly.join(', ')} was answered in words only, so the agent will interpret it before this opens.` : ''
          ]
        };
        node.replaceChildren(...(lines[s.key]?.() ?? []).flat(Infinity).filter(part => part !== '').map(part => part instanceof Node ? part : document.createTextNode(part)));
        node.hidden = !lines[s.key];
        node.className = `dm-q-state dm-q-state--${s.key}`;
      });
    };

    const questionCard = (item, {open = false, from = view.active, showTab = false, compact = false} = {}) => {
      const q = questions.resolve(item);
      if (!q) return el('div', {class: 'dm-q dm-q--missing'}, `Unknown question ${item}`);
      const bodyId = uid('dm-qb');
      const status = el('span', {class: 'dm-status'});
      const toggle = el('button', {type: 'button', class: 'dm-q-head', 'aria-expanded': String(open), 'aria-controls': bodyId},
        el('span', {class: 'dm-q-meta'},
          showTab || q.tab !== from ? tabBadge(q.tab) : null,
          el('code', {class: 'dm-q-id'}, q.id),
          tierTag(q),
          kindTag(q),
          importanceMeter(q)),
        el('span', {class: 'dm-q-text'}, q.q),
        el('span', {class: 'dm-q-foot'}, status, el('span', {class: 'dm-q-chevron', html: icon('chevron')})));
      const clear = el('button', {type: 'button', class: 'dm-button dm-button--quiet', onclick: () => answers.set(q.id, {choice: null, text: ''})}, isDecision(q) ? 'Clear answer' : 'Back to the assumption');
      const fields = el('fieldset', {class: 'dm-q-fields'},
        el('legend', {class: 'dm-sr-only'}, `Answer ${q.id}`),
        q.options.length ? forkImpact(q, {from}) : null,
        noteField(q));
      const body = el('div', {class: 'dm-q-body', id: bodyId, hidden: !open},
        el('p', {class: 'dm-q-decides'}, el('span', {class: 'dm-q-label'}, 'Decides'), q.decides),
        q.impact ? whyDisclosure(q) : null,
        q.assume ? el('p', {class: 'dm-q-assume'}, el('span', {class: 'dm-q-label'}, isDecision(q) ? 'Until decided' : 'Assumed'), q.assume) : null,
        stateNote(q),
        fields,
        el('div', {class: 'dm-q-actions'}, refList(q.targets, from, 'Lands on'), clear));
      const node = el('article', {class: `dm-q dm-q--${q.kind} dm-q--${isDecision(q) ? 'decision' : 'assumption'}${compact ? ' dm-q--compact' : ''}${open ? ' dm-is-open' : ''}`, dataset: {q: q.id}}, toggle, body);
      disclose({toggle, body, node});
      node.addEventListener('mouseenter', () => highlight(q.targets));
      node.addEventListener('mouseleave', () => highlight([]));
      node.addEventListener('focusin', event => {
        if (!event.target.closest('.dm-option')) highlight(q.targets);
      });
      node.addEventListener('focusout', event => {
        if (!node.contains(event.relatedTarget)) highlight([]);
      });
      return live(node, () => {
        const done = answers.isAnswered(q.id);
        const key = flow.state(q).key;
        paintStatus(status, q);
        node.classList.toggle('dm-is-answered', done);
        ['moot', 'settled', 'waiting'].forEach(k => node.classList.toggle(`dm-q--${k}`, key === k));
        node.classList.toggle('dm-q--overridden', flow.isOverridden(q));
        fields.disabled = isLocked(q);
        clear.disabled = !done;
      });
    };

    const progress = (items, {label = 'decided'} = {}) => {
      const ids = questions.decisions(items).map(q => q.id);
      const fill = el('span', {class: 'dm-progress-fill'});
      const text = el('span', {class: 'dm-progress-text'});
      const node = el('span', {class: 'dm-progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': ids.length, hidden: ids.length === 0},
        el('span', {class: 'dm-progress-bar'}, fill), text);
      return live(node, () => {
        const done = ids.filter(flow.isDone).length;
        fill.style.width = `${ids.length ? done / ids.length * 100 : 0}%`;
        text.textContent = `${done} of ${ids.length} ${label}`;
        node.setAttribute('aria-valuenow', String(done));
        node.setAttribute('aria-label', `${done} of ${ids.length} decisions resolved`);
        node.classList.toggle('dm-progress--done', ids.length > 0 && done === ids.length);
      });
    };

    const collapsible = ({title, meta = null, actions = null, open = false, level = 3, variant = 'section', body, id = null, className = ''}) => {
      const bodyId = uid('dm-cb');
      const toggle = el('button', {type: 'button', class: 'dm-collapse-toggle', 'aria-expanded': String(open), 'aria-controls': bodyId},
        el('span', {class: 'dm-collapse-chevron', html: icon('chevron')}),
        el('span', {class: 'dm-collapse-title'}, title),
        meta ? el('span', {class: 'dm-collapse-meta'}, meta) : null);
      const content = el('div', {class: 'dm-collapse-body', id: bodyId, hidden: !open});
      const node = el('section', {class: `dm-collapse dm-collapse--${variant}${open ? ' dm-is-open' : ''} ${className}`.trim(), id},
        el('div', {class: 'dm-collapse-head'}, el(`h${level}`, {class: 'dm-collapse-heading'}, toggle), actions ? el('div', {class: 'dm-collapse-actions'}, actions) : null),
        content);
      const lazy = typeof body === 'function';
      if (!lazy) content.append(body);
      const setOpen = disclose({toggle, body: content, node, fill: lazy ? body : null});
      if (open) setOpen(true);
      node.dmSetOpen = setOpen;
      return node;
    };

    const FILTERS = [
      ['all', 'All', () => true],
      ['open', 'Open', q => flow.isOpen(q)],
      ['done', 'Decided', q => isDecision(q) && flow.isDone(q)]
    ];
    const filterBar = (scope, list) => {
      const buttons = FILTERS.map(([key, label]) => el('button', {type: 'button', class: 'dm-seg-button', 'aria-pressed': String(key === 'all'), dataset: {filter: key}}, label));
      const apply = key => {
        const test = FILTERS.find(([k]) => k === key)[2];
        buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.filter === key)));
        scope.querySelectorAll('.dm-q').forEach(card => {
          card.hidden = !test(questions.get(card.dataset.q));
        });
        scope.querySelectorAll('.dm-qgroup').forEach(group => {
          group.hidden = key !== 'all' && ![...group.querySelectorAll('.dm-q')].some(card => !card.hidden);
        });
        scope.dataset.filter = key;
      };
      buttons.forEach(b => b.addEventListener('click', () => apply(b.dataset.filter)));
      return el('div', {class: 'dm-seg', role: 'group', 'aria-label': `Filter ${list.length} decisions`}, ...buttons);
    };
    const assumptionMeta = list => {
      const node = el('span', {class: 'dm-collapse-sub'});
      return live(node, () => {
        const overridden = list.filter(flow.isOverridden).length;
        const ruled = list.filter(q => flow.state(q).key === 'moot').length;
        node.textContent = [`${list.length} taken as given`, overridden ? `${overridden} overridden` : null, ruled ? `${ruled} ruled out` : null].filter(Boolean).join(' · ');
      });
    };
    const questionList = (items, {from = view.active, groupBy = 'none', open = false, groupsOpen = true, filters = false, showTab = false, layout = 'stack'} = {}) => {
      const list = items.map(questions.resolve).filter(Boolean);
      const decisions = flow.byState(list.filter(isDecision));
      const assumptions = list.filter(q => !isDecision(q));
      const cards = qs => el('div', {class: `dm-qlist dm-qlist--${layout}`}, ...qs.map(q => questionCard(q, {open, from, showTab})));
      const byCategory = qs => el('div', {class: 'dm-questions-groups'}, ...questions.categories
        .map(c => [c, qs.filter(q => q.category === c.key)])
        .filter(([, cqs]) => cqs.length)
        .map(([c, cqs]) => collapsible({
          title: c.name,
          meta: el('span', {class: 'dm-collapse-sub'}, String(cqs.length)),
          open: groupsOpen,
          variant: 'group',
          className: 'dm-qgroup',
          body: cards(cqs)
        })));
      const assumptionBlock = assumptions.length ? collapsible({
        title: decisions.length ? 'Assumptions' : `${assumptions.length === 1 ? 'Assumption' : 'Assumptions'}`,
        meta: assumptionMeta(assumptions),
        open: false,
        level: 4,
        variant: 'plain',
        className: 'dm-qgroup dm-assumptions',
        body: () => groupBy === 'category' ? byCategory(assumptions) : cards(assumptions)
      }) : null;
      const scope = el('div', {class: `dm-questions dm-questions--${groupBy}`});
      scope.append(...[
        filters && decisions.length ? el('div', {class: 'dm-questions-tools'}, filterBar(scope, decisions), progress(decisions)) : null,
        decisions.length ? cards(decisions) : null,
        assumptionBlock
      ].filter(Boolean));
      return scope;
    };

    const openQuestion = (item, {from = view.active} = {}) => {
      const q = questions.resolve(item);
      if (!q) return;
      const category = questions.category(q.category);
      drawer.open({
        title: isDecision(q) ? 'Decision' : 'Assumption',
        kicker: [tabBadge(q.tab), category ? el('span', {class: 'dm-kicker-text'}, category.name) : null],
        body: questionCard(q, {open: true, from}),
        key: `question:${q.id}`
      });
      highlight(q.targets);
    };

    const emptyState = ({title, body = '', iconName = 'empty', children = []}) => el('div', {class: 'dm-empty'},
      el('span', {class: 'dm-empty-icon', html: icon(iconName)}),
      el('h3', {class: 'dm-empty-title'}, title),
      body ? el('p', {class: 'dm-empty-body'}, body) : null,
      ...children);

    const tabHeader = ({title, lede = '', aside = null}) => el('div', {class: 'dm-tab-header'},
      el('div', {class: 'dm-tab-header-text'}, el('h2', {class: 'dm-tab-title'}, title), lede ? el('p', {class: 'dm-lede'}, lede) : null),
      aside ? el('div', {class: 'dm-tab-header-aside'}, aside) : null);

    const ledgerRow = (q, from) => {
      const bodyId = uid('dm-lr');
      const answerText = el('span', {class: 'dm-ledger-answer'});
      const tag = el('span', {class: 'dm-tag dm-tag--override'}, 'Overridden');
      const toggle = el('button', {type: 'button', class: 'dm-ledger-row', 'aria-expanded': 'false', 'aria-controls': bodyId},
        el('span', {class: 'dm-ledger-chevron', html: icon('chevron')}),
        el('code', {class: 'dm-q-id'}, q.id),
        el('span', {class: 'dm-ledger-q'}, q.q),
        el('span', {class: 'dm-ledger-end'}, tag, answerText));
      const body = el('div', {class: 'dm-ledger-body', id: bodyId, hidden: true});
      const node = el('li', {class: 'dm-ledger-item'}, toggle, body);
      disclose({toggle, body, node, fill: () => questionCard(q, {open: true, from})});
      toggle.addEventListener('mouseenter', () => highlight(q.targets));
      toggle.addEventListener('mouseleave', () => highlight([]));
      live(node, () => {
        const s = statusOf(q);
        answerText.textContent = s.text;
        answerText.title = s.text;
        answerText.className = `dm-ledger-answer dm-ledger-answer--${s.key}`;
        tag.hidden = !flow.isOverridden(q);
        node.classList.toggle('dm-ledger-item--moot', flow.state(q).key === 'moot');
      });
      return {q, node, text: [q.id, q.q, q.assume ?? '', ...q.options.map(o => o.label)].join(' ').toLowerCase()};
    };
    const ledgerBody = (list, from) => {
      const search = el('input', {type: 'search', class: 'dm-ledger-search', placeholder: 'Search assumptions', 'aria-label': 'Search assumptions'});
      const rows = list.map(q => ledgerRow(q, from));
      const groups = order
        .map(key => [key, rows.filter(r => r.q.tab === key)])
        .filter(([, rs]) => rs.length)
        .map(([key, rs]) => ({
          rows: rs,
          node: el('section', {class: 'dm-ledger-group'},
            el('h4', {class: 'dm-ledger-tab'}, titleOf(key), el('span', {class: 'dm-path-count'}, String(rs.length))),
            el('ul', {class: 'dm-ledger-list'}, ...rs.map(r => r.node)))
        }));
      const empty = el('p', {class: 'dm-ledger-empty', hidden: true}, 'No assumption matches.');
      search.addEventListener('input', () => {
        const term = search.value.trim().toLowerCase();
        rows.forEach(r => {
          r.node.hidden = Boolean(term) && !r.text.includes(term);
        });
        groups.forEach(g => {
          g.node.hidden = g.rows.every(r => r.node.hidden);
        });
        empty.hidden = rows.some(r => !r.node.hidden);
      });
      return el('div', {class: 'dm-ledger'}, search, ...groups.map(g => g.node), empty);
    };
    const assumptionLedger = ({items = null, open = false, from = view.active, title = 'Assumptions'} = {}) => {
      const list = questions.assumptions(items);
      return collapsible({title, meta: assumptionMeta(list), open, className: 'dm-ledger-wrap', body: () => ledgerBody(list, from)});
    };

    const guide = {current: null, skipped: [], history: [], result: null, pending: {for: null, choice: null, text: ''}, view: 'decision', busy: false};
    const pendingFor = id => ({for: id, choice: answers.get(id).choice, text: answers.get(id).text});
    const queue = () => {
      const ready = flow.next().map(q => q.id);
      return [...ready.filter(id => !guide.skipped.includes(id)), ...guide.skipped.filter(id => ready.includes(id))];
    };
    const impactLine = id => {
      const {unlocks, settles, rulesOut} = flow.impact(id);
      const text = [
        unlocks.length ? `unlocks ${plural(unlocks.length, 'question')}` : null,
        settles.length ? `can settle ${settles.length}` : null,
        rulesOut.length ? `can rule out ${rulesOut.length}` : null
      ].filter(Boolean).join(', ');
      return text ? `${capital(text)}.` : 'Nothing else waits on this answer.';
    };
    const shapeList = (shapes, clamp) => el('dl', {class: `dm-why-shapes${clamp ? ' dm-why-shapes--clamp' : ''}`}, ...shapes.flatMap(s => [
      el('dt', {}, s.area),
      clamp
        ? tooltip.attach(el('dd', {tabindex: 0}, s.how), () => el('p', {}, el('b', {}, `${s.area}: `), s.how))
        : el('dd', {}, s.how)
    ]));
    const hedgeLine = hedge => el('p', {class: 'dm-why-hedge'},
      el('span', {class: 'dm-why-label'}, 'Keeping both doors open'),
      el('span', {class: 'dm-why-fit'}, capital(hedge.fit)),
      el('span', {}, hedge.how),
      hedge.cost ? el('span', {class: 'dm-why-cost'}, el('b', {}, 'Cost: '), hedge.cost) : null);
    const concernChip = concern => tooltip.attach(
      el('span', {class: 'dm-why-concern', tabindex: 0}, concern.name),
      () => el('p', {}, el('b', {}, `${concern.name}: `), concern.question));
    const concernChips = q => {
      const known = (q.concerns ?? []).map(id => concernIndex[id]).filter(Boolean);
      return known.length
        ? el('p', {class: 'dm-why-concerns'}, el('span', {class: 'dm-why-label'}, 'Concerns'), ...known.map(concernChip))
        : null;
    };
    const whyBlock = (q, {clamp = false, titled = false} = {}) => el('div', {class: 'dm-why'},
      titled ? el('p', {class: 'dm-why-title'}, 'Why this matters') : null,
      concernChips(q),
      el('p', {class: 'dm-why-lead'}, q.impact.why),
      el('p', {class: 'dm-why-now'}, el('span', {class: 'dm-why-label'}, 'Why now'), q.impact.order),
      shapeList(q.impact.shapes ?? [], clamp),
      q.impact.hedge ? hedgeLine(q.impact.hedge) : null);
    const downstreamGroups = id => {
      const {unlocks, settles, rulesOut} = flow.impact(id);
      return [['Unlocks', unlocks], ['Can settle', settles], ['Can rule out', rulesOut]].filter(([, ids]) => ids.length);
    };
    const downstreamList = groups => el('dl', {class: 'dm-why-down'}, ...groups.flatMap(([label, ids]) => [
      el('dt', {}, label),
      el('dd', {}, el('ul', {}, ...ids.map(qid => el('li', {}, qLink(qid), el('span', {class: 'dm-why-down-q', title: questions.get(qid)?.q ?? qid}, questions.get(qid)?.q ?? qid)))))
    ]));
    const downstream = id => {
      const groups = downstreamGroups(id);
      const count = groups.reduce((n, [, ids]) => n + ids.length, 0);
      const reachTitle = [el('span', {html: icon('fork')}), el('span', {}, impactLine(id))];
      return count
        ? collapsible({title: reachTitle, open: count <= 4, variant: 'plain', level: 4, className: 'dm-why-downstream', body: () => downstreamList(groups)})
        : el('p', {class: 'dm-guide-reach'}, ...reachTitle);
    };
    const liveDownstream = id => {
      const node = el('div', {class: 'dm-why-down-wrap'});
      const seen = {key: null};
      return live(node, () => {
        const key = JSON.stringify(flow.impact(id));
        if (key === seen.key) return;
        seen.key = key;
        node.replaceChildren(downstream(id));
      });
    };
    const whyDisclosure = q => collapsible({
      title: [el('span', {class: 'dm-why-name'}, 'Why this matters'), el('span', {class: 'dm-why-teaser'}, q.impact.why)],
      variant: 'plain',
      level: 4,
      className: 'dm-why-wrap',
      body: () => el('div', {class: 'dm-why-card'}, whyBlock(q), liveDownstream(q.id))
    });
    const idList = ids => ids.map((id, i) => [i ? ', ' : '', el('abbr', {title: questions.get(id)?.q ?? id}, id)]);
    const optionEffect = q => o => {
      const {settles, rulesOut} = flow.preview(q.id, o.id);
      return settles.length || rulesOut.length ? el('span', {class: 'dm-option-effect'},
        settles.length ? el('span', {}, el('b', {}, 'Settles '), idList(settles)) : null,
        rulesOut.length ? el('span', {}, el('b', {}, 'Rules out '), idList(rulesOut)) : null) : null;
    };
    const guideItem = id => el('li', {class: 'dm-guide-item'},
      el('code', {}, id),
      el('span', {class: 'dm-guide-item-q'}, questions.get(id)?.q ?? id),
      statusPill(id, {wrap: true}));

    const decisionView = paint => {
      const queued = queue();
      const valid = id => Boolean(id) && ['live', 'answered'].includes(flow.state(id).key) && isDecision(questions.get(id));
      const id = valid(guide.current) ? guide.current : queued[0];
      if (!id) return doneView(paint);
      guide.current = id;
      if (guide.pending.for !== id) guide.pending = pendingFor(id);
      const q = questions.get(id);
      const revisit = answers.isAnswered(id);
      const canConfirm = () => Boolean(guide.pending.choice) || guide.pending.text.trim().length > 0;
      const confirm = el('button', {type: 'button', class: 'dm-button dm-button--primary', disabled: !canConfirm()}, revisit ? 'Change answer' : 'Confirm');
      const mark = () => options?.querySelectorAll('.dm-option').forEach(node => {
        const on = node.dataset.option === guide.pending.choice;
        node.classList.toggle('dm-is-chosen', on);
        node.querySelector('.dm-option-input').checked = on;
      });
      const pick = oid => {
        guide.pending.choice = oid;
        mark();
        confirm.disabled = !canConfirm();
      };
      const options = q.options.length ? forkImpact(q, {from: null, pick, chosen: () => guide.pending.choice, extra: optionEffect(q)}) : null;
      const noteId = uid('dm-guide-note');
      const note = el('textarea', {
        class: 'dm-note-input',
        id: noteId,
        rows: 2,
        value: guide.pending.text,
        placeholder: q.options.length ? 'Optional: a note, or an answer in your own words' : 'Write your answer',
        oninput: event => {
          guide.pending.text = event.target.value;
          confirm.disabled = !canConfirm();
        }
      });
      const submit = () => {
        if (!canConfirm()) return;
        const before = flow.snapshot();
        guide.busy = true;
        answers.set(id, {choice: guide.pending.choice, text: guide.pending.text});
        guide.busy = false;
        guide.result = {id, ...transitions(id, before, flow.snapshot())};
        guide.history = [...guide.history.filter(h => h !== id), id];
        guide.skipped = guide.skipped.filter(s => s !== id);
        paint({focus: true});
      };
      const skip = () => {
        guide.skipped = [...guide.skipped.filter(s => s !== id), id];
        guide.history = [...guide.history.filter(h => h !== id), id];
        guide.current = queue().find(other => other !== id) ?? id;
        paint({focus: true});
      };
      const previous = guide.history.filter(h => h !== id).at(-1);
      const back = () => {
        guide.history = guide.history.filter(h => h !== previous);
        Object.assign(guide, {current: previous, result: null, pending: pendingFor(previous)});
        paint({focus: true});
      };
      confirm.addEventListener('click', submit);
      const firstInput = options?.querySelector('.dm-option-input:checked') ?? options?.querySelector('.dm-option-input');
      (firstInput ?? note).setAttribute('data-autofocus', '');
      const onKey = event => {
        if (event.target.closest('textarea')) {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            submit();
          }
          return;
        }
        const inputs = options ? [...options.querySelectorAll('.dm-option-input')] : [];
        const index = /^[1-9]$/.test(event.key) ? Number(event.key) - 1 : -1;
        const at = q.options.findIndex(o => o.id === guide.pending.choice);
        const step = {ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1}[event.key];
        if (index >= 0 && index < inputs.length) {
          event.preventDefault();
          inputs[index].focus();
          pick(q.options[index].id);
        } else if (step && inputs.length && !event.target.matches('.dm-option-input')) {
          event.preventDefault();
          const target = (Math.max(at, step > 0 ? -1 : 0) + step + inputs.length) % inputs.length;
          inputs[target].focus();
          pick(q.options[target].id);
        } else if (event.key === 'Enter' && !event.target.closest('button, a, input[type="search"]')) {
          event.preventDefault();
          submit();
        }
      };
      const node = el('div', {class: 'dm-guide-q', onkeydown: onKey, onmouseleave: () => highlight(q.targets)},
        el('div', {class: 'dm-guide-meta'}, tabBadge(q.tab), el('code', {class: 'dm-q-id'}, q.id), tierTag(q), kindTag(q), importanceMeter(q),
          revisit ? statusPill(q) : null),
        el('h3', {class: 'dm-guide-title'}, q.q),
        el('p', {class: 'dm-guide-decides'}, q.decides),
        q.impact ? whyBlock(q, {clamp: true, titled: true}) : null,
        downstream(id),
        options,
        el('div', {class: 'dm-note'}, el('label', {class: 'dm-note-label', for: noteId}, q.options.length ? 'Note or other answer' : 'Your answer'), note),
        el('p', {class: 'dm-guide-keys'}, q.options.length ? `Keys: 1 to ${q.options.length} or the arrow keys pick, Enter confirms, Escape closes.` : 'Ctrl+Enter confirms, Escape closes.'),
        el('div', {class: 'dm-guide-actions'},
          el('button', {type: 'button', class: 'dm-button dm-button--quiet', disabled: !previous, onclick: back}, 'Back'),
          el('span', {class: 'dm-guide-spacer'}),
          revisit ? null : el('button', {type: 'button', class: 'dm-button', disabled: queued.length < 2, onclick: skip}, 'Skip for now'),
          confirm),
        refList(q.targets, null, 'Lands on'));
      highlight(q.targets);
      return node;
    };

    const resultView = paint => {
      const {id, settles, rulesOut, unlocks, reopened} = guide.result;
      const answer = answers.get(id);
      const groups = [['Settled', settles], ['Ruled out', rulesOut], ['Unlocked', unlocks], ['Reopened', reopened]].filter(([, ids]) => ids.length);
      const waitsOnText = !answer.choice && flow.impact(id).unlocks.length > 0;
      const advance = () => {
        Object.assign(guide, {result: null, current: null});
        paint({focus: true});
      };
      const change = () => {
        Object.assign(guide, {result: null, current: id, pending: pendingFor(id)});
        paint({focus: true});
      };
      return el('div', {class: 'dm-guide-result'},
        el('p', {class: 'dm-guide-recorded'}, el('span', {html: icon('check')}),
          el('span', {}, el('code', {}, id), ` ${answer.choice ? optionLabel(id, answer.choice) : 'Answered in your own words'}`)),
        el('p', {class: 'dm-guide-summary', role: 'status'}, groups.length ? groups.map(([label, ids]) => `${label} ${ids.length}`).join(' · ') : 'Nothing else changed.'),
        waitsOnText ? el('p', {class: 'dm-guide-hint'}, 'An answer in words does not open the questions that wait on this one. The agent will interpret it and settle them.') : null,
        ...groups.map(([label, ids]) => collapsible({
          title: `${label} ${ids.length}`,
          variant: 'plain',
          level: 4,
          body: () => el('ul', {class: 'dm-guide-list'}, ...ids.map(guideItem))
        })),
        el('div', {class: 'dm-guide-actions'},
          el('button', {type: 'button', class: 'dm-button dm-button--quiet', onclick: change}, 'Change answer'),
          el('span', {class: 'dm-guide-spacer'}),
          el('button', {type: 'button', class: 'dm-button dm-button--primary', 'data-autofocus': '', onclick: advance},
            el('span', {}, queue().length ? 'Next decision' : 'Finish'), el('span', {html: icon('arrow')}))));
    };

    const doneView = paint => {
      const ds = questions.decisions();
      const count = key => ds.filter(q => flow.state(q).key === key).length;
      const waiting = ds.filter(q => flow.state(q).key === 'waiting');
      const riding = questions.all().filter(q => !isDecision(q) && ['assumed', 'waiting'].includes(flow.state(q).key));
      const overridden = questions.all().filter(flow.isOverridden);
      const show = viewKey => () => {
        guide.view = viewKey;
        paint({focus: true});
      };
      return el('div', {class: 'dm-guide-done'},
        el('span', {class: 'dm-guide-done-icon', html: icon(waiting.length ? 'alert' : 'check')}),
        el('h3', {}, waiting.length ? 'No decision can be asked right now' : 'Every decision is made'),
        el('p', {}, `${plural(count('answered'), 'decision')} answered, ${count('settled')} settled by other answers, ${count('moot')} ruled out.`),
        el('ul', {class: 'dm-guide-list'}, ...ds.filter(flow.isDone).map(q => guideItem(q.id))),
        waiting.length ? el('p', {}, `${waiting.map(q => q.id).join(', ')} ${waiting.length === 1 ? 'waits' : 'wait'} on answers given in words only. The agent will interpret them.`) : null,
        el('p', {}, `${plural(riding.length, 'assumption')} still ${riding.length === 1 ? 'rides' : 'ride'} on ${riding.length === 1 ? 'its default' : 'their defaults'}${overridden.length ? `, and you overrode ${overridden.length}` : ''}.`),
        el('div', {class: 'dm-guide-actions'},
          el('button', {type: 'button', class: 'dm-button', 'data-autofocus': '', onclick: show('assumptions')}, 'Review assumptions'),
          el('button', {type: 'button', class: 'dm-button dm-button--quiet', onclick: show('path')}, 'See the decision path')),
        el('p', {class: 'dm-guide-hint'}, 'Return to the conversation and say you are done. The agent reads your answers, updates the design and raises any decisions they open.'));
    };

    const pathView = paint => {
      const ds = questions.decisions();
      const inState = key => ds.filter(q => flow.state(q).key === key);
      const answered = [...inState('answered')].sort((a, b) => time(answers.get(a.id).updated_at) - time(answers.get(b.id).updated_at));
      const upNext = queue().map(id => questions.get(id));
      const go = id => () => {
        Object.assign(guide, {view: 'decision', current: id, result: null, pending: pendingFor(id)});
        paint({focus: true});
      };
      const step = (q, detail, kind, action = null) => el('li', {class: `dm-path-step dm-path-step--${kind}`},
        el(action ? 'button' : 'span', {type: action ? 'button' : null, class: 'dm-path-link', onclick: action},
          el('code', {}, q.id), el('span', {class: 'dm-path-q'}, q.q)),
        el('span', {class: 'dm-path-detail'}, detail));
      const section = (title, items, list = 'ul', start = 1) => items.length ? el('section', {class: 'dm-path-group'},
        el('h4', {class: 'dm-path-title'}, title, el('span', {class: 'dm-path-count'}, String(items.length))),
        el(list, {class: 'dm-path-list', start}, ...items)) : null;
      const sections = [
        section('Answered', answered.map(q => step(q, chosenLabel(q) || 'Answered in words', 'answered', go(q.id))), 'ol'),
        section('Up next', upNext.map(q => step(q, impactLine(q.id), 'live', go(q.id))), 'ol', answered.length + 1),
        section('Waiting', inState('waiting').map(q => step(q, `Waits on ${flow.state(q).on.join(', ')}`, 'waiting'))),
        section('Settled', inState('settled').map(q => step(q, `Settled by ${flow.state(q).by}: ${optionLabel(q.id, flow.state(q).choice)}`, 'settled'))),
        section('Ruled out', inState('moot').map(q => step(q, `Ruled out by ${flow.state(q).by}`, 'moot')))
      ].filter(Boolean);
      return el('div', {class: 'dm-path'},
        el('p', {class: 'dm-guide-hint'}, 'The decisions in the order they are asked. Each answer can settle, rule out or unlock the ones after it.'),
        ...sections);
    };

    const GUIDE_VIEWS = [['decision', 'Next decision'], ['path', 'Decision path'], ['assumptions', 'Assumptions']];
    const openGuide = (id = null, viewKey = 'decision') => {
      if (id) Object.assign(guide, {current: id, result: null, pending: pendingFor(id)});
      guide.view = viewKey;
      const content = el('div', {class: 'dm-guide-content'});
      const buttons = GUIDE_VIEWS.map(([key, label]) => el('button', {type: 'button', class: 'dm-seg-button', dataset: {view: key}}, label));
      const paint = ({focus = false} = {}) => {
        releaseLive(content);
        buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === guide.view)));
        const views = {
          decision: () => guide.result ? resultView(paint) : decisionView(paint),
          path: () => pathView(paint),
          assumptions: () => ledgerBody(questions.assumptions(), null)
        };
        content.replaceChildren(views[guide.view]());
        if (focus) requestAnimationFrame(() => content.querySelector('[data-autofocus]')?.focus({preventScroll: false}));
      };
      buttons.forEach(b => b.addEventListener('click', () => {
        guide.view = b.dataset.view;
        paint();
      }));
      const body = el('div', {class: 'dm-guide'},
        el('div', {class: 'dm-seg dm-guide-views', role: 'group', 'aria-label': 'Guide view'}, ...buttons),
        content);
      drawer.open({title: 'Decisions', kicker: progress(questions.all(), {label: 'decisions'}), body, key: 'guide'});
      live(body, () => {
        if (!guide.busy && guide.view !== 'assumptions') paint();
      });
      paint({focus: true});
    };

    const guideCard = () => {
      const node = el('section', {class: 'dm-start', 'aria-label': 'Next decision'});
      return live(node, () => {
        const id = queue()[0];
        const ds = questions.decisions();
        const done = ds.filter(flow.isDone).length;
        const fresh = !ds.some(q => answers.isAnswered(q.id));
        const head = label => el('div', {class: 'dm-start-head'}, el('span', {class: 'dm-start-label'}, label), el('span', {class: 'dm-start-progress'}, `${done} of ${ds.length} decisions`));
        if (!id) {
          node.replaceChildren(head('All decisions made'),
            el('div', {class: 'dm-start-main'},
              el('p', {class: 'dm-start-reach'}, 'Review what still rides on assumptions, then return to the conversation.'),
              el('button', {type: 'button', class: 'dm-button', onclick: () => openGuide(null, 'assumptions')}, 'Review assumptions')));
          return;
        }
        const q = questions.get(id);
        node.replaceChildren(head(fresh ? 'Start here' : 'Up next'),
          el('div', {class: 'dm-start-main'},
            el('div', {class: 'dm-start-copy'},
              el('p', {class: 'dm-start-q'}, el('code', {class: 'dm-q-id'}, q.id), el('span', {}, q.q)),
              q.impact ? el('p', {class: 'dm-start-why'}, q.impact.why) : null,
              el('p', {class: 'dm-start-reach'}, impactLine(q.id))),
            el('button', {type: 'button', class: 'dm-button dm-button--primary', onclick: () => openGuide(q.id)},
              el('span', {}, fresh ? 'Start' : 'Continue'), el('span', {html: icon('arrow')}))));
      });
    };

    const toolsNode = document.getElementById('dm-tools');
    const liveCount = el('span', {class: 'dm-count'});
    const nextButton = el('button', {type: 'button', class: 'dm-button dm-button--primary', 'aria-haspopup': 'dialog', onclick: () => {
      if (drawer.isOpen('guide')) drawer.close();
      else openGuide();
    }}, el('span', {html: icon('arrow')}), el('span', {}, 'Next decision'), liveCount);
    live(liveCount, () => {
      const n = flow.next().length;
      liveCount.textContent = String(n);
      liveCount.hidden = n === 0;
      liveCount.title = `${plural(n, 'decision')} can be made now`;
    });
    const answersJson = () => `${JSON.stringify(answers.doc(), null, 2)}\n`;
    const download = () => {
      const url = URL.createObjectURL(new Blob([answersJson()], {type: 'application/json'}));
      const link = el('a', {href: url, download: 'answers.json'});
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    const copyFallback = text => {
      const area = el('textarea', {class: 'dm-offscreen', value: text});
      document.body.append(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    };
    const copy = async () => {
      const text = answersJson();
      const ok = await navigator.clipboard?.writeText(text).then(() => true, () => copyFallback(text)) ?? copyFallback(text);
      toast(ok ? 'Answers copied as JSON' : 'Copy failed: use Download instead');
    };
    const fileTools = persist === 'file' ? [
      el('button', {type: 'button', class: 'dm-button', onclick: download, title: 'Save answers.json next to map.json'}, el('span', {html: icon('download')}), el('span', {}, 'Download answers')),
      el('button', {type: 'button', class: 'dm-button', onclick: copy}, el('span', {html: icon('copy')}), el('span', {}, 'Copy answers'))
    ] : [];
    toolsNode.append(progress(questions.all(), {label: 'decisions'}), statusNode, ...fileTools, nextButton);

    document.getElementById('dm-title').textContent = map.title;
    document.getElementById('dm-prompt').textContent = map.prompt ? `From the prompt "${map.prompt}"` : '';

    const tablist = document.getElementById('dm-tabs');
    const panelsNode = document.getElementById('dm-panels');
    order.forEach(key => {
      const tabDecisions = questions.decisions(questions.forTab(key));
      const count = el('span', {class: 'dm-tab-count'});
      const button = el('button', {
        type: 'button',
        role: 'tab',
        id: `dm-tab-${key}`,
        class: 'dm-tab',
        'aria-controls': `dm-panel-${key}`,
        'aria-selected': 'false',
        tabIndex: -1,
        onclick: () => activate(key)
      }, el('span', {class: 'dm-tab-name'}, titleOf(key)), count);
      live(count, () => {
        const done = tabDecisions.filter(flow.isDone).length;
        count.textContent = tabDecisions.length ? `${done}/${tabDecisions.length}` : '';
        count.title = `${done} of ${tabDecisions.length} decisions on this tab resolved`;
        count.hidden = tabDecisions.length === 0;
        count.classList.toggle('dm-tab-count--done', tabDecisions.length > 0 && done === tabDecisions.length);
      });
      tabButtons.set(key, button);
      tablist.append(button);
      const panel = el('section', {class: 'dm-panel', role: 'tabpanel', id: `dm-panel-${key}`, 'aria-labelledby': `dm-tab-${key}`, hidden: true, dataset: {tab: key}});
      panels.set(key, panel);
      panelsNode.append(panel);
    });
    tablist.addEventListener('keydown', event => {
      const moves = {ArrowRight: 1, ArrowLeft: -1, Home: -Infinity, End: Infinity};
      if (!(event.key in moves)) return;
      event.preventDefault();
      const at = order.indexOf(view.active);
      const step = moves[event.key];
      const next = Number.isFinite(step) ? (at + step + order.length) % order.length : step < 0 ? 0 : order.length - 1;
      activate(order[next], {focus: true});
    });

    const drawerSection = (title, ...children) => el('section', {class: 'dm-drawer-section'}, el('h3', {}, title), ...children);
    const facts = pairs => {
      const shown = pairs.filter(([, value]) => value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && !value.length));
      return shown.length ? el('dl', {class: 'dm-facts'}, ...shown.flatMap(([term, value]) => [el('dt', {}, term), el('dd', {}, value)])) : null;
    };
    const bullets = (items, cls = '') => el('ul', {class: `dm-bullets ${cls}`.trim()}, ...items.map(text => el('li', {}, text)));
    const hover = (node, enter, leave) => {
      ['mouseenter', 'focus'].forEach(type => node.addEventListener(type, enter));
      ['mouseleave', 'blur'].forEach(type => node.addEventListener(type, leave));
      return node;
    };
    const lights = (node, refs) => hover(node, () => highlight(refs()), () => highlight([]));
    const chosen = q => questions.option(q.id, flow.resolved(q.id));
    const changedBy = refs => questions.all().filter(q => (chosen(q)?.changes ?? []).some(r => refs.includes(r)));
    const changeList = qs => el('ul', {class: 'dm-changes'}, ...qs.map(q => el('li', {},
      el('button', {type: 'button', class: 'dm-change', onclick: () => openQuestion(q)},
        el('code', {}, q.id),
        el('span', {}, el('b', {}, chosen(q).label), el('small', {}, chosen(q).impact))))));
    const tipOptions = (q, detail) => el('ul', {}, ...q.options.map(o => {
      const mark = flow.resolved(q.id) === o.id ? 'chosen' : !flow.resolved(q.id) && q.default === o.id ? 'assumed' : null;
      return el('li', {class: mark ? `dm-tip-${mark}` : null}, el('b', {}, o.label), detail(o));
    }));
    const forkTip = q => el('div', {class: 'dm-tip-fork'},
      el('div', {class: 'dm-tooltip-sec'}, 'Fork'),
      el('p', {}, el('b', {}, q.q)),
      tipOptions(q, o => o.when ? el('em', {}, `Tips this way when ${o.when}.`) : null));
    const openBadge = (node, decisions) => {
      const open = decisions.filter(flow.isOpen).length;
      node.replaceChildren(...(decisions.length ? [open ? el('span', {class: 'dm-open-count'}, `${open} open`) : el('span', {class: 'dm-done', html: `${icon('check')}decided`})] : []));
      node.hidden = !decisions.length;
      return open;
    };

    const ctxFor = key => ({
      map,
      esc,
      el,
      icon,
      uid,
      live,
      questions,
      answers,
      registerElement: (id, node, meta) => registerElement(key, id, node, meta),
      ref: id => `${key}:${id}`,
      highlight: (refs, opts = {}) => highlight(refs, {tab: key, ...opts}),
      clearHighlight: () => highlight([]),
      markQuestions: ids => panels.get(key).querySelectorAll('.dm-q[data-q]').forEach(card => card.classList.toggle('dm-lit-q', ids.includes(card.dataset.q))),
      hover,
      lights,
      questionStatus: statusOf,
      statusPill,
      jump,
      question: (item, opts = {}) => questionCard(item, {from: key, ...opts}),
      questionList: (items, opts = {}) => questionList(items, {from: key, ...opts}),
      forkImpact: (item, opts = {}) => forkImpact(item, {from: key, ...opts}),
      openQuestion: (item, opts = {}) => openQuestion(item, {from: key, ...opts}),
      refChip: ref => refChip(ref, key),
      refList: (refs, label) => refList(refs, key, label),
      tabBadge,
      collapsible,
      disclose,
      section: drawerSection,
      facts,
      bullets,
      plural,
      unique,
      capital,
      motion,
      chosen,
      changedBy,
      changeList,
      tipOptions,
      forkTip,
      openBadge,
      drawer,
      tooltip,
      progress,
      emptyState,
      tabHeader,
      assumptionLedger: (opts = {}) => assumptionLedger({from: key, ...opts}),
      guide: {card: guideCard},
      onShow: fn => showHooks.get(key).add(fn)
    });

    tabs.forEach(({key, data}) => {
      const panel = panels.get(key);
      const def = TAB_DEFS.get(key);
      const root = el('div', {class: 'dm-tab-root dm-wrap', dataset: {tab: key}});
      panel.append(root);
      if (!def) {
        root.append(emptyState({title: `${titleOf(key)} has no view`, body: `No module registered the ${key} tab.`, iconName: 'alert'}));
        return;
      }
      if (data === null || data === undefined) {
        root.append(tabHeader({title: def.title}), emptyState({
          title: 'Not mapped yet',
          body: `Nothing has been written for ${def.title} yet. Add ${key}.json to the map directory and render again.`
        }));
        return;
      }
      try {
        def.render(root, data, ctxFor(key));
      } catch (err) {
        console.error(`design map: the ${key} tab failed to render`, err);
        root.replaceChildren(emptyState({title: `${def.title} could not be drawn`, body: String(err?.message ?? err), iconName: 'alert'}));
      }
    });

    resolveChips();

    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      if (tip.anchor) tooltip.hide();
      if (drawer.isOpen()) {
        event.preventDefault();
        drawer.close();
      }
    });
    window.addEventListener('hashchange', route);
    answers.start();
    route();
    refreshLive();
  };

  return {registerTab, boot, svg};
})();
