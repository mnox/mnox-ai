(() => {
  const TAGNAME = {fork: 'Fork', constraint: 'Constraint', open: 'Open', plg: 'PLG'};
  const GUTTER = 23;
  const RISER = 13;
  const LEGEND = [
    ['fork', 'Fork: the design splits on the answer'],
    ['constraint', 'Constraint: imposed from outside'],
    ['open', 'Open question: shape unknown until answered'],
    ['plain', 'Needed either way']
  ];

  const render = (root, data, ctx) => {
    const {el, esc, questions, answers} = ctx;
    const nodes = data.nodes;
    const edges = data.edges ?? [];
    const rows = data.rows;
    const groups = data.groups ?? [];
    const columns = data.columns ?? 6;
    const byId = new Map(nodes.map(n => [n.id, n]));
    const view = {pinned: null};

    const tagsOf = n => [...(n.kind === 'plain' ? [] : [n.kind]), ...(n.tags ?? [])];
    const tagRow = n => el('span', {class: 'summary-tags'}, ...tagsOf(n).map(t => el('span', {class: `dm-tag dm-tag--${t}`}, TAGNAME[t] ?? t)));
    const landing = n => questions.targeting(ctx.ref(n.id));
    const forkOf = n => n.fork ? questions.get(n.fork) : null;
    const neighbours = n => edges.filter(e => e.from === n.id || e.to === n.id).map(e => byId.get(e.from === n.id ? e.to : e.from)).filter(Boolean);

    const canvas = el('div', {class: 'summary-canvas'});
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'summary-edges');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = '<defs><marker id="summary-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="context-stroke" stroke="none"/></marker></defs><g class="summary-edge-paths"></g>';
    canvas.append(svg);

    const nodeEls = new Map();
    const makeNode = n => {
      const sub = el('small', {class: 'dm-node-sub'});
      const status = el('span', {class: 'dm-node-status'});
      const button = el('button', {type: 'button', class: `dm-node summary-node dm-node--${n.kind}`, 'aria-label': `${n.label}${n.sub ? `, ${n.sub}` : ''}`},
        tagsOf(n).length ? tagRow(n) : null,
        el('b', {class: 'dm-node-label'}, n.label),
        sub,
        status);
      if (n.col) Object.assign(button.style, {gridRow: String(n.row), gridColumn: `${n.col + 1} / span ${n.span ?? 1}`});
      ctx.registerElement(n.id, button, {label: n.label});
      nodeEls.set(n.id, button);
      return ctx.live(button, () => {
        const fork = forkOf(n);
        const choice = fork ? ctx.chosen(fork) : null;
        sub.textContent = choice ? `Chosen: ${choice.label}` : n.sub ?? '';
        sub.hidden = !sub.textContent;
        sub.classList.toggle('dm-node-sub--chosen', Boolean(choice));
        const decisions = questions.decisions(landing(n));
        const open = ctx.openBadge(status, decisions);
        button.classList.toggle('dm-node--changed', ctx.changedBy([ctx.ref(n.id)]).length > 0);
        button.classList.toggle('dm-node--settled', decisions.length > 0 && open === 0);
      });
    };
    const makeStrip = row => el('div', {class: 'summary-strip', style: {gridRow: String(row)}}, ...nodes.filter(n => n.row === row && !n.col).map(makeNode));
    const makeLabel = (text, i) => el('div', {class: 'summary-rowlabel', style: {gridRow: String(i + 1)}}, text);
    const makeBackdrop = g => el('div', {
      class: `summary-backdrop${g.col === columns ? ' summary-backdrop--last' : ''}`,
      style: {gridColumn: String(g.col + 1), gridRow: `${g.fromRow} / ${g.toRow + 1}`}
    }, el('span', {}, g.label));
    const stripRows = ctx.unique(nodes.filter(n => !n.col).map(n => n.row));
    Object.assign(canvas.style, {gridTemplateColumns: `92px repeat(${columns}, minmax(0, 1fr))`, minWidth: `${100 + columns * 190}px`});
    canvas.append(...rows.map(makeLabel), ...groups.map(makeBackdrop), ...stripRows.map(makeStrip), ...nodes.filter(n => n.col).map(makeNode));

    const paths = svg.querySelector('.summary-edge-paths');
    const box = id => {
      const c = canvas.getBoundingClientRect();
      const r = nodeEls.get(id).getBoundingClientRect();
      return {l: r.left - c.left, r: r.right - c.left, t: r.top - c.top, b: r.bottom - c.top, cx: (r.left + r.right) / 2 - c.left, cy: (r.top + r.bottom) / 2 - c.top};
    };
    const riserX = e => e.side === 'left' ? box(e.via).l - RISER : box(e.via).r + RISER;
    const ROUTES = {
      elbow: (a, b) => `M${a.cx},${a.b}V${(a.b + b.t) / 2}H${b.cx}V${b.t}`,
      down: (a, b) => `M${a.cx},${a.b}V${b.t}`,
      drop: (a, b) => `M${b.cx},${a.b}V${b.t}`,
      h: (a, b) => a.cx < b.cx ? `M${a.r},${a.cy}H${b.l}` : `M${a.l},${a.cy}H${b.r}`,
      margin: (a, b) => `M${a.l},${a.cy}H${a.l - RISER}V${b.t - GUTTER}H${b.cx}V${b.t}`,
      riser: (a, b, e) => `M${a.cx},${a.b}V${a.b + GUTTER}H${riserX(e)}V${b.t - GUTTER}H${b.cx}V${b.t}`
    };
    const draw = () => {
      if (!canvas.offsetWidth) return;
      paths.innerHTML = edges.map(e => `<path class="summary-edge" data-a="${esc(e.from)}" data-b="${esc(e.to)}" marker-end="url(#summary-arrow)" d="${ROUTES[e.route](box(e.from), box(e.to), e)}"/>`).join('');
      markEdges(view.pinned);
    };
    const markEdges = id => paths.querySelectorAll('path').forEach(p => p.classList.toggle('summary-edge--on', id !== null && (p.dataset.a === id || p.dataset.b === id)));

    const tipLine = q => el('li', {class: 'summary-tip-q'},
      el('code', {}, q.id),
      el('span', {}, q.q),
      answers.isDone(q) ? el('em', {class: 'summary-tip-answer'}, ctx.questionStatus(q).text) : null);
    const tipContent = n => {
      const fork = forkOf(n);
      const others = landing(n).filter(q => q !== fork);
      return el('div', {class: 'summary-tip'},
        tagsOf(n).length ? tagRow(n) : null,
        el('h3', {}, n.label),
        el('p', {}, n.what),
        n.expects ? el('p', {}, el('b', {}, 'Expects: '), n.expects) : null,
        fork ? ctx.forkTip(fork) : null,
        n.note ? el('div', {class: 'dm-tip-con'}, el('div', {class: 'dm-tooltip-sec'}, 'Constraint'), el('p', {}, n.note)) : null,
        others.length ? el('div', {}, el('div', {class: 'dm-tooltip-sec'}, 'Questions that land here'), el('ul', {}, ...others.map(tipLine))) : null,
        el('div', {class: 'dm-tooltip-hint'}, 'Click to open the detail and answer.'));
    };

    const drawerBody = n => {
      const fork = forkOf(n);
      const others = landing(n).filter(q => q !== fork);
      const changed = ctx.changedBy([ctx.ref(n.id)]);
      return el('div', {class: 'summary-drawer'},
        el('p', {class: 'summary-what'}, n.what),
        n.expects ? el('p', {class: 'summary-expects'}, el('span', {class: 'dm-q-label'}, 'Expects'), n.expects) : null,
        n.note ? el('div', {class: 'summary-note'}, el('span', {class: 'dm-q-label'}, 'Constraint'), n.note) : null,
        fork ? ctx.section('Fork in the road', ctx.question(fork, {open: true})) : null,
        others.length ? ctx.section('Questions that land here', ctx.progress(others), ctx.questionList(others)) : null,
        changed.length ? ctx.section('Your answers that change this box', ctx.changeList(changed)) : null,
        neighbours(n).length ? ctx.section('Connected to', el('div', {class: 'dm-refs'}, ...neighbours(n).map(m => el('button', {type: 'button', class: 'dm-ref', onclick: () => pin(m.id)}, el('span', {class: 'dm-ref-label'}, m.label))))) : null);
    };

    const pin = id => {
      view.pinned = id;
      nodeEls.forEach((node, key) => node.classList.toggle('dm-node--pinned', key === id));
      markEdges(id);
      if (id === null) return;
      const n = byId.get(id);
      ctx.tooltip.hide();
      ctx.drawer.open({
        title: n.label,
        kicker: tagsOf(n).length ? tagRow(n) : null,
        body: drawerBody(n),
        key: `summary:${id}`,
        onClose: () => {
          if (view.pinned === id) pin(null);
        }
      });
      nodeEls.get(id).scrollIntoView({block: 'nearest', inline: 'nearest'});
    };

    nodes.forEach(n => {
      const node = nodeEls.get(n.id);
      const enter = event => {
        if (event.type === 'focus' && !node.matches(':focus-visible')) return;
        ctx.tooltip.show(node, tipContent(n));
        markEdges(n.id);
        ctx.markQuestions(landing(n).map(q => q.id));
      };
      const leave = () => {
        ctx.tooltip.hide();
        markEdges(view.pinned);
        ctx.markQuestions([]);
      };
      ctx.hover(node, enter, leave);
      node.addEventListener('click', () => {
        if (view.pinned === n.id) ctx.drawer.close();
        else pin(n.id);
      });
    });

    const allQuestions = questions.all();
    const legend = el('div', {class: 'dm-legend'},
      ...LEGEND.map(([kind, text]) => el('span', {class: 'dm-key'}, el('span', {class: `dm-swatch dm-swatch--${kind}`}), text)),
      el('span', {class: 'dm-key'}, el('span', {class: 'dm-tag dm-tag--plg'}, 'PLG'), 'Growth loop runs through here'),
      el('span', {class: 'dm-key'}, el('span', {class: 'dm-changed-dot'}), 'Changed by an answer'));
    const decisions = questions.decisions(allQuestions);
    const constraints = nodes.filter(n => n.kind === 'constraint');
    const constraintList = () => el('ul', {class: 'summary-constraints'}, ...constraints.map(n => el('li', {},
      el('button', {type: 'button', class: 'summary-constraint', onclick: () => pin(n.id), onmouseenter: () => ctx.highlight([ctx.ref(n.id)]), onmouseleave: () => ctx.clearHighlight()},
        el('b', {}, n.label),
        el('span', {}, n.note)))));

    root.append(...[
      ctx.tabHeader({
        title: 'Summary',
        lede: 'The whole system at a glance, with the unknowns drawn on it. A handful of decisions shape it; everything else is an assumption you can override. Hover a box for the gist, click it to open the detail and answer what lands there. Hover a question or an option to light up the boxes it touches.',
        aside: ctx.progress(allQuestions, {label: 'decisions across the map'})
      }),
      decisions.length ? el('div', {class: 'summary-start'}, ctx.guide.card()) : null,
      el('div', {class: 'summary-toolbar'}, legend),
      el('div', {class: 'summary-scroll'}, canvas),
      decisions.length ? ctx.collapsible({
        title: 'Decisions',
        meta: ctx.progress(decisions),
        open: true,
        body: ctx.questionList(decisions, {layout: 'grid', showTab: true})
      }) : null,
      constraints.length ? ctx.collapsible({
        title: 'Constraints',
        meta: el('span', {}, `${constraints.length} imposed from outside`),
        open: false,
        body: constraintList
      }) : null,
      ctx.assumptionLedger()
    ].filter(Boolean));

    new ResizeObserver(draw).observe(canvas);
    ctx.onShow(() => requestAnimationFrame(draw));
  };

  DesignMap.registerTab({key: 'summary', title: 'Summary', render});
})();
