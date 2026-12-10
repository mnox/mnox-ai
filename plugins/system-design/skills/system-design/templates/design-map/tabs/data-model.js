(() => {
  const KEY = 'data-model';
  const TITLE = 'Data model';
  const COL_W = 236;
  const LANE = 12;
  const MIN_V = 44;
  const MIN_H = 40;
  const CORNER = 6;
  const MODES = [['names', 'Names'], ['keys', 'Keys'], ['all', 'All columns']];
  const KEY_TITLES = {PK: 'Primary key', FK: 'Foreign key', PF: 'Primary and foreign key', UQ: 'Unique'};
  const NOTATION = {
    one: '<svg viewBox="0 0 34 14" class="data-model-notation" aria-hidden="true"><path d="M0 7H34M7 2V12M11 2V12"/></svg>',
    optional: '<svg viewBox="0 0 34 14" class="data-model-notation" aria-hidden="true"><path d="M0 7H34M7 2V12"/><circle cx="14" cy="7" r="2.8"/></svg>',
    many: '<svg viewBox="0 0 34 14" class="data-model-notation" aria-hidden="true"><path d="M0 7H34M9 7L0 2M9 7L0 7M9 7L0 12"/><circle cx="13" cy="7" r="2.8"/></svg>'
  };

  const fmt = n => Math.round(n * 10) / 10;
  const trackStarts = value => value.trim().split(/\s+/).map(parseFloat).reduce((acc, size) => [...acc, acc[acc.length - 1] + size], [0]);
  const overlaps = (a, b) => a.lo <= b.hi && b.lo <= a.hi;
  const packLanes = list => {
    const lanes = [...list]
      .sort((a, b) => a.lo - b.lo || (b.hi - b.lo) - (a.hi - a.lo))
      .reduce((acc, s) => {
        const free = acc.findIndex(lane => !lane.some(o => overlaps(o, s)));
        return free < 0 ? [...acc, [s]] : acc.map((lane, i) => i === free ? [...lane, s] : lane);
      }, []);
    return lanes.flatMap((lane, i) => lane.map(s => ({key: s.key, lane: i, of: lanes.length})));
  };
  const roundedPath = points => points.map(([x, y], i) => {
    if (i === 0) return `M${fmt(x)},${fmt(y)}`;
    if (i === points.length - 1) return `L${fmt(x)},${fmt(y)}`;
    const [px, py] = points[i - 1];
    const [nx, ny] = points[i + 1];
    const r = Math.min(CORNER, Math.hypot(x - px, y - py) / 2, Math.hypot(nx - x, ny - y) / 2);
    const [ix, iy, ox, oy] = [Math.sign(x - px), Math.sign(y - py), Math.sign(nx - x), Math.sign(ny - y)];
    return `L${fmt(x - ix * r)},${fmt(y - iy * r)}Q${fmt(x)},${fmt(y)} ${fmt(x + ox * r)},${fmt(y + oy * r)}`;
  }).join('');
  const crowFoot = (x, y, d) => `M${fmt(x + d * 9)},${fmt(y)}L${fmt(x)},${fmt(y - 5)}M${fmt(x + d * 9)},${fmt(y)}L${fmt(x)},${fmt(y)}M${fmt(x + d * 9)},${fmt(y)}L${fmt(x)},${fmt(y + 5)}`;
  const bar = (x, y, d, at) => `M${fmt(x + d * at)},${fmt(y - 5)}V${fmt(y + 5)}`;
  const ring = (x, y) => `<circle class="data-model-edge-dot" cx="${fmt(x)}" cy="${fmt(y)}" r="2.8"/>`;

  const render = (root, data, ctx) => {
    const {el, esc, icon, questions, answers, section} = ctx;
    const tables = data.tables;
    const groups = data.groups;
    const types = data.types ?? [];
    const conventions = data.conventions ?? [];
    const tableById = new Map(tables.map(t => [t.id, t]));
    const groupById = new Map(groups.map(g => [g.id, g]));
    const typeByName = new Map(types.map(t => [t.name, t]));
    const columnById = new Map(tables.flatMap(t => t.columns.map(c => [c.id, {table: t, column: c}])));
    const gridCols = data.columns ?? Math.max(1, ...tables.map(t => t.col ?? 1));
    const gridRows = Math.max(1, ...tables.map(t => t.row ?? 1));
    const own = questions.forTab(KEY);
    const view = {mode: MODES.some(([k]) => k === data.view) ? data.view : 'keys', overrides: new Map(), pinned: null, hot: [], frame: 0, fit: false};

    const requirementsOf = item => [item.requires ?? []].flat();
    const unmetOf = item => requirementsOf(item).filter(r => !(r.options ?? []).includes(answers.effective(r.question)));
    const presenceOf = item => {
      const reqs = requirementsOf(item);
      if (unmetOf(item).length) return 'dropped';
      if (reqs.some(r => !answers.resolved(r.question))) return 'assumed';
      return reqs.length ? 'kept' : 'always';
    };
    const optionLabel = (qid, oid) => questions.option(qid, oid)?.label ?? oid;
    const requirementText = r => `${r.question} is ${(r.options ?? []).map(oid => optionLabel(r.question, oid)).join(' or ')}`;
    const currentText = qid => answers.effective(qid) ? optionLabel(qid, answers.effective(qid)) : 'unanswered';
    const presenceText = item => {
      const state = presenceOf(item);
      if (state === 'dropped') return `Dropped: ${unmetOf(item).map(r => `${r.question} is ${currentText(r.question)}`).join('; ')}`;
      if (state === 'assumed') return `Only if ${requirementsOf(item).map(requirementText).join(' and ')} (assumed)`;
      if (state === 'kept') return `Only if ${requirementsOf(item).map(requirementText).join(' and ')}`;
      return '';
    };

    const variantOf = item => item.variants ? item.variants.by?.[answers.effective(item.variants.question)] ?? {} : {};
    const resolved = item => ({...item, ...variantOf(item)});
    const sharedTypeOf = type => typeof type === 'string' && type.startsWith('@') ? typeByName.get(type.slice(1)) ?? null : null;
    const typePick = t => {
      const picked = t.question ? t.by?.[answers.effective(t.question)] : null;
      return typeof picked === 'string' ? {sql: picked, default: null} : {sql: picked?.sql ?? t.base, default: picked?.default ?? t.default ?? null};
    };
    const columnView = c => {
      const r = resolved(c);
      const shared = sharedTypeOf(r.type);
      const pick = shared ? typePick(shared) : null;
      return {...r, shared, sql: pick ? pick.sql : r.type ?? '', defaultText: r.default ?? (r.pk && !r.ref && pick ? pick.default : null)};
    };
    const pkCount = t => t.columns.filter(c => c.pk).length;
    const isUnique = (t, c) => Boolean(c.unique) || (Boolean(c.pk) && pkCount(t) === 1);
    const isKey = c => Boolean(c.pk || c.ref || c.key);
    const keyBadge = c => c.pk && c.ref ? 'PF' : c.pk ? 'PK' : c.ref ? 'FK' : c.unique ? 'UQ' : '';
    const columnPresence = (t, c) => presenceOf(t) === 'dropped' ? 'dropped' : presenceOf(c);

    const linkedIds = item => [
      item.fork,
      ...questions.targeting(ctx.ref(item.id)).map(q => q.id),
      ...(item.shapedBy ?? []),
      ...requirementsOf(item).map(r => r.question),
      item.variants?.question,
      sharedTypeOf(item.type)?.question
    ].filter(Boolean);
    const questionsOf = ids => ctx.unique(ids).map(id => questions.get(id)).filter(Boolean);
    const columnQuestions = c => questionsOf(linkedIds(c));
    const tableQuestions = t => questionsOf([...linkedIds(t), ...t.columns.flatMap(linkedIds)]);
    const tableRefs = t => [ctx.ref(t.id), ...t.columns.map(c => ctx.ref(c.id))];

    const edges = tables.flatMap(t => t.columns.filter(c => c.ref).map(c => {
      const end = columnById.get(c.ref);
      return {id: c.id, table: t, column: c, target: end?.table ?? null, targetColumn: end?.column ?? null};
    }));
    const edgeById = new Map(edges.map(e => [e.id, e]));
    const isDrawn = e => Boolean(e.target) && e.column.line !== false;
    const drawn = edges.filter(isDrawn);
    const outgoing = c => edges.filter(e => e.column === c && e.target);
    const incoming = c => edges.filter(e => e.targetColumn === c);
    const edgesOfTable = id => drawn.filter(e => e.table.id === id || e.target.id === id).map(e => e.id);
    const edgeDropped = e => columnPresence(e.table, e.column) === 'dropped' || presenceOf(e.target) === 'dropped';

    const routeOf = e => {
      const a = e.table;
      const b = e.target;
      if (a.col === b.col) {
        const side = e.column.side === 'left' ? 'left' : 'right';
        return {exit: side, enter: side, segments: [{axis: 'v', gutter: side === 'right' ? a.col : a.col - 1, span: [a.row, b.row]}]};
      }
      const dir = Math.sign(b.col - a.col);
      const [exit, enter] = dir > 0 ? ['right', 'left'] : ['left', 'right'];
      const g1 = dir > 0 ? a.col : a.col - 1;
      const g2 = dir > 0 ? b.col - 1 : b.col;
      if (g1 === g2) return {exit, enter, segments: [{axis: 'v', gutter: g1, span: [a.row, b.row]}]};
      const lane = Number.isInteger(e.column.via) ? e.column.via : b.row > a.row ? b.row - 1 : b.row < a.row ? b.row : a.row;
      return {exit, enter, segments: [
        {axis: 'v', gutter: g1, span: [a.row, lane + 0.5]},
        {axis: 'h', gutter: lane, span: [g1 + 0.5, g2 + 0.5]},
        {axis: 'v', gutter: g2, span: [lane + 0.5, b.row]}
      ]};
    };
    const routes = new Map(drawn.map(e => [e.id, routeOf(e)]));
    const segments = drawn.flatMap(e => routes.get(e.id).segments.map((s, i) => ({
      key: `${e.id}#${i}`,
      gutter: `${s.axis}${s.gutter}`,
      lo: Math.min(...s.span),
      hi: Math.max(...s.span)
    })));
    const byGutter = segments.reduce((m, s) => m.set(s.gutter, [...(m.get(s.gutter) ?? []), s]), new Map());
    const lanes = new Map([...byGutter.values()].flatMap(packLanes).map(p => [p.key, p]));
    const laneCount = gutter => byGutter.has(gutter) ? lanes.get(byGutter.get(gutter)[0].key).of : 0;
    const gutterPx = (axis, g) => Math.max(axis === 'v' ? MIN_V : MIN_H, (laneCount(`${axis}${g}`) + 1) * LANE);

    const canvas = el('div', {class: 'data-model-canvas'});
    Object.assign(canvas.style, {
      gridTemplateColumns: Array.from({length: gridCols * 2 + 1}, (_, i) => i % 2 ? `${COL_W}px` : `${gutterPx('v', i / 2)}px`).join(' '),
      gridTemplateRows: Array.from({length: gridRows * 2 + 1}, (_, i) => i % 2 ? 'auto' : `${gutterPx('h', i / 2)}px`).join(' ')
    });
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'data-model-edges');
    svg.setAttribute('aria-hidden', 'true');
    const edgeLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    svg.append(edgeLayer);

    const boxNodes = new Map();
    const headNodes = new Map();
    const colNodes = new Map();

    const markEdges = () => {
      const on = new Set([...view.hot, ...(view.pinned ? edgesOfTable(view.pinned) : [])]);
      svg.classList.toggle('data-model-edges--focus', on.size > 0);
      edgeLayer.querySelectorAll('.data-model-edge').forEach(g => g.classList.toggle('data-model-edge--on', on.has(g.dataset.edge)));
    };
    const visibleColumn = c => Boolean(colNodes.get(c.id)?.getClientRects().length);
    const endRefs = (t, c) => visibleColumn(c) ? [ctx.ref(c.id)] : [ctx.ref(t.id)];

    const edgeMarkup = (e, geo) => {
      const r = routes.get(e.id);
      const a = geo.rect(boxNodes.get(e.table.id));
      const b = geo.rect(boxNodes.get(e.target.id));
      const sy0 = geo.anchorY(e.table, e.column);
      const ty0 = geo.anchorY(e.target, e.targetColumn);
      const [sy, ty] = e.table === e.target && Math.abs(sy0 - ty0) < 8 ? [sy0 + 5, ty0 - 5] : [sy0, ty0];
      const sx = r.exit === 'right' ? a.r : a.l;
      const tx = r.enter === 'right' ? b.r : b.l;
      const sd = r.exit === 'right' ? 1 : -1;
      const td = r.enter === 'right' ? 1 : -1;
      const vx = i => geo.laneX(r.segments[i].gutter, `${e.id}#${i}`);
      const points = r.segments.length === 1
        ? [[sx, sy], [vx(0), sy], [vx(0), ty], [tx, ty]]
        : [[sx, sy], [vx(0), sy], [vx(0), geo.laneY(r.segments[1].gutter, `${e.id}#1`)], [vx(2), geo.laneY(r.segments[1].gutter, `${e.id}#1`)], [vx(2), ty], [tx, ty]];
      const d = roundedPath(points);
      const unique = isUnique(e.table, e.column);
      const optional = Boolean(columnView(e.column).null);
      const marks = [
        unique ? bar(sx, sy, sd, 5) : crowFoot(sx, sy, sd),
        bar(tx, ty, td, 5),
        optional ? '' : bar(tx, ty, td, 9)
      ].join('');
      const dots = [
        ring(sx + sd * (unique ? 11 : 13), sy),
        optional ? ring(tx + td * 11, ty) : ''
      ].join('');
      return `<g class="data-model-edge${edgeDropped(e) ? ' data-model-edge--dropped' : ''}" data-edge="${esc(e.id)}"><path class="data-model-edge-hit" d="${d}"/><path class="data-model-edge-line" d="${d}"/><path class="data-model-edge-mark" d="${marks}"/>${dots}</g>`;
    };

    const draw = () => {
      view.frame = 0;
      if (!canvas.offsetWidth) return;
      const style = getComputedStyle(canvas);
      const xs = trackStarts(style.gridTemplateColumns);
      const ys = trackStarts(style.gridTemplateRows);
      if (xs.length !== gridCols * 2 + 2 || ys.length !== gridRows * 2 + 2 || [...xs, ...ys].some(Number.isNaN)) return;
      const origin = canvas.getBoundingClientRect();
      const scale = origin.width / canvas.offsetWidth || 1;
      const rect = node => {
        const r = node.getBoundingClientRect();
        return {l: (r.left - origin.left) / scale, r: (r.right - origin.left) / scale, t: (r.top - origin.top) / scale, b: (r.bottom - origin.top) / scale};
      };
      const along = (starts, gutter, key) => {
        const at = lanes.get(key);
        const from = starts[gutter * 2];
        return from + (at.lane + 1) * (starts[gutter * 2 + 1] - from) / (at.of + 1);
      };
      const geo = {
        rect,
        laneX: (gutter, key) => along(xs, gutter, key),
        laneY: (gutter, key) => along(ys, gutter, key),
        anchorY: (t, c) => {
          const r = rect(visibleColumn(c) ? colNodes.get(c.id) : headNodes.get(t.id));
          return (r.t + r.b) / 2;
        }
      };
      edgeLayer.innerHTML = drawn.map(e => edgeMarkup(e, geo)).join('');
      markEdges();
    };
    const scroller = el('div', {class: 'data-model-scroll'});
    const sizer = el('div', {class: 'data-model-sizer'}, canvas);
    scroller.append(sizer);
    const room = () => {
      const style = getComputedStyle(scroller);
      return scroller.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    };
    const applyFit = () => {
      const scale = view.fit && canvas.offsetWidth ? Math.min(1, room() / canvas.offsetWidth) : 1;
      canvas.style.transform = scale < 1 ? `scale(${scale})` : '';
      Object.assign(sizer.style, scale < 1 ? {width: `${canvas.offsetWidth * scale}px`, height: `${canvas.offsetHeight * scale}px`} : {width: '', height: ''});
      sizer.classList.toggle('data-model-sizer--fit', scale < 1);
    };
    const scheduleDraw = () => {
      if (!view.frame) view.frame = requestAnimationFrame(() => {
        applyFit();
        draw();
      });
    };
    const fitButton = el('button', {
      type: 'button',
      class: 'dm-button dm-button--quiet data-model-fit',
      'aria-pressed': 'false',
      title: 'Scale the diagram to the width of the page',
      onclick: () => {
        view.fit = !view.fit;
        fitButton.setAttribute('aria-pressed', String(view.fit));
        fitButton.textContent = view.fit ? 'Actual size' : 'Fit width';
        scheduleDraw();
      }
    }, 'Fit width');

    const levelOf = t => view.overrides.get(t.id) ?? view.mode;
    const columnShown = (t, c, level) => level === 'all' || (level === 'keys' && isKey(c) && columnPresence(t, c) !== 'dropped');

    const typeText = (t, c) => {
      const v = columnView(c);
      const stub = c.ref && c.line === false ? columnById.get(c.ref)?.table.id : null;
      return stub ? `→ ${stub}` : `${v.sql}${v.null ? '?' : ''}`;
    };
    const columnLabel = (t, c) => {
      const v = columnView(c);
      const target = columnById.get(c.ref ?? '');
      return [
        c.name,
        v.sql,
        v.null ? 'nullable' : null,
        c.pk ? 'primary key' : null,
        target ? `references ${c.ref}` : null,
        columnPresence(t, c) === 'dropped' ? 'dropped by an answer' : null
      ].filter(Boolean).join(', ');
    };

    const relationText = e => {
      const optional = Boolean(columnView(e.column).null);
      const near = isUnique(e.table, e.column) ? `at most one ${e.table.id} row` : `any number of ${e.table.id} rows`;
      return `Each ${e.table.id} row points at ${optional ? 'zero or one' : 'exactly one'} ${e.target.id} row; a ${e.target.id} row has ${near}.`;
    };

    const tagRow = t => el('span', {class: 'data-model-tags'},
      t.fork ? el('span', {class: 'dm-tag dm-tag--fork'}, 'Fork') : null,
      ...requirementsOf(t).map(r => el('span', {class: 'dm-tag data-model-tag-if', title: requirementText(r)}, `If ${r.question}`)),
      t.note ? el('span', {class: 'dm-tag dm-tag--constraint'}, 'Constraint') : null);

    const tipQuestions = qs => qs.length ? el('div', {},
      el('div', {class: 'dm-tooltip-sec'}, 'Shaped by'),
      el('ul', {class: 'data-model-tip-qs'}, ...qs.slice(0, 6).map(q => el('li', {},
        el('code', {}, q.id),
        el('span', {}, q.q),
        el('em', {class: answers.isDone(q) ? 'data-model-tip-done' : ''}, ctx.questionStatus(q).text)))),
      qs.length > 6 ? el('p', {class: 'data-model-tip-more'}, `and ${qs.length - 6} more in the detail`) : null) : null;

    const tableTip = t => {
      const fork = t.fork ? questions.get(t.fork) : null;
      const r = resolved(t);
      return el('div', {class: 'data-model-tip'},
        tagRow(t),
        el('h3', {}, el('code', {}, t.id)),
        el('p', {}, t.what),
        el('p', {class: 'data-model-tip-facts'}, `${groupById.get(t.group)?.label ?? t.group} · ${t.columns.length} columns${r.rows ? ` · ${r.rows}` : ''}`),
        presenceText(t) ? el('p', {class: `data-model-tip-presence data-model-tip-presence--${presenceOf(t)}`}, presenceText(t)) : null,
        fork ? el('div', {class: 'data-model-tip-fork'}, el('div', {class: 'dm-tooltip-sec'}, `Fork ${fork.id}`), el('p', {}, fork.q)) : null,
        tipQuestions(tableQuestions(t).filter(q => q !== fork)),
        el('div', {class: 'dm-tooltip-hint'}, 'Click for every column, index and constraint.'));
    };

    const columnTip = (t, c) => {
      const v = columnView(c);
      const out = outgoing(c);
      const inc = incoming(c);
      return el('div', {class: 'data-model-tip'},
        el('h3', {}, el('code', {}, `${t.id}.${c.name}`)),
        el('p', {class: 'data-model-tip-type'},
          el('code', {}, v.sql),
          el('span', {}, v.null ? 'null' : 'not null'),
          v.defaultText ? el('span', {}, `default ${v.defaultText}`) : null,
          v.generated ? el('span', {}, `generated as ${v.generated}`) : null,
          v.shared ? el('span', {class: 'data-model-tip-shared'}, `@${v.shared.name}`) : null),
        v.check ? el('p', {}, el('b', {}, 'Check '), el('code', {}, v.check)) : null,
        ...out.map(e => el('p', {class: 'data-model-tip-rel'}, el('b', {}, 'References '), el('code', {}, e.column.ref), ' ', relationText(e))),
        inc.length ? el('p', {class: 'data-model-tip-rel'}, el('b', {}, 'Referenced by '), inc.map(e => e.id).join(', ')) : null,
        v.note ? el('p', {}, v.note) : null,
        presenceText(c) ? el('p', {class: `data-model-tip-presence data-model-tip-presence--${presenceOf(c)}`}, presenceText(c)) : null,
        tipQuestions(columnQuestions(c)),
        c.alternatives?.length ? el('p', {class: 'data-model-tip-more'}, `${c.alternatives.length} alternative${c.alternatives.length > 1 ? 's' : ''} in the detail`) : null,
        el('div', {class: 'dm-tooltip-hint'}, 'Click for the full definition.'));
    };

    const focusColumn = (t, c, anchor) => {
      const out = outgoing(c);
      const inc = incoming(c);
      view.hot = [...out, ...inc].filter(isDrawn).map(e => e.id);
      if (out.length || inc.length) ctx.highlight([ctx.ref(c.id), ...out.flatMap(e => endRefs(e.target, e.targetColumn)), ...inc.flatMap(e => endRefs(e.table, e.column))]);
      markEdges();
      ctx.markQuestions(columnQuestions(c).map(q => q.id));
      ctx.tooltip.show(anchor, columnTip(t, c));
    };
    const release = () => {
      view.hot = [];
      ctx.clearHighlight();
      markEdges();
      ctx.markQuestions([]);
      ctx.tooltip.hide();
    };

    const makeColumn = t => c => {
      const badge = el('span', {class: 'data-model-key'});
      const type = el('span', {class: 'data-model-col-type'});
      const mark = el('span', {class: 'data-model-col-mark', 'aria-hidden': 'true'});
      const button = el('button', {type: 'button', class: 'data-model-col', tabIndex: -1, dataset: {col: c.id}},
        badge,
        el('span', {class: 'data-model-col-name'}, c.name),
        type,
        mark);
      const item = el('li', {class: 'data-model-col-item'}, button);
      ctx.registerElement(c.id, button, {label: `${t.id}.${c.name}`, reveal: () => setLevel(t, 'all')});
      colNodes.set(c.id, button);
      const enter = event => {
        if (event.type === 'focus' && !button.matches(':focus-visible')) return;
        focusColumn(t, c, button);
      };
      ctx.hover(button, enter, release);
      button.addEventListener('click', () => pin(t.id, c.id));
      const refresh = () => {
        const presence = columnPresence(t, c);
        const linked = columnQuestions(c);
        const code = keyBadge(c);
        badge.textContent = code;
        badge.className = `data-model-key${code ? ` data-model-key--${code.toLowerCase()}` : ''}`;
        badge.title = KEY_TITLES[code] ?? '';
        type.textContent = typeText(t, c);
        button.setAttribute('aria-label', columnLabel(t, c));
        button.classList.toggle('data-model-col--dropped', presence === 'dropped');
        button.classList.toggle('data-model-col--assumed', presence === 'assumed');
        mark.className = `data-model-col-mark${linked.some(q => q.kind === 'fork') ? ' data-model-col-mark--fork' : linked.length ? ' data-model-col-mark--open' : c.alternatives?.length ? ' data-model-col-mark--alt' : ''}`;
      };
      return {c, item, refresh};
    };

    const setLevel = (t, level) => {
      view.overrides.set(t.id, level);
      applyLevel(t);
      scheduleDraw();
    };
    const levelHandlers = new Map();
    const applyLevel = t => levelHandlers.get(t.id)?.();

    const makeTable = t => {
      const cols = t.columns.map(makeColumn(t));
      const list = el('ul', {class: 'data-model-cols'}, ...cols.map(x => x.item));
      const sub = el('small', {class: 'data-model-sub'});
      const status = el('span', {class: 'data-model-status'});
      const tags = el('span', {class: 'data-model-tags-slot'});
      const head = el('button', {type: 'button', class: 'data-model-head'},
        tags,
        el('span', {class: 'data-model-name-row'}, el('b', {class: 'data-model-name'}, t.id), status),
        sub);
      const more = el('button', {type: 'button', class: 'data-model-more'});
      const box = el('article', {class: 'data-model-table', dataset: {table: t.id}}, head, list, more);
      Object.assign(box.style, {gridColumn: String(t.col * 2), gridRow: String(t.row * 2)});
      ctx.registerElement(t.id, box, {label: t.id});
      boxNodes.set(t.id, box);
      headNodes.set(t.id, head);

      levelHandlers.set(t.id, () => {
        const level = levelOf(t);
        const present = cols.filter(x => columnPresence(t, x.c) !== 'dropped');
        const shownCount = cols.filter(x => columnShown(t, x.c, level)).length;
        cols.forEach(x => {
          x.item.hidden = !columnShown(t, x.c, level);
        });
        list.hidden = shownCount === 0;
        const hiddenCount = present.filter(x => !columnShown(t, x.c, level)).length;
        more.hidden = level !== 'all' && hiddenCount === 0;
        more.textContent = level === 'all' ? 'Show fewer' : shownCount ? `${hiddenCount} more column${hiddenCount === 1 ? '' : 's'}` : `${present.length} column${present.length === 1 ? '' : 's'}`;
        more.setAttribute('aria-expanded', String(level === 'all'));
        more.setAttribute('aria-label', `${level === 'all' ? 'Show fewer columns of' : 'Show every column of'} ${t.id}`);
        box.dataset.level = level;
      });
      more.addEventListener('click', () => setLevel(t, levelOf(t) === 'all' ? view.mode === 'all' ? 'keys' : view.mode : 'all'));

      const enter = event => {
        if (event.type === 'focus' && !head.matches(':focus-visible')) return;
        view.hot = edgesOfTable(t.id);
        markEdges();
        ctx.markQuestions(tableQuestions(t).map(q => q.id));
        ctx.tooltip.show(head, tableTip(t));
      };
      ctx.hover(head, enter, release);
      head.addEventListener('click', () => {
        if (view.pinned === t.id) ctx.drawer.close();
        else pin(t.id);
      });
      box.addEventListener('keydown', event => {
        const moves = {ArrowDown: 1, ArrowUp: -1, Home: -Infinity, End: Infinity};
        if (!(event.key in moves)) return;
        const stops = [head, ...cols.map(x => colNodes.get(x.c.id)).filter(node => node.getClientRects().length)];
        const at = stops.indexOf(document.activeElement);
        if (at < 0) return;
        event.preventDefault();
        const step = moves[event.key];
        stops[Number.isFinite(step) ? Math.max(0, Math.min(stops.length - 1, at + step)) : step < 0 ? 0 : stops.length - 1].focus();
      });

      return ctx.live(box, () => {
        const presence = presenceOf(t);
        const fork = t.fork ? questions.get(t.fork) : null;
        const choice = fork ? ctx.chosen(fork) : null;
        const qs = questions.decisions(tableQuestions(t));
        const open = qs.filter(answers.isOpen).length;
        tags.replaceChildren(...(t.fork || t.requires || t.note ? [tagRow(t)] : []));
        sub.textContent = presence === 'dropped' ? presenceText(t) : choice ? `Chosen: ${choice.label}` : '';
        sub.hidden = !sub.textContent;
        sub.classList.toggle('data-model-sub--chosen', Boolean(choice) && presence !== 'dropped');
        status.innerHTML = qs.length ? open ? `<span class="data-model-open">${open} open</span>` : `<span class="data-model-done">${icon('check')}</span>` : '';
        status.title = qs.length ? `${qs.length - open} of ${qs.length} decisions resolved` : '';
        head.setAttribute('aria-label', [`${t.id} table`, `${t.columns.length} columns`, t.fork ? 'fork' : null, presenceText(t) || null, qs.length ? `${open} open decisions` : null].filter(Boolean).join(', '));
        box.classList.toggle('data-model-table--fork', Boolean(t.fork));
        box.classList.toggle('data-model-table--constraint', Boolean(t.note));
        ['always', 'kept', 'assumed', 'dropped'].forEach(state => box.classList.toggle(`data-model-table--${state}`, state === presence));
        box.classList.toggle('data-model-table--changed', ctx.changedBy(tableRefs(t)).length > 0);
        box.classList.toggle('data-model-table--settled', qs.length > 0 && open === 0);
        cols.forEach(x => x.refresh());
        applyLevel(t);
        scheduleDraw();
      });
    };

    const groupBounds = g => {
      const members = tables.filter(t => t.group === g.id);
      return members.length ? {
        c0: Math.min(...members.map(t => t.col)), c1: Math.max(...members.map(t => t.col)),
        r0: Math.min(...members.map(t => t.row)), r1: Math.max(...members.map(t => t.row))
      } : null;
    };
    const makeBackdrop = g => {
      const b = groupBounds(g);
      if (!b) return null;
      const node = el('div', {class: 'data-model-group', style: {gridColumn: `${b.c0 * 2} / ${b.c1 * 2 + 1}`, gridRow: `${b.r0 * 2} / ${b.r1 * 2 + 1}`}},
        el('span', {class: 'data-model-group-label', title: g.what ?? ''}, g.label));
      ctx.registerElement(g.id, node, {label: g.label});
      return node;
    };

    canvas.append(...groups.map(makeBackdrop).filter(Boolean), svg, ...tables.map(makeTable));

    svg.addEventListener('pointerover', event => {
      const g = event.target.closest?.('.data-model-edge');
      const e = g ? edgeById.get(g.dataset.edge) : null;
      if (!e) return;
      view.hot = [e.id];
      ctx.highlight([...endRefs(e.table, e.column), ...endRefs(e.target, e.targetColumn)]);
      markEdges();
      ctx.tooltip.show({x: event.clientX, y: event.clientY}, el('div', {class: 'data-model-tip'},
        el('h3', {}, el('code', {}, e.id), ' → ', el('code', {}, e.column.ref)),
        el('p', {}, relationText(e)),
        e.column.onDelete ? el('p', {}, el('b', {}, 'On delete '), e.column.onDelete) : null,
        edgeDropped(e) ? el('p', {class: 'data-model-tip-presence data-model-tip-presence--dropped'}, 'Dropped by the current answers.') : null));
    });
    svg.addEventListener('pointerout', event => {
      const g = event.target.closest?.('.data-model-edge');
      if (g && !g.contains(event.relatedTarget)) release();
    });

    const tableButton = (id, label = id) => el('button', {
      type: 'button',
      class: 'dm-ref',
      onclick: () => pin(id),
      onmouseenter: () => ctx.highlight([ctx.ref(id)]),
      onmouseleave: () => ctx.clearHighlight()
    }, el('span', {class: 'dm-ref-label'}, label));
    const questionChip = q => {
      const state = el('span', {class: 'data-model-qchip-state'});
      const chip = ctx.lights(el('button', {type: 'button', class: 'data-model-qchip', title: q.q, onclick: () => ctx.openQuestion(q)},
        q.tab !== KEY ? ctx.tabBadge(q.tab) : null, el('code', {}, q.id), state), () => q.targets);
      return ctx.live(chip, () => {
        state.textContent = ctx.questionStatus(q).text;
        chip.classList.toggle('data-model-qchip--done', answers.isDone(q));
      });
    };
    const presenceBlock = item => {
      if (!requirementsOf(item).length) return null;
      const line = el('p', {class: 'data-model-presence'});
      ctx.live(line, () => {
        line.textContent = presenceText(item);
        line.className = `data-model-presence data-model-presence--${presenceOf(item)}`;
      });
      return el('div', {class: 'data-model-presence-wrap'}, line, ...requirementsOf(item).map(r => questions.get(r.question)).filter(Boolean).map(q => ctx.question(q, {compact: true})));
    };
    const altList = alternatives => el('ul', {class: 'data-model-alts'}, ...alternatives.map(a => el('li', {}, el('b', {}, a.label), el('span', {}, a.impact))));
    const definitionRow = (label, value) => value ? [el('dt', {}, label), el('dd', {}, value)] : [];

    const columnDetail = (t, c) => {
      const facts = el('dl', {class: 'data-model-facts'});
      const shapeQs = columnQuestions(c).filter(q => !requirementsOf(c).some(r => r.question === q.id));
      const out = outgoing(c);
      const inc = incoming(c);
      const note = el('p', {class: 'data-model-note'});
      ctx.live(note, () => {
        note.textContent = resolved(c).note ?? '';
        note.hidden = !note.textContent;
      });
      ctx.live(facts, () => {
        const v = columnView(c);
        facts.replaceChildren(
          ...definitionRow('Type', el('span', {}, el('code', {}, v.sql), v.shared ? el('span', {class: 'data-model-muted'}, ` shared type @${v.shared.name}${v.shared.question ? `, set by ${v.shared.question}` : ''}`) : null)),
          ...definitionRow('Null', v.null ? 'Nullable' : 'NOT NULL'),
          ...definitionRow('Default', v.defaultText ? el('code', {}, v.defaultText) : null),
          ...definitionRow('Generated', v.generated ? el('code', {}, `always as (${v.generated}) stored`) : null),
          ...definitionRow('Check', v.check ? el('code', {}, v.check) : null),
          ...definitionRow('Key', [c.pk ? 'Primary key' : null, isUnique(t, c) && !c.pk ? 'Unique' : null].filter(Boolean).join(', ') || null),
          ...definitionRow('Personal data', v.pii ? 'Yes' : null));
      });
      return el('div', {class: 'data-model-dcol-detail'},
        facts,
        note,
        ...out.map(e => el('div', {class: 'data-model-rel'},
          el('span', {class: 'dm-q-label'}, 'References'),
          tableButton(e.target.id, e.column.ref),
          el('span', {class: 'data-model-muted'}, `${relationText(e)}${e.column.onDelete ? ` On delete ${e.column.onDelete}.` : ''}${isDrawn(e) ? '' : ' Drawn as a label, not a line.'}`))),
        inc.length ? el('div', {class: 'data-model-rel'}, el('span', {class: 'dm-q-label'}, 'Referenced by'), el('div', {class: 'dm-refs'}, ...inc.map(e => tableButton(e.table.id, e.id)))) : null,
        presenceBlock(c),
        c.variants ? el('p', {class: 'data-model-muted'}, `Changes with ${c.variants.question}: ${Object.keys(c.variants.by ?? {}).map(oid => optionLabel(c.variants.question, oid)).join(', ')}.`) : null,
        c.alternatives?.length ? el('div', {}, el('span', {class: 'dm-q-label'}, 'Alternatives'), altList(c.alternatives)) : null,
        shapeQs.length ? el('div', {class: 'data-model-dcol-qs'}, el('span', {class: 'dm-q-label'}, 'Shaped by'), ctx.questionList(shapeQs)) : null);
    };

    const drawerColumn = (t, focusId) => c => {
      const bodyId = ctx.uid('data-model-dc');
      const badge = el('span', {class: 'data-model-key'});
      const type = el('code', {class: 'data-model-dcol-type'});
      const flags = el('span', {class: 'data-model-dcol-flags'});
      const head = el('button', {type: 'button', class: 'data-model-dcol-head', 'aria-expanded': 'false', 'aria-controls': bodyId},
        badge,
        el('code', {class: 'data-model-dcol-name'}, c.name),
        type,
        flags,
        el('span', {class: 'data-model-dcol-chevron', html: icon('chevron')}));
      const body = el('div', {class: 'data-model-dcol-body', id: bodyId, hidden: true});
      const node = el('div', {class: 'data-model-dcol', dataset: {col: c.id}}, head, body);
      const setOpen = ctx.disclose({toggle: head, body, node, fill: () => columnDetail(t, c)});
      head.addEventListener('mouseenter', () => ctx.highlight([ctx.ref(c.id)]));
      head.addEventListener('mouseleave', () => ctx.clearHighlight());
      if (c.id === focusId) setOpen(true);
      return ctx.live(node, () => {
        const v = columnView(c);
        const presence = columnPresence(t, c);
        const linked = columnQuestions(c);
        const code = keyBadge(c);
        badge.textContent = code;
        badge.className = `data-model-key${code ? ` data-model-key--${code.toLowerCase()}` : ''}`;
        type.textContent = v.sql;
        flags.replaceChildren(...[
          v.null ? el('span', {class: 'data-model-flag'}, 'null') : null,
          presence === 'dropped' ? el('span', {class: 'data-model-flag data-model-flag--dropped'}, 'dropped') : null,
          presence === 'assumed' ? el('span', {class: 'data-model-flag data-model-flag--assumed'}, `if ${requirementsOf(c).map(r => r.question).join(', ')}`) : null,
          linked.length ? el('span', {class: 'data-model-flag data-model-flag--q'}, linked.map(q => q.id).join(' ')) : null,
          c.alternatives?.length ? el('span', {class: 'data-model-flag'}, 'alt') : null
        ].filter(Boolean));
        node.classList.toggle('data-model-dcol--dropped', presence === 'dropped');
      });
    };

    const indexList = t => el('ul', {class: 'data-model-indexes'}, ...(t.indexes ?? []).map(ix => el('li', {},
      el('div', {class: 'data-model-index-head'},
        el('code', {class: 'data-model-index-name'}, ix.name),
        ix.unique ? el('span', {class: 'data-model-flag'}, 'unique') : null,
        ix.using ? el('span', {class: 'data-model-flag'}, ix.using) : null,
        ix.where ? el('span', {class: 'data-model-flag'}, 'partial') : null),
      el('code', {class: 'data-model-index-cols'}, `(${(ix.columns ?? []).join(', ')})${ix.where ? ` where ${ix.where}` : ''}`),
      ix.why ? el('span', {class: 'data-model-muted'}, ix.why) : null)));
    const ruleList = t => el('ul', {class: 'data-model-rules'},
      ...(t.checks ?? []).map(ch => el('li', {}, el('code', {class: 'data-model-index-name'}, ch.name), el('code', {}, `check (${ch.expr})`), ch.why ? el('span', {class: 'data-model-muted'}, ch.why) : null)),
      ...(t.invariants ?? []).map(text => el('li', {class: 'data-model-invariant'}, el('span', {class: 'dm-q-label'}, 'Invariant'), el('span', {}, text))));

    const drawerBody = (t, focusId) => {
      const fork = t.fork ? questions.get(t.fork) : null;
      const reqIds = requirementsOf(t).map(r => r.question);
      const others = tableQuestions(t).filter(q => q !== fork && !reqIds.includes(q.id));
      const facts = el('dl', {class: 'data-model-facts data-model-facts--table'});
      ctx.live(facts, () => {
        const r = resolved(t);
        facts.replaceChildren(
          ...definitionRow('Group', groupById.get(t.group)?.label ?? t.group),
          ...definitionRow('Rows', r.rows),
          ...definitionRow('Partitioning', r.partition),
          ...definitionRow('Retention', r.retention));
      });
      const changes = el('div', {});
      ctx.live(changes, () => {
        const changed = ctx.changedBy(tableRefs(t));
        changes.replaceChildren(...(changed.length ? [section('Your answers that change this table', ctx.changeList(changed))] : []));
      });
      const relations = [...t.columns.flatMap(outgoing), ...t.columns.flatMap(incoming)];
      return el('div', {class: 'data-model-drawer'},
        el('p', {class: 'data-model-what'}, t.what),
        facts,
        t.note ? el('div', {class: 'data-model-constraint'}, el('span', {class: 'dm-q-label'}, 'Constraint'), t.note) : null,
        presenceBlock(t),
        fork ? section('Fork in the road', ctx.question(fork, {open: true})) : null,
        section(`Columns (${t.columns.length})`, el('div', {class: 'data-model-dcols'}, ...t.columns.map(drawerColumn(t, focusId)))),
        t.indexes?.length ? section('Indexes', indexList(t)) : null,
        t.checks?.length || t.invariants?.length ? section('Constraints and invariants', ruleList(t)) : null,
        t.alternatives?.length ? section('Alternatives for this table', altList(t.alternatives)) : null,
        relations.length ? section('Related tables', el('div', {class: 'dm-refs'}, ...ctx.unique(relations.map(e => e.table === t ? e.target.id : e.table.id)).filter(id => id !== t.id).map(id => tableButton(id)))) : null,
        others.length ? section('Questions that shape this table', ctx.progress(others), ctx.questionList(others)) : null,
        changes,
        t.see?.length ? ctx.refList(t.see, 'See also') : null,
        el('div', {class: 'data-model-drawer-actions'}, el('button', {type: 'button', class: 'dm-button', onclick: () => ctx.jump(ctx.ref(t.id))}, el('span', {html: icon('target')}), el('span', {}, 'Show in diagram'))));
    };

    const pin = (id, focusId = null) => {
      view.pinned = id;
      boxNodes.forEach((node, key) => node.classList.toggle('data-model-table--pinned', key === id));
      markEdges();
      if (id === null) return;
      const t = tableById.get(id);
      const body = drawerBody(t, focusId);
      ctx.tooltip.hide();
      ctx.drawer.open({
        title: t.id,
        kicker: [el('span', {class: 'dm-kicker-text'}, groupById.get(t.group)?.label ?? ''), tagRow(t)],
        body,
        key: `${KEY}:${id}`,
        onClose: () => {
          if (view.pinned === id) pin(null);
        }
      });
      if (focusId) requestAnimationFrame(() => body.querySelector(`.data-model-dcol[data-col="${CSS.escape(focusId)}"]`)?.scrollIntoView({block: 'center'}));
    };

    const setMode = mode => {
      view.mode = mode;
      view.overrides.clear();
      modeButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
      tables.forEach(applyLevel);
      scheduleDraw();
    };
    const modeButtons = MODES.map(([mode, label]) => el('button', {type: 'button', class: 'dm-seg-button', 'aria-pressed': String(mode === view.mode), dataset: {mode}, onclick: () => setMode(mode)}, label));

    const legend = el('div', {class: 'dm-legend data-model-legend'},
      el('span', {class: 'dm-key'}, el('span', {class: 'dm-swatch dm-swatch--fork'}), 'Fork'),
      el('span', {class: 'dm-key'}, el('span', {class: 'dm-swatch data-model-swatch--assumed'}), 'Exists under an assumed answer'),
      el('span', {class: 'dm-key'}, el('span', {class: 'dm-swatch data-model-swatch--dropped'}), 'Dropped by the answers'),
      el('span', {class: 'dm-key'}, el('span', {class: 'dm-changed-dot'}), 'Changed by an answer'),
      el('span', {class: 'dm-key'}, el('span', {class: 'data-model-col-mark data-model-col-mark--fork'}), 'Column shaped by a question'),
      el('span', {class: 'dm-key'}, el('span', {class: 'data-model-col-mark data-model-col-mark--alt'}), 'Has alternatives'),
      el('span', {class: 'dm-key'}, el('code', {}, 'text?'), 'Nullable'),
      el('span', {class: 'dm-key'}, el('span', {html: NOTATION.one}), 'Exactly one'),
      el('span', {class: 'dm-key'}, el('span', {html: NOTATION.optional}), 'Zero or one'),
      el('span', {class: 'dm-key'}, el('span', {html: NOTATION.many}), 'Many'));

    const usesType = ty => tables.flatMap(t => t.columns.filter(c => c.type === `@${ty.name}`).map(c => ctx.ref(c.id)));
    const typeCard = ty => {
      const resolvedType = el('code', {class: 'data-model-type-sql'});
      const users = usesType(ty);
      const card = el('article', {class: 'data-model-card data-model-card--type'},
        el('div', {class: 'data-model-card-head'}, el('code', {class: 'data-model-type-name'}, `@${ty.name}`), el('span', {class: 'data-model-muted', 'aria-hidden': 'true'}, '→'), resolvedType),
        el('p', {}, ty.what ?? ''),
        el('div', {class: 'data-model-card-foot'},
          ty.question && questions.get(ty.question) ? questionChip(questions.get(ty.question)) : null,
          el('span', {class: 'data-model-muted'}, `${users.length} column${users.length === 1 ? '' : 's'}`)));
      card.addEventListener('mouseenter', () => ctx.highlight(users));
      card.addEventListener('mouseleave', () => ctx.clearHighlight());
      ctx.registerElement(ty.id, card, {label: `@${ty.name}`});
      return ctx.live(card, () => {
        const pick = typePick(ty);
        resolvedType.textContent = `${pick.sql}${pick.default ? ` default ${pick.default}` : ''}`;
      });
    };
    const conventionCard = cv => {
      const card = el('article', {class: 'data-model-card'},
        el('div', {class: 'data-model-card-head'}, el('b', {}, cv.label)),
        el('p', {}, cv.rule),
        cv.question && questions.get(cv.question) ? el('div', {class: 'data-model-card-foot'}, questionChip(questions.get(cv.question))) : null);
      ctx.registerElement(cv.id, card, {label: cv.label});
      return card;
    };

    const listRow = t => {
      const match = el('span', {class: 'data-model-li-match'});
      const tags = el('span', {class: 'data-model-li-tags'});
      const node = ctx.lights(el('button', {type: 'button', class: 'data-model-li', onclick: () => pin(t.id)},
        el('code', {class: 'data-model-li-name'}, t.id),
        el('span', {class: 'data-model-li-group'}, groupById.get(t.group)?.label ?? t.group),
        el('span', {class: 'data-model-li-what'}, t.what),
        el('span', {class: 'data-model-li-meta'}, `${t.columns.length} cols`, tags),
        match), () => [ctx.ref(t.id)]);
      ctx.live(node, () => {
        const presence = presenceOf(t);
        const open = tableQuestions(t).filter(answers.isOpen).length;
        tags.replaceChildren(...[
          t.fork ? el('span', {class: 'dm-tag dm-tag--fork'}, 'Fork') : null,
          presence === 'dropped' ? el('span', {class: 'data-model-flag data-model-flag--dropped'}, 'dropped') : null,
          presence === 'assumed' ? el('span', {class: 'data-model-flag data-model-flag--assumed'}, 'assumed') : null,
          open ? el('span', {class: 'data-model-open'}, `${open} open`) : null
        ].filter(Boolean));
        node.classList.toggle('data-model-li--dropped', presence === 'dropped');
      });
      return {t, node, match};
    };
    const tableList = () => {
      const search = el('input', {type: 'search', class: 'data-model-search', placeholder: 'Find a table or column', 'aria-label': 'Find a table or column'});
      const groupFilter = el('select', {class: 'data-model-select', 'aria-label': 'Filter tables by group'},
        el('option', {value: ''}, 'All groups'),
        ...groups.map(g => el('option', {value: g.id}, g.label)));
      const count = el('span', {class: 'data-model-list-count', 'aria-live': 'polite'});
      const rows = tables.map(listRow);
      const empty = el('p', {class: 'data-model-list-empty', hidden: true}, 'No table or column matches.');
      const apply = () => {
        const term = search.value.trim().toLowerCase();
        const shown = rows.filter(row => {
          const columns = term ? row.t.columns.filter(c => c.name.toLowerCase().includes(term)) : [];
          const hit = !term || row.t.id.toLowerCase().includes(term) || row.t.what.toLowerCase().includes(term) || columns.length > 0;
          const visible = hit && (!groupFilter.value || row.t.group === groupFilter.value);
          row.node.hidden = !visible;
          row.match.textContent = term && columns.length ? `Columns: ${columns.map(c => c.name).join(', ')}` : '';
          row.match.hidden = !row.match.textContent;
          return visible;
        });
        count.textContent = `${shown.length} of ${rows.length} tables`;
        empty.hidden = shown.length > 0;
      };
      search.addEventListener('input', apply);
      groupFilter.addEventListener('change', apply);
      apply();
      return el('div', {class: 'data-model-list'},
        el('div', {class: 'data-model-list-tools'}, search, groupFilter, count),
        el('div', {class: 'data-model-list-rows'}, ...rows.map(row => row.node)),
        empty);
    };

    const outside = questions.ranked(questionsOf([
      ...tables.flatMap(t => [...linkedIds(t), ...t.columns.flatMap(linkedIds)]),
      ...types.map(ty => ty.question),
      ...conventions.map(cv => cv.question)
    ].filter(Boolean)).filter(q => q.tab !== KEY));
    const columnTotal = tables.reduce((n, t) => n + t.columns.length, 0);

    root.append(...[
      ctx.tabHeader({
        title: TITLE,
        lede: 'The schema behind the design: every table grouped by domain and how they relate. Each box shows its keys; switch to all columns, or click a table for every column, index and constraint. Hover a key column to light both ends of its relationship. Tables and columns that depend on an answer change as you answer.',
        aside: own.length ? ctx.progress(own) : null
      }),
      el('div', {class: 'data-model-toolbar'},
        el('div', {class: 'data-model-view'},
          el('span', {class: 'data-model-tool-label'}, 'Show'),
          el('div', {class: 'dm-seg', role: 'group', 'aria-label': 'Columns shown in each table'}, ...modeButtons),
          fitButton,
          el('span', {class: 'data-model-muted data-model-counts'}, `${tables.length} tables · ${columnTotal} columns · ${drawn.length} lines${data.dialect ? ` · ${data.dialect}` : ''}`)),
        legend),
      scroller,
      el('p', {class: 'data-model-hint'}, 'Keyboard: Tab to a table, then the arrow keys move through its columns. Foreign keys to far-away tables are shown as a label, such as → users, rather than a line.'),
      own.length ? ctx.collapsible({
        title: 'Schema decisions',
        meta: ctx.progress(own),
        open: true,
        body: ctx.questionList(questions.ranked(own), {groupBy: 'category', filters: true})
      }) : null,
      types.length || conventions.length ? ctx.collapsible({
        title: 'Conventions and shared types',
        meta: el('span', {}, 'rules every table follows'),
        open: true,
        body: el('div', {class: 'data-model-cards'}, ...types.map(typeCard), ...conventions.map(conventionCard))
      }) : null,
      ctx.collapsible({
        title: 'All tables',
        meta: el('span', {}, `${tables.length} tables in ${groups.length} groups`),
        open: false,
        body: tableList
      }),
      outside.length ? ctx.collapsible({
        title: 'Answers elsewhere that add, drop or reshape tables',
        meta: ctx.progress(outside),
        open: false,
        body: () => ctx.questionList(outside, {showTab: true})
      }) : null
    ].filter(Boolean));

    const observer = new ResizeObserver(scheduleDraw);
    observer.observe(canvas);
    observer.observe(scroller);
    boxNodes.forEach(node => observer.observe(node));
    ctx.onShow(scheduleDraw);
  };

  DesignMap.registerTab({key: KEY, title: TITLE, render});
})();
