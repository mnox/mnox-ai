(() => {
  const KEY = 'agents';
  const TITLE = 'Agents';
  const LEDE = 'Where AI agents act inside or around the product: who each one serves, how far it may act, the tools it holds, the guardrails around it and the evals that must pass before it ships. Hover a card to light what it touches; click anything for the detail.';
  const EMPTY_LEDE = 'Where AI agents would act inside or around the product. This design has none yet; the reasons and the conditions that would change that are below.';

  const SVG = {
    chip: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
    tool: '<path d="M14.7 6.3a4 4 0 0 0-5.1 5.1L4 17l3 3 5.6-5.6a4 4 0 0 0 5.1-5.1l-2.6 2.6-2.4-.5-.5-2.4z"/>',
    shield: '<path d="M12 3l7 3v5c0 4.4-2.9 8-7 10-4.1-2-7-5.6-7-10V6z"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
    steps: '<path d="M4 6h5M4 12h9M4 18h13"/><circle cx="19" cy="6" r="1.5"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
  };
  const svg = name => DesignMap.svg(SVG[name]);

  const CHECK = '<path d="M5.6 8.2l1.7 1.7 3.2-3.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>';
  const GLYPHS = {
    auto: '<circle cx="8" cy="8" r="5" fill="currentColor"/>',
    confirm: `<circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" stroke-width="1.6"/>${CHECK}`,
    approve: `<rect x="2.4" y="2.4" width="11.2" height="11.2" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/>${CHECK}`,
    draft: '<circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.6 2.1"/>'
  };
  const glyph = mode => `<svg class="agents-glyph" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${GLYPHS[mode]}</svg>`;

  const AUTONOMY = {
    none: {label: 'Not built', rank: 0, blurb: 'The chosen answer drops this agent from the design.'},
    suggest: {label: 'Suggests only', rank: 1, blurb: 'Drafts and recommends; a person takes every action.'},
    confirm: {label: 'Acts with confirmation', rank: 2, blurb: 'Takes actions after the person it serves confirms each one.'},
    bounded: {label: 'Acts alone within limits', rank: 3, blurb: 'Takes its allowed actions without asking, inside hard limits.'}
  };
  const LEVELS = ['suggest', 'confirm', 'bounded'];
  const RISK = {low: 'Low risk', medium: 'Medium risk', high: 'High risk'};
  const TIER = {small: 'Small model', large: 'Large model', routed: 'Small, then large'};
  const TIER_LONG = {small: 'Small, fast model', large: 'Large, capable model', routed: 'Small, fast model routes; large model on escalation'};
  const MODES = {
    auto: {short: 'Auto', label: 'Calls it without asking'},
    confirm: {short: 'Confirm', label: 'The person it serves confirms each call'},
    approve: {short: 'Approve', label: 'A staff member approves each call'},
    draft: {short: 'Draft', label: 'Prepares the action; a person carries it out'}
  };
  const GRADERS = {code: 'Code check', model: 'Rubric scored by a model', human: 'Human review'};
  const STAGES = [['pre-merge', 'Pre-merge'], ['pre-release', 'Pre-release'], ['sampled', 'Sampled traffic']];
  const GUARD_KINDS = {
    injection: 'Prompt injection',
    exfiltration: 'Data exfiltration',
    money: 'Money movement',
    confirmation: 'Confirmation gate',
    audit: 'Audit trail',
    abuse: 'Abuse and jailbreaks',
    access: 'Access scope',
    fallback: 'Model unavailable'
  };

  const render = (root, data, ctx) => {
    const {el, icon, questions, answers, section, facts, bullets} = ctx;
    const agents = data.agents;
    const tools = data.tools ?? [];
    const skills = data.skills ?? [];
    const guardrails = data.guardrails ?? [];
    const evals = data.evals ?? [];
    const budgets = data.budgets ?? [];
    const levers = data.levers ?? [];
    const own = questions.forTab(KEY);
    const revisit = data.stance?.revisit ?? [];

    const header = ctx.tabHeader({title: TITLE, lede: agents.length ? LEDE : EMPTY_LEDE, aside: own.length ? ctx.progress(own) : null});
    const revisitList = () => el('ul', {class: 'agents-revisit'}, ...revisit.map(text => el('li', {}, text)));
    const allQuestions = () => own.length ? ctx.collapsible({
      title: 'All agent questions',
      meta: el('span', {}, 'by category, most important first'),
      open: true,
      body: ctx.questionList(own, {groupBy: 'category', filters: true})
    }) : null;

    if (!agents.length) {
      root.append(...[
        header,
        ctx.emptyState({
          title: 'No agents in this design',
          body: data.stance?.summary ?? 'No agent surfaces have been mapped.',
          children: revisit.length ? [el('div', {class: 'agents-empty-revisit'}, el('span', {class: 'dm-q-label'}, 'Would change if'), revisitList())] : []
        }),
        allQuestions()
      ].filter(Boolean));
      return;
    }

    const index = new Map([
      ...agents.map(item => [item.id, {kind: 'agent', item}]),
      ...tools.map(item => [item.id, {kind: 'tool', item}]),
      ...skills.map(item => [item.id, {kind: 'skill', item}]),
      ...guardrails.map(item => [item.id, {kind: 'guard', item}]),
      ...evals.map(item => [item.id, {kind: 'eval', item}]),
      ...budgets.map(item => [item.id, {kind: 'budget', item}]),
      ...levers.map(item => [item.id, {kind: 'lever', item}])
    ]);
    const find = id => index.get(id)?.item;
    const labelOf = id => {
      const {kind, item} = index.get(id);
      return kind === 'budget' ? `${find(item.agent).label}: cost` : item.label ?? id;
    };

    const forkOf = a => questions.get(a.fork.question);
    const autonomyOf = a => {
      const choice = answers.resolved(a.fork.question);
      return choice ? a.fork.autonomy[choice] : a.autonomy;
    };
    const grantsOf = a => a.tools;
    const holders = t => agents.flatMap(a => grantsOf(a).filter(grant => grant.tool === t.id).map(grant => ({agent: a, grant})));
    const skillsOf = a => skills.filter(s => s.agent === a.id);
    const guardsOf = a => guardrails.filter(g => (g.agents ?? []).includes(a.id));
    const gating = id => evals.filter(e => (e.gates ?? []).includes(id));
    const evalsOf = a => evals.filter(e => (e.gates ?? []).some(g => g === a.id || skillsOf(a).some(s => s.id === g)));
    const testing = g => evals.filter(e => (e.tests ?? []).includes(g.id));
    const usingTool = t => skills.filter(s => (s.tools ?? []).includes(t.id));
    const budgetOf = a => budgets.find(b => b.agent === a.id);
    const leversOf = a => levers.filter(l => (l.agents ?? []).includes(a.id));
    const coverage = a => {
      const all = evalsOf(a);
      return {all, safety: all.filter(e => e.kind === 'safety'), stages: STAGES.map(([stage]) => all.some(e => (e.runs ?? []).includes(stage)))};
    };

    const RELATED = {
      agent: a => [...grantsOf(a).map(g => g.tool), ...skillsOf(a).map(s => s.id), ...guardsOf(a).map(g => g.id), ...evalsOf(a).map(e => e.id), ...[budgetOf(a)?.id].filter(Boolean)],
      tool: t => [...holders(t).map(h => h.agent.id), ...usingTool(t).map(s => s.id)],
      skill: s => [s.agent, ...(s.tools ?? []), ...gating(s.id).map(e => e.id)],
      guard: g => [...(g.agents ?? []), ...testing(g).map(e => e.id)],
      eval: e => [...(e.gates ?? []), ...(e.tests ?? [])],
      budget: b => [b.agent, ...levers.filter(l => (l.agents ?? []).includes(b.agent)).map(l => l.id)],
      lever: l => [...(l.agents ?? []), ...budgets.filter(b => (l.agents ?? []).includes(b.agent)).map(b => b.id)]
    };
    const relatedRefs = id => {
      const {kind, item} = index.get(id);
      return [id, ...RELATED[kind](item)].filter(rid => index.has(rid)).map(ctx.ref);
    };
    const askedOf = item => ctx.unique([
      ...(item.questions ?? []),
      ...(item.question ? [item.question] : []),
      ...questions.targeting(ctx.ref(item.id)).map(q => q.id)
    ]).filter(id => questions.get(id));

    const view = {pinned: null};
    const nodes = new Map();
    const setPinned = id => {
      view.pinned = id;
      nodes.forEach((node, key) => node.classList.toggle('agents-pinned', key === id));
    };

    const qRef = qid => questions.get(qid) ? el('span', {class: 'agents-qref'}, el('code', {}, qid), ctx.statusPill(qid)) : null;

    const riskTag = a => el('span', {class: `agents-risk agents-risk--${a.risk}`}, RISK[a.risk]);
    const kindTag = e => el('span', {class: `agents-kind agents-kind--${e.kind}`}, ctx.capital(e.kind));
    const accessTag = t => t ? el('span', {class: `agents-access agents-access--${t.access === 'write' ? 'write' : 'read'}`}, t.access === 'write' ? 'Write' : 'Read') : null;
    const skillTag = s => el('span', {class: `agents-skilltag${s.kind === 'runbook' ? ' agents-skilltag--runbook' : ''}`}, s.kind === 'runbook' ? 'Runbook' : 'Skill');
    const modeBadge = grant => el('span', {class: `agents-mode agents-mode--${grant.mode}`}, el('span', {html: glyph(grant.mode)}), MODES[grant.mode].label);
    const stagePills = runs => el('span', {class: 'agents-stages'}, ...STAGES.map(([stage, label]) => el('span', {class: `agents-stage${(runs ?? []).includes(stage) ? ' agents-stage--on' : ''}`}, label)));

    const openItem = id => {
      const {kind, item} = index.get(id);
      const key = `${KEY}:${id}`;
      if (view.pinned === id && ctx.drawer.isOpen(key)) {
        ctx.drawer.close();
        return;
      }
      const detail = DETAIL[kind](item);
      setPinned(id);
      ctx.tooltip.hide();
      ctx.drawer.open({
        ...detail,
        key,
        onClose: () => {
          if (view.pinned === id) setPinned(null);
        }
      });
    };
    const lightOn = id => () => ctx.highlight(relatedRefs(id));
    const register = (item, node) => {
      ctx.registerElement(item.id, node, {label: labelOf(item.id)});
      nodes.set(item.id, node);
      ctx.lights(node, () => relatedRefs(item.id));
      node.addEventListener('click', () => openItem(item.id));
      return node;
    };
    const link = id => index.has(id) ? ctx.lights(el('button', {type: 'button', class: 'dm-ref agents-link', onclick: () => openItem(id)},
      el('span', {class: 'dm-ref-label'}, labelOf(id))), () => [ctx.ref(id)]) : null;
    const links = ids => el('div', {class: 'dm-refs'}, ...ids.map(link).filter(Boolean));

    const callout = (label, text, tone = 'stop') => text ? el('div', {class: `agents-callout agents-callout--${tone}`}, el('span', {class: 'dm-q-label'}, label), text) : null;
    const warnLine = text => el('p', {class: 'agents-warn'}, el('span', {html: icon('alert')}), text);
    const askedSection = (item, skip = []) => {
      const ids = askedOf(item).filter(id => !skip.includes(id));
      return ids.length ? section('Questions that land here', ctx.progress(ids), ctx.questionList(ids)) : null;
    };
    const questionSection = (title, qid) => questions.get(qid) ? section(title, ctx.question(qid, {open: true})) : null;
    const evalList = list => el('ul', {class: 'agents-evlist'}, ...list.map(e => el('li', {}, kindTag(e), link(e.id), e.threshold ? el('small', {}, e.threshold) : null)));
    const grantList = rows => el('ul', {class: 'agents-grants'}, ...rows.map(({id, grant, extra}) => el('li', {},
      el('span', {class: 'agents-grant-head'}, link(id), extra, modeBadge(grant)),
      grant.limit ? el('small', {}, grant.limit) : null)));
    const drawerBody = (...children) => el('div', {class: 'agents-drawer'}, ...children);

    const agentBody = a => {
      const fork = forkOf(a);
      const autonomy = el('span', {});
      ctx.live(autonomy, () => {
        const level = AUTONOMY[autonomyOf(a)];
        autonomy.textContent = `${level.label}. ${level.blurb}`;
      });
      const cov = coverage(a);
      const budget = budgetOf(a);
      return drawerBody(
        el('p', {class: 'agents-what'}, a.purpose),
        facts([
          ['Serves', a.serves],
          ['Appears in', a.surface],
          ['Autonomy', autonomy],
          ['Model', [TIER_LONG[a.model.tier], a.model.why].filter(Boolean).join('. ')],
          ['Risk', [RISK[a.risk], a.risk_note].filter(Boolean).join('. ')]
        ]),
        section('Should it exist, and how far may it act', ctx.question(fork, {open: true})),
        a.never?.length ? section('Must never', bullets(a.never, 'agents-bullets--never')) : null,
        a.handoff ? section('Hands off to a person', facts([['To', a.handoff.to], ['When', a.handoff.when], ['How', a.handoff.how]])) : null,
        a.data ? section('Data it can see', el('div', {class: 'agents-data'},
          el('div', {class: 'agents-data-col'}, el('span', {class: 'dm-q-label'}, 'Sees'), bullets(a.data.sees ?? [])),
          el('div', {class: 'agents-data-col agents-data-col--hidden'}, el('span', {class: 'dm-q-label'}, el('span', {html: svg('lock')}), 'Never sees'), bullets(a.data.hidden ?? [])))) : null,
        grantsOf(a).length ? section('Tools', grantList(grantsOf(a).map(grant => ({id: grant.tool, grant, extra: accessTag(find(grant.tool))})))) : null,
        skillsOf(a).length ? section('Skills and runbooks', links(skillsOf(a).map(s => s.id))) : null,
        guardsOf(a).length ? section('Guardrails', links(guardsOf(a).map(g => g.id))) : null,
        section(`Evals that gate it (${cov.all.length}, ${cov.safety.length} safety)`,
          cov.all.length ? evalList(cov.all) : warnLine('No eval gates this agent yet.'),
          cov.all.length && !cov.safety.length ? warnLine('No safety eval gates this agent.') : null),
        budget ? section('Cost and latency', facts([['Per', budget.interaction], ['Cost', budget.cost], ['Latency', budget.latency]]), links([budget.id, ...leversOf(a).map(l => l.id)])) : null,
        ctx.refList(a.anchors ?? [], 'Sits on'),
        askedSection(a, [fork.id]));
    };

    const toolBody = t => {
      const held = holders(t);
      return drawerBody(
        el('p', {class: 'agents-what'}, t.does),
        facts([['Access', t.access === 'write' ? 'Write: changes state' : 'Read only'], ['Side effects', t.effects], ['Limits', t.limits]]),
        section('Granted to', held.length ? grantList(held.map(({agent, grant}) => ({id: agent.id, grant}))) : warnLine('No agent holds this tool.')),
        usingTool(t).length ? section('Used by', links(usingTool(t).map(s => s.id))) : null,
        ctx.refList(t.anchors ?? [], 'Sits on'),
        askedSection(t));
    };

    const skillBody = s => drawerBody(
      el('p', {class: 'agents-what'}, s.trigger),
      facts([['Agent', link(s.agent)], ['Source', s.runbook]]),
      s.steps?.length ? section('Steps', el('ol', {class: 'agents-steps'}, ...s.steps.map(step => el('li', {}, step)))) : null,
      callout('Stops and hands off when', s.stop),
      s.tools?.length ? section('Tools', links(s.tools)) : null,
      section('Evals that gate it', gating(s.id).length ? evalList(gating(s.id)) : warnLine('No eval names this skill. It is covered only by its agent\'s evals.')),
      askedSection(s));

    const guardBody = g => drawerBody(
      el('p', {class: 'agents-what'}, g.threat),
      section('Control', el('p', {class: 'agents-para'}, g.control)),
      callout('What is left', g.residual, 'residual'),
      g.agents?.length ? section('Applies to', links(g.agents)) : null,
      section('Tested by', testing(g).length ? evalList(testing(g)) : warnLine('No eval tests this guardrail.')),
      ctx.refList(g.anchors ?? [], 'Sits on'),
      askedSection(g));

    const evalBody = e => drawerBody(
      el('p', {class: 'agents-what'}, e.measures),
      facts([
        ['Kind', e.kind === 'safety' ? 'Safety: must not regress' : 'Task quality'],
        ['Dataset', e.dataset?.source],
        ['Size', e.dataset?.size],
        ['Graded by', (e.graders ?? []).map(g => GRADERS[g] ?? g).join(', ')],
        ['Passes at', e.threshold],
        ['Runs', stagePills(e.runs)]
      ]),
      e.gates?.length ? section('Gates', links(e.gates)) : null,
      e.tests?.length ? section('Tests the guardrails', links(e.tests)) : null,
      askedSection(e));

    const budgetBody = b => drawerBody(
      facts([['Agent', link(b.agent)], ['Per', b.interaction], ['Cost', b.cost], ['Latency', b.latency], ['Volume', b.volume], ['Basis', b.basis]]),
      leversOf({id: b.agent}).length ? section('Levers', links(leversOf({id: b.agent}).map(l => l.id))) : null,
      questionSection('The assumption behind the number', b.question),
      askedSection(b, [b.question]));

    const leverBody = l => drawerBody(
      el('p', {class: 'agents-what'}, l.how),
      facts([['Saves', l.saves], ['Trade-off', l.tradeoff]]),
      l.agents?.length ? section('Applies to', links(l.agents)) : null,
      questionSection('The assumption it depends on', l.question),
      askedSection(l, [l.question]));

    const DETAIL = {
      agent: a => ({title: a.label, kicker: [riskTag(a), el('span', {class: 'dm-kicker-text'}, a.serves)], body: agentBody(a)}),
      tool: t => ({title: t.label, kicker: [accessTag(t), el('span', {class: 'dm-kicker-text'}, 'Tool')], body: toolBody(t)}),
      skill: s => ({title: s.label, kicker: [skillTag(s), el('span', {class: 'dm-kicker-text'}, labelOf(s.agent))], body: skillBody(s)}),
      guard: g => ({title: g.label, kicker: el('span', {class: 'dm-kicker-text'}, `Guardrail: ${GUARD_KINDS[g.kind] ?? g.kind}`), body: guardBody(g)}),
      eval: e => ({title: e.label, kicker: [kindTag(e), el('span', {class: 'dm-kicker-text'}, 'Eval')], body: evalBody(e)}),
      budget: b => ({title: `${labelOf(b.agent)}: cost and latency`, kicker: el('span', {class: 'dm-kicker-text'}, 'Budget'), body: budgetBody(b)}),
      lever: l => ({title: l.label, kicker: el('span', {class: 'dm-kicker-text'}, 'Cost lever'), body: leverBody(l)})
    };

    const meterSegs = () => LEVELS.map(level => el('i', {dataset: {level}}));
    const paintMeter = (segs, level) => segs.forEach((seg, i) => seg.classList.toggle('on', i < AUTONOMY[level].rank));

    const agentCard = a => {
      const segs = meterSegs();
      const autonomyText = el('span', {class: 'agents-autonomy-text'});
      const fork = forkOf(a);
      const cov = coverage(a);
      const writes = grantsOf(a).filter(grant => find(grant.tool)?.access === 'write').length;
      const card = el('button', {type: 'button', class: `agents-card agents-card--${a.risk}`},
        el('span', {class: 'agents-card-top'},
          riskTag(a),
          el('span', {class: 'agents-card-fork', title: fork.q}, el('span', {html: icon('fork')}), el('code', {}, fork.id))),
        el('span', {class: 'agents-card-assume'}, ctx.statusPill(fork.id, {wrap: true})),
        el('b', {class: 'agents-card-title'}, a.label),
        el('span', {class: 'agents-card-serves'}, a.serves),
        el('span', {class: 'agents-card-autonomy'}, el('span', {class: 'agents-meter', 'aria-hidden': 'true'}, segs), autonomyText),
        el('span', {class: 'agents-card-foot'},
          el('span', {class: 'agents-foot', title: TIER_LONG[a.model.tier]}, el('span', {html: svg('chip')}), TIER[a.model.tier]),
          el('span', {class: 'agents-foot'}, el('span', {html: svg('tool')}), `${grantsOf(a).length} tools, ${writes} write`),
          el('span', {class: `agents-foot${cov.safety.length ? '' : ' agents-foot--warn'}`}, el('span', {html: svg('shield')}), `${cov.all.length} evals, ${cov.safety.length} safety`)));
      register(a, card);
      return ctx.live(card, () => {
        const level = autonomyOf(a);
        paintMeter(segs, level);
        autonomyText.textContent = AUTONOMY[level].label;
        card.classList.toggle('agents-card--off', level === 'none');
        card.dataset.autonomy = level;
      });
    };

    const autonomyLegend = el('div', {class: 'agents-legend'},
      ...LEVELS.map(level => {
        const segs = meterSegs();
        paintMeter(segs, level);
        return el('span', {class: 'agents-key'}, el('span', {class: 'agents-meter', 'aria-hidden': 'true'}, segs), AUTONOMY[level].label);
      }),
      ...Object.keys(RISK).map(risk => el('span', {class: 'agents-key'}, el('span', {class: `agents-risk agents-risk--${risk}`}, RISK[risk]))));

    const toolHead = t => register(t, el('button', {type: 'button', class: 'agents-mx-tool-btn'},
      el('span', {class: 'agents-mx-tool-label'}, t.label),
      accessTag(t)));

    const tipFor = (a, t, grant) => el('div', {class: 'agents-tip'},
      el('div', {class: 'dm-tooltip-sec'}, a.label),
      el('h3', {}, t.label),
      el('p', {}, t.does),
      el('p', {}, modeBadge(grant)),
      grant.limit ? el('p', {}, el('b', {}, 'Limit: '), grant.limit) : null,
      t.effects ? el('p', {}, el('b', {}, 'Side effects: '), t.effects) : null,
      el('div', {class: 'dm-tooltip-hint'}, 'Click for the tool, its holders and its questions.'));

    const matrixCell = (t, a) => {
      const grant = grantsOf(a).find(g => g.tool === t.id);
      if (!grant) return el('td', {class: 'agents-mx-cell agents-mx-cell--none'}, el('span', {class: 'agents-mx-none', 'aria-hidden': 'true'}), el('span', {class: 'dm-sr-only'}, 'No access'));
      const {mode} = grant;
      const button = el('button', {
        type: 'button',
        class: `agents-mx-grant agents-mx-grant--${mode}${grant.limit ? ' agents-mx-grant--capped' : ''}`,
        'aria-label': `${a.label}, ${t.label}: ${MODES[mode].label}${grant.limit ? `. Limit: ${grant.limit}` : ''}`,
        onclick: () => openItem(t.id),
        onmouseenter: () => ctx.highlight([ctx.ref(a.id), ctx.ref(t.id)]),
        onmouseleave: ctx.clearHighlight
      }, el('span', {html: glyph(mode)}), el('span', {class: 'agents-mx-mode'}, MODES[mode].short));
      ctx.tooltip.attach(button, () => tipFor(a, t, grant));
      return el('td', {class: 'agents-mx-cell'}, button);
    };

    const agentHead = a => {
      const level = el('small', {});
      return ctx.lights(el('button', {type: 'button', class: 'agents-mx-agent-btn', onclick: () => openItem(a.id)},
        el('span', {}, a.label),
        ctx.live(level, () => {
          level.textContent = AUTONOMY[autonomyOf(a)].label;
        })), () => relatedRefs(a.id));
    };

    const matrix = () => {
      const groups = [['read', 'Read tools'], ['write', 'Write tools']]
        .map(([access, label]) => [label, tools.filter(t => (t.access === 'write') === (access === 'write'))])
        .filter(([, list]) => list.length);
      const heads = agents.map(a => el('th', {scope: 'col', class: 'agents-mx-agent'}, agentHead(a)));
      const grid = groups.map(([label, list]) => [label, list.map(t => [t, agents.map(a => matrixCell(t, a))])]);
      const columns = agents.map((a, i) => [a, [heads[i], ...grid.flatMap(([, rows]) => rows.map(([, cells]) => cells[i]))]]);
      const table = el('table', {class: 'agents-mx'},
        el('caption', {class: 'dm-sr-only'}, 'Which agent may call which tool, and how'),
        el('thead', {}, el('tr', {}, el('th', {scope: 'col', class: 'agents-mx-corner'}, 'Tool'), heads)),
        ...grid.map(([label, rows]) => el('tbody', {},
          el('tr', {class: 'agents-mx-group'}, el('th', {scope: 'colgroup', colSpan: agents.length + 1}, label)),
          ...rows.map(([t, cells]) => el('tr', {}, el('th', {scope: 'row', class: 'agents-mx-tool'}, toolHead(t)), cells)))));
      ctx.live(table, () => columns.forEach(([a, cells]) => cells.forEach(cell => cell.classList.toggle('agents-mx-off', autonomyOf(a) === 'none'))));
      const legend = el('div', {class: 'agents-legend'},
        ...Object.entries(MODES).map(([mode, m]) => el('span', {class: `agents-key agents-mode--${mode}`}, el('span', {html: glyph(mode)}), el('b', {}, m.short), m.label)),
        el('span', {class: 'agents-key'}, el('span', {class: 'agents-cap-mark', 'aria-hidden': 'true'}), 'Capped by a limit'));
      return el('div', {}, legend, el('div', {class: 'agents-scroll'}, table));
    };

    const evalPill = (e, a) => el('button', {
      type: 'button',
      class: `agents-evpill agents-evpill--${e.kind}`,
      title: e.measures ?? e.label,
      onclick: () => openItem(e.id),
      onmouseenter: () => ctx.highlight([ctx.ref(e.id), ctx.ref(a.id)]),
      onmouseleave: ctx.clearHighlight,
      onfocus: () => ctx.highlight([ctx.ref(e.id), ctx.ref(a.id)]),
      onblur: ctx.clearHighlight
    }, el('span', {class: 'agents-evpill-dot', 'aria-hidden': 'true'}), e.label);

    const coverageTable = () => el('div', {class: 'agents-scroll'}, el('table', {class: 'agents-cov'},
      el('caption', {class: 'dm-sr-only'}, 'How many evals gate each agent, which are safety evals, and when they run'),
      el('thead', {}, el('tr', {},
        el('th', {scope: 'col'}, 'Agent'),
        el('th', {scope: 'col', class: 'agents-num'}, 'Evals'),
        el('th', {scope: 'col', class: 'agents-num'}, 'Safety'),
        ...STAGES.map(([, label]) => el('th', {scope: 'col', class: 'agents-stage-col'}, label)),
        el('th', {scope: 'col'}, 'Gated by'))),
      el('tbody', {}, ...agents.map(a => {
        const cov = coverage(a);
        const row = el('tr', {},
          el('th', {scope: 'row'}, el('button', {type: 'button', class: 'agents-cov-agent', onclick: () => openItem(a.id), onmouseenter: lightOn(a.id), onmouseleave: ctx.clearHighlight}, a.label)),
          el('td', {class: 'agents-num'}, el('b', {}, String(cov.all.length))),
          el('td', {class: `agents-num${cov.safety.length ? '' : ' agents-cov-gap'}`}, cov.safety.length ? el('span', {class: 'agents-cov-safety'}, el('span', {html: svg('shield')}), String(cov.safety.length)) : el('span', {class: 'agents-cov-safety'}, el('span', {html: icon('alert')}), 'none')),
          ...STAGES.map(([, label], i) => el('td', {class: 'agents-stage-col'}, cov.stages[i]
            ? el('span', {class: 'agents-tick', html: icon('check')}, el('span', {class: 'dm-sr-only'}, `Runs ${label}`))
            : el('span', {class: 'agents-gap'}, el('span', {class: 'dm-sr-only'}, `Nothing runs ${label}`)))),
          el('td', {}, el('div', {class: 'agents-evpills'}, ...cov.all.map(e => evalPill(e, a)))));
        return ctx.live(row, () => row.classList.toggle('agents-mx-off', autonomyOf(a) === 'none'));
      }))));

    const skillTile = s => register(s, el('button', {type: 'button', class: 'agents-tile'},
      el('span', {class: 'agents-tile-top'}, skillTag(s), el('span', {class: 'agents-tile-owner'}, labelOf(s.agent))),
      el('b', {class: 'agents-tile-title'}, s.label),
      el('span', {class: 'agents-tile-text'}, s.trigger),
      el('span', {class: 'agents-tile-foot'},
        el('span', {class: 'agents-foot'}, el('span', {html: svg('steps')}), `${(s.steps ?? []).length} steps`),
        el('span', {class: 'agents-foot'}, el('span', {html: svg('tool')}), `${(s.tools ?? []).length} tools`),
        el('span', {class: `agents-foot${gating(s.id).length ? '' : ' agents-foot--quiet'}`}, el('span', {html: svg('shield')}), `${gating(s.id).length} evals`))));

    const guardTile = g => register(g, el('button', {type: 'button', class: `agents-tile agents-tile--guard agents-guard--${GUARD_KINDS[g.kind] ? g.kind : 'other'}`},
      el('span', {class: 'agents-tile-top'}, el('span', {class: 'agents-guard-kind'}, el('span', {html: svg('shield')}), GUARD_KINDS[g.kind] ?? g.kind)),
      el('b', {class: 'agents-tile-title'}, g.label),
      el('span', {class: 'agents-tile-text'}, g.control),
      el('span', {class: 'agents-tile-foot'},
        el('span', {class: 'agents-foot'}, `${(g.agents ?? []).length} agents`),
        el('span', {class: `agents-foot${testing(g).length ? '' : ' agents-foot--warn'}`}, el('span', {html: testing(g).length ? svg('shield') : icon('alert')}), testing(g).length ? `tested by ${testing(g).length}` : 'untested'))));

    const evalRow = e => register(e, el('button', {type: 'button', class: `agents-evrow agents-evrow--${e.kind}`},
      el('span', {class: 'agents-evrow-kind'}, kindTag(e)),
      el('span', {class: 'agents-evrow-main'}, el('b', {}, e.label), el('small', {}, e.measures)),
      el('span', {class: 'agents-evrow-grader'}, (e.graders ?? []).map(g => GRADERS[g] ?? g).join(' + ')),
      el('span', {class: 'agents-evrow-threshold'}, e.threshold),
      stagePills(e.runs)));

    const budgetRow = b => {
      const button = register(b, el('button', {type: 'button', class: 'agents-cost-agent'}, el('b', {}, labelOf(b.agent)), el('small', {}, b.interaction)));
      return el('tr', {},
        el('th', {scope: 'row'}, button),
        el('td', {class: 'agents-cost-num'}, b.cost),
        el('td', {}, b.latency),
        el('td', {}, b.volume),
        el('td', {}, b.question ? qRef(b.question) : el('span', {class: 'agents-faint'}, 'Measured, not assumed')));
    };

    const leverTile = l => register(l, el('button', {type: 'button', class: 'agents-tile agents-tile--lever'},
      el('b', {class: 'agents-tile-title'}, l.label),
      el('span', {class: 'agents-tile-text'}, l.how),
      el('span', {class: 'agents-tile-saves'}, el('span', {class: 'dm-q-label'}, 'Saves'), l.saves),
      l.question ? el('span', {class: 'agents-tile-foot'}, qRef(l.question)) : null));

    const cards = agents.map(agentCard);
    const matrixView = tools.length ? matrix() : null;
    const skillTiles = skills.map(skillTile);
    const guardTiles = guardrails.map(guardTile);
    const evalRows = evals.map(evalRow);
    const budgetRows = budgets.map(budgetRow);
    const leverTiles = levers.map(leverTile);
    const forks = questions.ranked(own.filter(q => q.kind === 'fork'));
    const safetyCount = evals.filter(e => e.kind === 'safety').length;
    const runbookCount = skills.filter(s => s.kind === 'runbook').length;
    const untested = guardrails.filter(g => !testing(g).length).length;

    const stance = data.stance ? el('div', {class: 'agents-stance'},
      el('span', {class: 'agents-stance-icon', html: svg('spark')}),
      el('div', {class: 'agents-stance-body'},
        el('p', {class: 'agents-stance-text'}, data.stance.summary),
        revisit.length ? ctx.collapsible({title: 'What would change this', variant: 'plain', level: 3, body: revisitList}) : null)) : null;

    root.append(...[
      header,
      stance,
      ctx.collapsible({
        title: 'Agent surfaces',
        meta: el('span', {}, `${agents.length} agents, ${agents.filter(a => a.risk === 'high').length} high risk`),
        open: true,
        body: el('div', {}, autonomyLegend, el('div', {class: 'agents-cards'}, cards))
      }),
      matrixView ? ctx.collapsible({
        title: 'Tool permissions',
        meta: el('span', {}, `${tools.length} tools, ${tools.filter(t => t.access === 'write').length} that write`),
        open: true,
        body: matrixView
      }) : null,
      evals.length ? ctx.collapsible({
        title: 'Eval coverage',
        meta: el('span', {}, `${evals.length} evals, ${safetyCount} safety`),
        open: true,
        body: coverageTable()
      }) : null,
      forks.length ? ctx.collapsible({
        title: 'Should each agent exist, and how far may it act',
        meta: ctx.progress(forks),
        open: true,
        body: ctx.questionList(forks, {layout: 'grid'})
      }) : null,
      skills.length ? ctx.collapsible({
        title: 'Skills and runbooks',
        meta: el('span', {}, `${skills.length - runbookCount} skills, ${runbookCount} runbooks`),
        body: el('div', {class: 'agents-tiles'}, skillTiles)
      }) : null,
      guardrails.length ? ctx.collapsible({
        title: 'Guardrails',
        meta: el('span', {}, `${guardrails.length} controls${untested ? `, ${untested} untested` : ''}`),
        body: el('div', {class: 'agents-tiles'}, guardTiles)
      }) : null,
      evals.length ? ctx.collapsible({
        title: 'Eval definitions',
        meta: el('span', {}, 'what must pass before each agent ships'),
        body: el('div', {class: 'agents-evrows'}, evalRows)
      }) : null,
      budgets.length || levers.length ? ctx.collapsible({
        title: 'Cost and latency',
        meta: el('span', {}, 'rough budgets; the numbers are assumptions until answered'),
        body: el('div', {class: 'agents-cost'},
          budgets.length ? el('div', {class: 'agents-scroll'}, el('table', {class: 'agents-cost-table'},
            el('caption', {class: 'dm-sr-only'}, 'Budget per interaction for each agent'),
            el('thead', {}, el('tr', {}, ...['Agent and interaction', 'Cost', 'Latency', 'Volume', 'Assumption'].map(text => el('th', {scope: 'col'}, text)))),
            el('tbody', {}, budgetRows))) : null,
          levers.length ? el('div', {}, el('h4', {class: 'agents-subhead'}, 'Levers'), el('div', {class: 'agents-tiles'}, leverTiles)) : null)
      }) : null,
      allQuestions()
    ].filter(Boolean));
  };

  DesignMap.registerTab({key: KEY, title: TITLE, render});
})();
