(() => {
  const KEY = 'backend';
  const TITLE = 'Backend';
  const LEDE = 'The parts of the backend, the stack under them and the numbers they rest on. Hover a box for the gist and its connections; click it for the detail and the questions that land there.';
  const TYPES = {
    service: ['Service', '<path d="M12 3.5l7.5 4.25v8.5L12 20.5l-7.5-4.25v-8.5z"/><path d="M12 12l7.5-4.25M12 12v8.5M12 12L4.5 7.75"/>'],
    store: ['Store', '<ellipse cx="12" cy="6" rx="7" ry="2.5"/><path d="M5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6"/><path d="M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5"/>'],
    cache: ['Cache', '<path d="M13 3L5.5 13H11l-1 8 7.5-10H12z"/>'],
    queue: ['Queue', '<rect x="3" y="8" width="4" height="8" rx="1"/><rect x="9.5" y="8" width="4" height="8" rx="1"/><path d="M16.5 12H21M19 9.5l2.5 2.5-2.5 2.5"/>'],
    stream: ['Stream', '<path d="M3 8c3-3 6 3 9 0s6 3 9 0M3 16c3-3 6 3 9 0s6 3 9 0"/>'],
    job: ['Job', '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>'],
    scheduler: ['Scheduler', '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>'],
    external: ['Outside', '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.6 2.6 2.6 13.4 0 16M12 4c-2.6 2.6-2.6 13.4 0 16"/>'],
    infra: ['Platform', '<path d="M12 4l8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4M4 16l8 4 8-4"/>']
  };
  const HOT = '<path d="M12 3c1 3.6 5.5 5.6 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2.6 1.4-4.3 2.6-5.3.2 1.8 1 2.9 2.1 3.3C10.6 9.1 10.8 6 12 3z"/>';
  const TAGS = {fork: 'Fork', constraint: 'Constraint', open: 'Open'};
  const SCALE_KINDS = {load: 'Load', storage: 'Storage', latency: 'Latency', availability: 'Availability', hotspot: 'Hot spot'};
  const MODES = {sync: 'Calls', async: 'Sends async', data: 'Reads and writes'};
  const LEGEND = [
    ['fork', 'Fork: the stack or shape splits on an answer'],
    ['constraint', 'Constraint: imposed from outside'],
    ['open', 'Open: shape depends on open decisions'],
    ['plain', 'Needed either way']
  ];

  const typeOf = c => TYPES[c.type];
  const modeOf = l => l.mode ?? 'sync';

  const render = (root, data, ctx) => {
    const {el, icon, questions, answers, unique} = ctx;
    const zones = data.zones;
    const components = data.components;
    const byId = new Map(components.map(c => [c.id, c]));
    const links = data.links ?? [];
    const stack = data.stack ?? [];
    const scale = data.scale ?? [];
    const own = questions.forTab(KEY);
    const view = {pinned: null, focus: null, showAll: false};

    const ref = id => ctx.ref(id);
    const currentOption = q => questions.option(q.id, answers.effective(q.id));
    const forkOf = c => c.fork ? questions.get(c.fork) : undefined;
    const tagsOf = c => c.kind === 'plain' ? [] : [c.kind];
    const tagRow = c => el('span', {class: 'backend-tags'}, ...tagsOf(c).map(t => el('span', {class: `dm-tag dm-tag--${t}`}, TAGS[t])));
    const landing = c => {
      const refs = [ref(c.id), c.summary].filter(Boolean);
      const fork = forkOf(c);
      return unique(refs.flatMap(r => questions.targeting(r))).filter(q => q !== fork);
    };
    const hotFor = c => scale.filter(s => (s.hot || s.kind === 'hotspot') && (s.affects ?? []).includes(ref(c.id)));
    const scaleFor = c => scale.filter(s => (s.affects ?? []).includes(ref(c.id)));
    const stackFor = c => stack.filter(s => (s.affects ?? []).includes(ref(c.id)));
    const linksOf = id => links.filter(l => l.from === id || l.to === id);
    const neighbours = id => unique(linksOf(id).map(l => l.from === id ? l.to : l.from));
    const scaleValue = s => {
      const choice = s.question ? answers.resolved(s.question) : null;
      return (choice && s.values?.[choice]) || s.value;
    };

    const scaleNodes = new Map();
    const statTile = s => {
      const q = s.question ? questions.get(s.question) : undefined;
      const value = el('b', {class: 'backend-stat-value'});
      const hot = s.hot || s.kind === 'hotspot';
      const tile = el('button', {type: 'button', class: `backend-stat backend-stat--${s.kind}${hot ? ' backend-stat--hot' : ''}`},
        el('span', {class: 'backend-stat-kind'}, hot ? el('span', {class: 'backend-hot', html: DesignMap.svg(HOT)}) : null, SCALE_KINDS[s.kind]),
        value,
        el('span', {class: 'backend-stat-label'}, s.label),
        q ? el('span', {class: 'backend-stat-foot'}, el('code', {}, q.id), ctx.statusPill(q, {wrap: true})) : null);
      ctx.registerElement(s.id, tile, {label: s.label, reveal: () => setMore(true)});
      scaleNodes.set(s.id, tile);
      ctx.tooltip.attach(tile, () => el('div', {class: 'backend-tip'},
        el('div', {class: 'dm-tooltip-sec'}, SCALE_KINDS[s.kind]),
        el('h3', {}, `${s.label}: ${scaleValue(s)}`),
        s.basis ? el('p', {}, s.basis) : null,
        q ? el('p', {class: 'backend-tip-q'}, el('code', {}, q.id), q.q) : null,
        el('div', {class: 'dm-tooltip-hint'}, 'Click to see what each answer does to this number.')));
      tile.addEventListener('mouseenter', () => ctx.highlight([ref(s.id), ...(s.affects ?? [])]));
      tile.addEventListener('mouseleave', () => ctx.clearHighlight());
      tile.addEventListener('click', () => openScale(s));
      return ctx.live(tile, () => {
        value.textContent = scaleValue(s);
        tile.classList.toggle('backend-stat--moved', scaleValue(s) !== s.value);
      });
    };

    const valueTable = s => {
      const q = questions.get(s.question);
      const rows = Object.entries(s.values ?? {}).map(([oid, v]) => [questions.option(q.id, oid), v]).filter(([o]) => o);
      const table = el('table', {class: 'backend-values'},
        el('thead', {}, el('tr', {}, el('th', {scope: 'col'}, 'If the answer is'), el('th', {scope: 'col'}, 'This becomes'))),
        el('tbody', {}, ...rows.map(([o, v]) => el('tr', {dataset: {option: o.id}}, el('td', {}, o.label), el('td', {}, el('b', {}, v))))));
      return ctx.live(table, () => table.querySelectorAll('tbody tr').forEach(tr => {
        tr.classList.toggle('backend-values-current', currentOption(q)?.id === tr.dataset.option);
      }));
    };
    const openScale = s => {
      const q = s.question ? questions.get(s.question) : undefined;
      const big = el('b', {class: 'backend-scale-big'});
      ctx.drawer.open({
        title: s.label,
        kicker: [el('span', {class: 'dm-kicker-text'}, `Scale assumption · ${SCALE_KINDS[s.kind]}`)],
        key: `${KEY}:${s.id}`,
        body: el('div', {class: 'backend-drawer'},
          ctx.live(big, () => {
            big.textContent = scaleValue(s);
          }),
          s.basis ? ctx.section('How it is worked out', el('p', {class: 'backend-p'}, s.basis)) : null,
          q && s.values ? ctx.section('What each answer does to it', valueTable(s)) : null,
          q ? ctx.section('Rests on', ctx.question(q, {open: true})) : null,
          ctx.refList(s.affects ?? [], 'Affects'))
      });
      ctx.highlight(s.affects ?? []);
    };

    const headline = scale.filter(s => s.headline);
    const rest = scale.filter(s => !s.headline);
    const lead = headline.length ? headline : scale.slice(0, 5);
    const extra = headline.length ? rest : scale.slice(5);
    const moreButton = el('button', {type: 'button', class: 'dm-button dm-button--quiet backend-more', 'aria-expanded': 'false'});
    const extraGrid = el('div', {class: 'backend-stats backend-stats--extra', hidden: true}, ...extra.map(statTile));
    const setMore = open => {
      extraGrid.hidden = !open;
      moreButton.setAttribute('aria-expanded', String(open));
      moreButton.replaceChildren(el('span', {class: 'backend-more-chevron', html: icon('chevron')}), el('span', {}, open ? 'Show fewer' : `All ${scale.length} assumptions`));
    };
    moreButton.addEventListener('click', () => setMore(extraGrid.hidden));
    setMore(false);
    const numbers = scale.length ? el('section', {class: 'backend-numbers', 'aria-label': 'Scale assumptions'},
      el('div', {class: 'backend-numbers-head'},
        el('h3', {class: 'backend-h'}, 'Scale assumptions'),
        el('span', {class: 'backend-numbers-sub'}, 'The numbers the design rests on. Each one moves when its question is answered.'),
        extra.length ? moreButton : null),
      el('div', {class: 'backend-stats'}, ...lead.map(statTile)),
      extra.length ? extraGrid : null) : null;

    const canvas = el('div', {class: 'backend-canvas'});
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'backend-links');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = '<defs><marker id="backend-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="context-stroke" stroke="none"/></marker></defs><g class="backend-link-paths"></g>';
    const paths = svg.querySelector('.backend-link-paths');

    const nodeEls = new Map();
    const makeNode = c => {
      const [typeLabel, typeIcon] = typeOf(c);
      const sub = el('small', {class: 'dm-node-sub'});
      const status = el('span', {class: 'dm-node-status'});
      const hot = hotFor(c);
      const button = el('button', {type: 'button', class: `dm-node backend-node dm-node--${c.kind}`, 'aria-label': `${c.label}, ${typeLabel}${c.sub ? `, ${c.sub}` : ''}`},
        el('span', {class: 'backend-node-top'},
          el('span', {class: 'backend-type', html: DesignMap.svg(typeIcon)}),
          el('span', {class: 'backend-type-label'}, typeLabel),
          hot.length ? el('span', {class: 'backend-hot', title: 'Hot spot', html: DesignMap.svg(HOT)}) : null,
          tagsOf(c).length ? tagRow(c) : null),
        el('b', {class: 'dm-node-label'}, c.label),
        sub,
        status);
      ctx.registerElement(c.id, button, {label: c.label});
      nodeEls.set(c.id, button);
      return ctx.live(button, () => {
        const fork = forkOf(c);
        const choice = fork ? ctx.chosen(fork) : undefined;
        sub.textContent = choice ? `Chosen: ${choice.label}` : c.sub ?? '';
        sub.hidden = !sub.textContent;
        sub.classList.toggle('dm-node-sub--chosen', Boolean(choice));
        const qs = questions.decisions([fork, ...landing(c)].filter(Boolean));
        const open = ctx.openBadge(status, qs);
        button.classList.toggle('dm-node--changed', ctx.changedBy([ref(c.id)]).length > 0);
        button.classList.toggle('dm-node--settled', qs.length > 0 && open === 0);
      });
    };
    const makeZone = z => {
      const members = components.filter(c => c.zone === z.id);
      const band = el('div', {class: 'backend-zone', dataset: {zone: z.id}},
        el('div', {class: 'backend-zone-head'}, el('span', {class: 'backend-zone-label'}, z.label), z.blurb ? el('span', {class: 'backend-zone-blurb'}, z.blurb) : null),
        el('div', {class: 'backend-zone-cards'}, ...members.map(makeNode)));
      ctx.registerElement(z.id, band, {label: z.label});
      return band;
    };
    canvas.append(svg, ...zones.filter(z => components.some(c => c.zone === z.id)).map(makeZone));

    const box = (frame, id) => {
      const r = nodeEls.get(id).getBoundingClientRect();
      return {l: r.left - frame.left, r: r.right - frame.left, t: r.top - frame.top, b: r.bottom - frame.top, cx: (r.left + r.right) / 2 - frame.left, cy: (r.top + r.bottom) / 2 - frame.top};
    };
    const route = (a, b) => {
      if (b.t >= a.b - 2) {
        const k = Math.max(18, (b.t - a.b) / 2);
        return `M${a.cx},${a.b}C${a.cx},${a.b + k} ${b.cx},${b.t - k} ${b.cx},${b.t}`;
      }
      if (a.t >= b.b - 2) {
        const k = Math.max(18, (a.t - b.b) / 2);
        return `M${a.cx},${a.t}C${a.cx},${a.t - k} ${b.cx},${b.b + k} ${b.cx},${b.b}`;
      }
      const lift = 16 + Math.abs(b.cx - a.cx) * 0.08;
      return `M${a.cx},${a.t}C${a.cx},${a.t - lift} ${b.cx},${b.t - lift} ${b.cx},${b.t}`;
    };
    const markLinks = () => {
      const focus = view.focus ?? view.pinned;
      paths.querySelectorAll('path').forEach(p => p.classList.toggle('backend-link--on', focus !== null && (p.dataset.a === focus || p.dataset.b === focus)));
      const near = new Set(focus ? neighbours(focus) : []);
      nodeEls.forEach((node, id) => node.classList.toggle('backend-node--near', near.has(id)));
    };
    const draw = () => {
      if (!canvas.offsetWidth) return;
      const frame = canvas.getBoundingClientRect();
      paths.innerHTML = links.map(l => `<path class="backend-link backend-link--${modeOf(l)}" data-a="${ctx.esc(l.from)}" data-b="${ctx.esc(l.to)}" marker-end="url(#backend-arrow)" d="${route(box(frame, l.from), box(frame, l.to))}"/>`).join('');
      markLinks();
    };
    const setShowAll = on => {
      view.showAll = on;
      svg.classList.toggle('backend-links--all', on);
      allToggle.setAttribute('aria-pressed', String(on));
    };
    const allToggle = el('button', {type: 'button', class: 'dm-button backend-all-toggle', 'aria-pressed': 'false', onclick: () => setShowAll(!view.showAll)},
      el('span', {class: 'backend-toggle-mark', 'aria-hidden': 'true'}), el('span', {}, 'Show all connections'));

    const linkLine = (l, id) => {
      const out = l.from === id;
      const other = byId.get(out ? l.to : l.from);
      return el('li', {},
        el('button', {type: 'button', class: 'backend-conn', onclick: () => pin(other.id), onmouseenter: () => ctx.highlight([ref(other.id)]), onmouseleave: () => ctx.clearHighlight()},
          el('span', {class: `backend-conn-mode backend-conn-mode--${modeOf(l)}`, 'aria-hidden': 'true'}),
          el('span', {class: 'backend-conn-dir'}, out ? 'to' : 'from'),
          el('b', {}, other.label),
          el('small', {}, [MODES[modeOf(l)], l.label].filter(Boolean).join(' · '))));
    };
    const tipContent = c => {
      const [typeLabel] = typeOf(c);
      const fork = forkOf(c);
      const others = landing(c);
      const hot = hotFor(c);
      return el('div', {class: 'backend-tip'},
        el('div', {class: 'backend-tip-kicker'}, el('span', {class: 'dm-kicker-text'}, typeLabel), tagsOf(c).length ? tagRow(c) : null),
        el('h3', {}, c.label),
        el('p', {}, c.what),
        c.stack ? el('p', {class: 'backend-tip-stack'}, el('b', {}, 'Stack: '), c.stack) : null,
        fork ? ctx.forkTip(fork) : null,
        c.note ? el('div', {class: 'dm-tip-con'}, el('div', {class: 'dm-tooltip-sec'}, 'Constraint'), el('p', {}, c.note)) : null,
        hot.length ? el('div', {class: 'backend-tip-hot'}, el('div', {class: 'dm-tooltip-sec'}, 'Hot spot'), el('ul', {}, ...hot.map(s => el('li', {}, el('b', {}, `${s.label}: `), scaleValue(s))))) : null,
        others.length ? el('div', {}, el('div', {class: 'dm-tooltip-sec'}, 'Questions that land here'), el('ul', {class: 'backend-tip-qs'}, ...others.map(q => el('li', {}, el('code', {}, q.id), el('span', {}, q.q))))) : null,
        linksOf(c.id).length ? el('div', {class: 'dm-tooltip-hint'}, `${linksOf(c.id).length} connections drawn. Click to open the detail and answer.`) : el('div', {class: 'dm-tooltip-hint'}, 'Click to open the detail and answer.'));
    };

    const miniStat = s => el('button', {type: 'button', class: 'backend-mini', onclick: () => openScale(s)},
      el('b', {}, scaleValue(s)),
      el('span', {}, s.label));
    const stackLine = s => {
      const q = s.fork ? questions.get(s.fork) : undefined;
      return el('button', {type: 'button', class: 'backend-mini backend-mini--stack', onclick: () => openStack(s)},
        el('span', {class: 'backend-mini-area'}, s.area),
        el('b', {}, s.label),
        q ? ctx.statusPill(q, {wrap: true}) : el('span', {class: 'dm-status dm-status--assumed'}, 'Fixed'));
    };
    const componentBody = c => {
      const fork = forkOf(c);
      const others = landing(c);
      const changed = ctx.changedBy([ref(c.id)]);
      const scales = scaleFor(c);
      const decisions = stackFor(c).filter(s => s.fork !== c.fork);
      const conns = linksOf(c.id);
      return el('div', {class: 'backend-drawer'},
        el('p', {class: 'backend-what'}, c.what),
        c.why ? el('p', {class: 'backend-why'}, el('span', {class: 'dm-q-label'}, 'Why it exists'), c.why) : null,
        c.note ? el('div', {class: 'backend-note'}, el('span', {class: 'dm-q-label'}, 'Constraint'), c.note) : null,
        c.stack || fork || decisions.length ? ctx.section('Stack',
          c.stack ? el('p', {class: 'backend-p'}, c.stack) : null,
          fork ? ctx.question(fork, {open: true}) : null,
          decisions.length ? el('div', {class: 'backend-minis'}, ...decisions.map(stackLine)) : null) : null,
        (c.scale ?? []).length || scales.length ? ctx.section('Scale',
          (c.scale ?? []).length ? el('ul', {class: 'backend-list'}, ...c.scale.map(line => el('li', {}, line))) : null,
          scales.length ? el('div', {class: 'backend-minis'}, ...scales.map(miniStat)) : null) : null,
        c.failure ? ctx.section('When it fails', el('p', {class: 'backend-p backend-failure'}, c.failure)) : null,
        others.length ? ctx.section('Questions that land here', ctx.progress(others), ctx.questionList(others)) : null,
        changed.length ? ctx.section('Your answers that change this', ctx.changeList(changed)) : null,
        conns.length ? ctx.section('Connects to', el('ul', {class: 'backend-conns'}, ...conns.map(l => linkLine(l, c.id)))) : null,
        c.summary ? ctx.refList([c.summary], 'On the Summary') : null);
    };

    const pin = id => {
      view.pinned = id;
      nodeEls.forEach((node, key) => node.classList.toggle('dm-node--pinned', key === id));
      markLinks();
      if (id === null) return;
      const c = byId.get(id);
      const [typeLabel] = typeOf(c);
      ctx.tooltip.hide();
      ctx.drawer.open({
        title: c.label,
        kicker: [el('span', {class: 'dm-kicker-text'}, typeLabel), tagsOf(c).length ? tagRow(c) : null],
        body: componentBody(c),
        key: `${KEY}:${id}`,
        onClose: () => {
          if (view.pinned === id) pin(null);
        }
      });
      nodeEls.get(id).scrollIntoView({block: 'nearest', inline: 'nearest'});
    };

    components.forEach(c => {
      const node = nodeEls.get(c.id);
      const enter = event => {
        if (event.type === 'focus' && !node.matches(':focus-visible')) return;
        view.focus = c.id;
        ctx.tooltip.show(node, tipContent(c));
        markLinks();
        ctx.markQuestions([forkOf(c), ...landing(c)].filter(Boolean).map(q => q.id));
      };
      const leave = () => {
        view.focus = null;
        ctx.tooltip.hide();
        markLinks();
        ctx.markQuestions([]);
      };
      ctx.hover(node, enter, leave);
      node.addEventListener('click', () => {
        if (view.pinned === c.id) ctx.drawer.close();
        else pin(c.id);
      });
    });

    const legend = el('div', {class: 'dm-legend backend-legend'},
      ...LEGEND.map(([kind, text]) => el('span', {class: 'dm-key'}, el('span', {class: `dm-swatch dm-swatch--${kind}`}), text)),
      el('span', {class: 'dm-key'}, el('span', {class: 'backend-hot', html: DesignMap.svg(HOT)}), 'Hot spot'),
      el('span', {class: 'dm-key'}, el('span', {class: 'dm-changed-dot'}), 'Changed by an answer'),
      ...Object.entries(MODES).map(([mode, label]) => el('span', {class: 'dm-key'}, el('span', {class: `backend-line backend-line--${mode}`}), label)));

    const openStack = s => {
      const q = s.fork ? questions.get(s.fork) : undefined;
      ctx.drawer.open({
        title: s.label,
        kicker: [el('span', {class: 'dm-kicker-text'}, `Stack · ${s.area}`), q ? null : el('span', {class: 'dm-tag dm-tag--constraint'}, 'Fixed')],
        key: `${KEY}:${s.id}`,
        body: el('div', {class: 'backend-drawer'},
          s.why ? el('p', {class: 'backend-what'}, s.why) : null,
          s.fixed ? ctx.section('Fixed choice', el('p', {class: 'backend-p'}, s.fixed)) : null,
          s.note ? el('div', {class: 'backend-note'}, el('span', {class: 'dm-q-label'}, 'Constraint'), s.note) : null,
          q ? ctx.section('Options', ctx.question(q, {open: true})) : null,
          ctx.refList(s.affects ?? [], 'Affects'))
      });
      ctx.highlight([...(s.affects ?? []), ...(q?.targets ?? [])]);
    };
    const stackCard = s => {
      const q = s.fork ? questions.get(s.fork) : undefined;
      const pills = q ? el('span', {class: 'backend-stack-options'}, ...q.options.map(o => el('span', {class: 'backend-pill', dataset: {option: o.id}}, o.label))) : null;
      const main = el('button', {type: 'button', class: 'backend-stack-main', onclick: () => openStack(s)},
        el('span', {class: 'backend-stack-top'},
          el('span', {class: 'backend-stack-area'}, s.area),
          q ? ctx.statusPill(q, {wrap: true}) : el('span', {class: 'dm-tag dm-tag--constraint'}, 'Fixed')),
        el('b', {class: 'backend-stack-label'}, s.label),
        q ? pills : el('span', {class: 'backend-stack-fixed'}, s.fixed ?? ''),
        s.why ? el('span', {class: 'backend-stack-why'}, s.why) : null);
      const card = el('article', {class: `backend-stack${q ? (q.kind === 'fork' ? ' backend-stack--fork' : '') : ' backend-stack--fixed'}`},
        main,
        ctx.refList(s.affects ?? [], 'Affects'));
      ctx.registerElement(s.id, card, {label: s.label});
      ctx.tooltip.attach(main, () => el('div', {class: 'backend-tip'},
        el('div', {class: 'dm-tooltip-sec'}, s.area),
        el('h3', {}, q ? q.q : s.label),
        q ? el('div', {class: 'backend-tip-options'}, ctx.tipOptions(q, o => el('span', {}, o.impact))) : el('p', {}, s.fixed ?? ''),
        el('div', {class: 'dm-tooltip-hint'}, q ? 'Click to compare and choose.' : 'Click for the detail.')));
      main.addEventListener('mouseenter', () => ctx.highlight([ref(s.id), ...(s.affects ?? [])]));
      main.addEventListener('mouseleave', () => ctx.clearHighlight());
      return q ? ctx.live(card, () => {
        const current = currentOption(q)?.id;
        const chosen = answers.resolved(q.id);
        pills.querySelectorAll('.backend-pill').forEach(pill => {
          pill.classList.toggle('backend-pill--current', pill.dataset.option === current);
          pill.classList.toggle('backend-pill--chosen', pill.dataset.option === chosen);
        });
        card.classList.toggle('backend-stack--decided', ['answered', 'settled'].includes(answers.state(q).key));
      }) : card;
    };
    const stackForks = unique(stack.map(s => s.fork).filter(Boolean)).map(id => questions.get(id)).filter(Boolean);

    const ownIds = new Set(own.map(q => q.id));
    const borrowed = questions.ranked(unique([
      ...components.map(c => c.fork),
      ...scale.map(s => s.question),
      ...stack.map(s => s.fork)
    ].filter(Boolean)).filter(id => !ownIds.has(id)));

    root.append(...[
      ctx.tabHeader({title: TITLE, lede: data.lede ?? LEDE, aside: own.length ? ctx.progress(own) : null}),
      numbers,
      components.length ? el('section', {class: 'backend-map', 'aria-label': 'Backend components'},
        el('div', {class: 'backend-toolbar'}, legend, links.length ? allToggle : null),
        el('div', {class: 'backend-scroll'}, canvas)) : ctx.emptyState({title: 'No components yet', body: 'Add zones and components to backend.json.'}),
      stack.length ? ctx.collapsible({
        title: 'Stack decisions',
        meta: stackForks.length ? ctx.progress(stackForks, {label: 'decided'}) : null,
        open: true,
        body: el('div', {class: 'backend-stack-grid'}, ...stack.map(stackCard))
      }) : null,
      own.length ? ctx.collapsible({
        title: 'Backend questions',
        meta: el('span', {}, 'volume, scale, latency, consistency and stack'),
        open: true,
        body: ctx.questionList(own, {groupBy: 'category', filters: true})
      }) : null,
      borrowed.length ? ctx.collapsible({
        title: 'Questions from other tabs this rests on',
        meta: ctx.progress(borrowed),
        open: false,
        body: () => ctx.questionList(borrowed, {showTab: true})
      }) : null
    ].filter(Boolean));

    new ResizeObserver(draw).observe(canvas);
    ctx.onShow(() => requestAnimationFrame(draw));
  };

  DesignMap.registerTab({key: KEY, title: TITLE, render});
})();
