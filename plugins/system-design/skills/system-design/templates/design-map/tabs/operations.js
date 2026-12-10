(() => {
  const KEY = 'operations';
  const TITLE = 'Operations';
  const LEDE = 'Running the system safely and proving it: the events it emits, what must be audited and which rules force it, how it is watched, what can go wrong and what to do then, where the code needs the most protection, and how a change reaches production. Click a row to expand it; answer what blocks it in place.';
  const SEVERITIES = ['critical', 'high', 'medium', 'low'];
  const LIKELIHOODS = ['likely', 'possible', 'unlikely', 'rare'];
  const SAFEGUARDS = {
    owners: 'Code owners',
    review: 'Review',
    invariant: 'Invariant',
    'property-test': 'Property tests',
    reconciliation: 'Reconciliation',
    flag: 'Feature flag',
    'kill-switch': 'Kill switch',
    test: 'Tests',
    monitor: 'Monitoring'
  };
  const CI_KINDS = {
    check: 'Check',
    review: 'Review',
    tests: 'Tests',
    migration: 'Migration',
    secrets: 'Secrets',
    dependencies: 'Dependencies',
    'supply-chain': 'Supply chain'
  };
  const GATES = {auto: 'Automatic', approval: 'Approval', metric: 'Metric'};
  const TELEMETRY = {logs: 'Logs', metrics: 'Metrics', traces: 'Traces', synthetics: 'Synthetics'};
  const PATHS = {
    stream: '<path d="M4 7h10M4 12h16M4 17h7"/><circle cx="17" cy="7" r="2"/><circle cx="14" cy="17" r="2"/>',
    shield: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
    pulse: '<path d="M3 12h4l2-5 4 10 2-5h6"/>',
    risk: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    pipeline: '<circle cx="4.5" cy="12" r="2"/><circle cx="19.5" cy="12" r="2"/><path d="M6.5 12h2.5M15 12h2.5"/><path d="M12 9l3 3-3 3-3-3z"/>',
    auto: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    approval: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-3.5 3.8-5.5 7-5.5s6 2 7 5.5"/>',
    metric: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l4-6"/>',
    back: '<path d="M20 12H5M11 6l-6 6 6 6"/>',
    page: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    book: '<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h10"/>'
  };
  const svg = name => DesignMap.svg(PATHS[name], 'operations-icon');
  const rank = (scale, value) => scale.length - scale.indexOf(value);
  const bySeverity = (a, b) => rank(SEVERITIES, b.severity) - rank(SEVERITIES, a.severity);

  const render = (root, data, ctx) => {
    const {el, icon, questions, answers, capital, plural, unique, facts, bullets, section} = ctx;
    const severityFilters = SEVERITIES.slice(0, 2).map(level => ({key: level, label: capital(level), test: item => item.severity === level}));
    const events = data.events ?? [];
    const policy = data.webhooks?.policy ?? [];
    const exposed = data.webhooks?.exposed ?? [];
    const audit = data.audit ?? null;
    const auditActions = audit?.actions ?? [];
    const regimes = data.regimes ?? [];
    const obligations = data.obligations ?? [];
    const telemetry = data.telemetry ?? [];
    const slos = data.slos ?? [];
    const dashboards = data.dashboards ?? [];
    const alerts = data.alerts ?? [];
    const risks = [...(data.risks ?? [])].sort((a, b) =>
      rank(SEVERITIES, b.severity) * rank(LIKELIHOODS, b.likelihood) - rank(SEVERITIES, a.severity) * rank(LIKELIHOODS, a.likelihood)
      || bySeverity(a, b));
    const playbooks = data.playbooks ?? [];
    const paths = data.criticalPaths ?? [];
    const ciRules = data.ci ?? [];
    const stages = data.pipeline?.stages ?? [];
    const gates = stages.map(s => s.gate).filter(Boolean);
    const migrations = data.pipeline?.migrations ?? [];
    const own = questions.forTab(KEY);

    const everything = [...events, ...policy, ...exposed, ...(audit ? [audit] : []), ...auditActions, ...regimes, ...obligations,
      ...telemetry, ...slos, ...dashboards, ...alerts, ...risks, ...playbooks, ...paths, ...ciRules, ...stages, ...gates];
    const byId = new Map(everything.map(item => [item.id, item]));
    const eventById = new Map(events.map(e => [e.id, e]));
    const regimeById = new Map(regimes.map(r => [r.id, r]));
    const webhookFor = new Map(exposed.map(w => [w.event, w]));
    const labelOf = item => item.name ?? item.label ?? item.failure ?? item.action ?? eventById.get(item.event)?.name ?? item.id;

    const linkedIds = item => unique([...(item.questions ?? []), ...questions.targeting(ctx.ref(item.id)).map(q => q.id)]).filter(id => questions.get(id));
    const openIds = item => linkedIds(item).filter(answers.isOpen);
    const blockedCount = items => items.filter(item => openIds(item).length > 0).length;
    const localChip = id => byId.has(id) ? ctx.refChip(ctx.ref(id)) : null;
    const chips = ids => {
      const nodes = ids.map(localChip).filter(Boolean);
      return nodes.length ? el('div', {class: 'dm-refs'}, ...nodes) : null;
    };

    const sevChip = level => el('span', {class: `operations-sev operations-sev--${level}`}, capital(level));
    const pill = (text, cls = '') => el('span', {class: `operations-pill ${cls}`.trim()}, text);
    const pills = (list, cls = '') => el('span', {class: 'operations-pills'}, ...list.map(text => pill(text, cls)));
    const codes = list => el('span', {class: 'operations-pills'}, ...list.map(text => el('code', {class: 'operations-code'}, text)));
    const steps = list => el('ol', {class: 'operations-steps'}, ...list.map(text => el('li', {}, text)));

    const statusBadge = item => {
      const node = el('span', {class: 'operations-status'});
      return ctx.live(node, () => {
        const linked = questions.decisions(linkedIds(item));
        const open = openIds(item).length;
        node.replaceChildren(...[
          item.constraint ? el('span', {class: 'dm-tag dm-tag--constraint', title: item.constraint}, 'Constraint') : null,
          linked.length && open ? el('span', {class: 'operations-open', title: `${open} of ${linked.length} decisions open`}, `${open} open`) : null,
          linked.length && !open ? el('span', {class: 'operations-settled', title: 'Every decision here is resolved', html: icon('check')}, 'settled') : null
        ].filter(Boolean));
      });
    };

    const questionsBlock = item => {
      const ids = linkedIds(item);
      return ids.length ? el('section', {class: 'operations-qs'},
        el('div', {class: 'operations-qs-head'}, el('span', {class: 'dm-q-label'}, 'Questions that decide this'), ctx.progress(ids)),
        ctx.questionList(ids)) : null;
    };
    const extras = item => [
      item.constraint ? el('p', {class: 'operations-constraint'}, el('span', {class: 'dm-q-label'}, 'Constraint'), item.constraint) : null,
      item.note ? el('p', {class: 'operations-note'}, item.note) : null,
      ctx.refList(item.refs ?? [], 'See also'),
      questionsBlock(item)
    ];
    const detailBody = (item, ...parts) => el('div', {class: 'operations-detail'}, ...parts, ...extras(item));

    const openDrawer = (item, kicker, body) => {
      const key = `${KEY}:${item.id}`;
      if (ctx.drawer.isOpen(key)) ctx.drawer.close();
      else ctx.drawer.open({title: labelOf(item), kicker, body, key});
    };

    const catalogue = ({items, columns, detail, filters = [], noun}) => {
      const tracks = `20px ${columns.map(c => c.width ?? 'minmax(0, 1fr)').join(' ')} 150px`;
      const rows = items.map(item => {
        const bodyId = ctx.uid('operations-row');
        const toggle = el('button', {type: 'button', class: 'operations-row-head', 'aria-expanded': 'false', 'aria-controls': bodyId},
          el('span', {class: 'operations-row-chevron', html: icon('chevron')}),
          ...columns.map(c => el('span', {class: `operations-cell ${c.cls ?? ''}`.trim()}, c.cell(item))),
          statusBadge(item));
        const body = el('div', {class: 'operations-row-body', id: bodyId, hidden: true});
        const node = el('li', {class: 'operations-row'}, toggle, body);
        return {item, node, setOpen: ctx.disclose({toggle, body, node, fill: () => detail(item)})};
      });
      const options = [{key: 'all', label: 'All', test: () => true}, ...filters, {key: 'blocked', label: 'Blocked', test: item => openIds(item).length > 0}];
      const count = el('span', {class: 'operations-count'});
      const empty = el('p', {class: 'operations-none', hidden: true}, `No ${noun} match this filter.`);
      const buttons = options.map(option => {
        const tally = el('span', {class: 'operations-seg-count'});
        const button = el('button', {type: 'button', class: 'dm-seg-button', 'aria-pressed': String(option.key === 'all'), onclick: () => apply(option.key)}, option.label, tally);
        return ctx.live(button, () => {
          tally.textContent = String(items.filter(option.test).length);
        });
      });
      const apply = key => {
        const option = options.find(o => o.key === key);
        rows.forEach(r => {
          r.node.hidden = !option.test(r.item);
        });
        buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i].key === key)));
        const shown = rows.filter(r => !r.node.hidden).length;
        count.textContent = shown === rows.length ? plural(rows.length, noun.replace(/s$/, ''), noun) : `${shown} of ${rows.length} ${noun}`;
        empty.hidden = shown > 0;
      };
      rows.forEach(r => ctx.registerElement(r.item.id, r.node, {
        label: labelOf(r.item),
        reveal: () => {
          if (r.node.hidden) apply('all');
          r.setOpen(true);
        }
      }));
      const list = el('ul', {class: 'operations-rows'}, ...rows.map(r => r.node));
      const head = el('div', {class: 'operations-rows-head', 'aria-hidden': 'true'}, el('span'), ...columns.map(c => el('span', {}, c.label)), el('span', {}, 'Status'));
      const table = el('div', {class: 'operations-table'}, head, list);
      table.style.setProperty('--operations-cols', tracks);
      apply('all');
      return el('div', {class: 'operations-catalogue'},
        el('div', {class: 'operations-catalogue-tools'}, el('div', {class: 'dm-seg', role: 'group', 'aria-label': `Filter ${noun}`}, ...buttons), count),
        el('div', {class: 'operations-table-scroll'}, table),
        empty);
    };

    const sub = (title, meta, body) => el('div', {class: 'operations-sub'},
      el('h4', {class: 'operations-sub-title'}, el('span', {}, title), meta ? el('span', {class: 'operations-sub-meta'}, meta) : null),
      body);

    const card = (item, {cls = '', head, body, onOpen = null}) => {
      const node = onOpen
        ? el('button', {type: 'button', class: `operations-card operations-card--button ${cls}`.trim(), onclick: onOpen}, head, body)
        : el('div', {class: `operations-card ${cls}`.trim()}, head, body);
      ctx.registerElement(item.id, node, {label: labelOf(item)});
      return node;
    };
    const cardHead = (item, ...lead) => el('span', {class: 'operations-card-head'}, ...lead, el('b', {class: 'operations-card-title'}, labelOf(item)), statusBadge(item));

    const eventDetail = e => detailBody(e,
      e.what ? el('p', {class: 'operations-lead'}, e.what) : null,
      facts([
        ['Key', e.key ? el('code', {class: 'operations-code'}, e.key) : null],
        ['Payload', e.payload?.length ? codes(e.payload) : null],
        ['Producer', e.producer],
        ['Consumers', e.consumers?.length ? pills(e.consumers) : null],
        ['Ordering', e.ordering],
        ['Delivery', e.delivery],
        ['Retention', e.retention],
        ['Audit', e.audit ? 'Audit-relevant: kept with the audit trail' : 'Not audit-relevant'],
        ['Personal data', e.pii ? 'Carries personal data' : null],
        ['Webhook', webhookFor.has(e.id) ? chips([webhookFor.get(e.id).id]) : null]
      ]));
    const eventFlags = e => el('span', {class: 'operations-pills'}, ...[
      e.audit ? pill('Audit', 'operations-pill--audit') : null,
      e.pii ? pill('Personal', 'operations-pill--pii') : null,
      webhookFor.has(e.id) ? pill('Webhook', 'operations-pill--hook') : null
    ].filter(Boolean));
    const eventsCatalogue = () => catalogue({
      items: events,
      noun: 'events',
      columns: [
        {label: 'Event', width: 'minmax(190px, 1.3fr)', cell: e => el('span', {class: 'operations-stack'}, el('code', {class: 'operations-name'}, e.name), el('small', {}, e.producer))},
        {label: 'Consumers', width: 'minmax(150px, 1.2fr)', cell: e => el('span', {class: 'operations-clip', title: (e.consumers ?? []).join(', ')}, `${(e.consumers ?? []).length}: ${(e.consumers ?? []).join(', ')}`)},
        {label: 'Guarantee', width: 'minmax(150px, 1.2fr)', cell: e => el('span', {class: 'operations-clip', title: e.delivery ?? ''}, e.ordering ?? '')},
        {label: 'Flags', width: 'minmax(120px, 0.8fr)', cell: eventFlags}
      ],
      filters: [
        {key: 'audit', label: 'Audit', test: e => Boolean(e.audit)},
        {key: 'pii', label: 'Personal data', test: e => Boolean(e.pii)},
        {key: 'hook', label: 'Webhooks', test: e => webhookFor.has(e.id)}
      ],
      detail: eventDetail
    });
    const policyCards = () => el('div', {class: 'operations-cards operations-cards--policy'}, ...policy.map(p => card(p, {
      head: cardHead(p),
      body: el('span', {class: 'operations-card-body'}, el('span', {}, p.rule), el('small', {class: 'operations-card-hint'}, 'Details')),
      onOpen: () => openDrawer(p, el('span', {class: 'dm-kicker-text'}, 'Webhook policy'), detailBody(p, el('p', {class: 'operations-lead'}, p.rule), p.detail ? el('p', {}, p.detail) : null))
    })));
    const exposedCatalogue = () => catalogue({
      items: exposed,
      noun: 'webhooks',
      columns: [
        {label: 'Webhook', width: 'minmax(190px, 1fr)', cell: w => el('code', {class: 'operations-name'}, eventById.get(w.event)?.name ?? w.event)},
        {label: 'Audience', width: 'minmax(160px, 1fr)', cell: w => w.audience ?? ''},
        {label: 'Why', width: 'minmax(200px, 1.4fr)', cell: w => el('span', {class: 'operations-clip'}, w.note ?? '')}
      ],
      detail: w => detailBody(w, facts([
        ['Event', chips([w.event])],
        ['Audience', w.audience],
        ['Why', w.note],
        ['Payload', eventById.get(w.event)?.payload?.length ? codes(eventById.get(w.event).payload) : null]
      ]), chips(policy.map(p => p.id)))
    });

    const auditCard = () => {
      const node = el('div', {class: 'operations-audit'},
        el('div', {class: 'operations-audit-head'}, el('span', {html: svg('book')}), el('b', {}, audit.label ?? 'Audit trail'), statusBadge(audit)),
        audit.what ? el('p', {class: 'operations-lead'}, audit.what) : null,
        audit.fields?.length ? el('div', {class: 'operations-audit-fields'}, ...audit.fields.map(f => el('span', {class: 'operations-audit-field'}, el('code', {}, f.name), el('small', {}, f.why)))) : null,
        el('div', {class: 'operations-audit-props'}, ...[
          ['Immutability', audit.immutability],
          ['Retention', audit.retention],
          ['Access', audit.access]
        ].filter(([, v]) => v).map(([term, value]) => el('div', {}, el('span', {class: 'dm-q-label'}, term), el('p', {}, value)))),
        el('div', {class: 'operations-audit-foot'},
          ctx.refList(audit.refs ?? [], 'See also'),
          linkedIds(audit).length ? el('button', {type: 'button', class: 'dm-button', onclick: () => openDrawer(audit, el('span', {class: 'dm-kicker-text'}, 'Audit and compliance'), detailBody(audit, el('p', {class: 'operations-lead'}, audit.what ?? '')))}, el('span', {html: icon('fork')}), el('span', {}, 'Decide how audit is stored')) : null));
      ctx.registerElement(audit.id, node, {label: audit.label ?? 'Audit trail'});
      return node;
    };
    const auditCatalogue = () => catalogue({
      items: auditActions,
      noun: 'actions',
      columns: [
        {label: 'Action', width: 'minmax(220px, 1.6fr)', cell: a => el('span', {class: 'operations-stack'}, el('b', {}, a.action), el('small', {}, a.actor ?? ''))},
        {label: 'Control', width: 'minmax(180px, 1.3fr)', cell: a => el('span', {class: 'operations-clip'}, a.control ?? '')},
        {label: 'Severity', width: '96px', cell: a => sevChip(a.severity)}
      ],
      filters: severityFilters,
      detail: a => detailBody(a, facts([
        ['Actor', a.actor],
        ['Captures', a.captures],
        ['Control', a.control],
        ['Retention', a.retention ?? audit?.retention]
      ]))
    });

    const obligationsOf = regime => obligations.filter(o => o.regime === regime.id);
    const regimeDetail = r => detailBody(r,
      r.applies ? el('p', {class: 'operations-lead'}, r.applies) : null,
      r.forces?.length ? section('What it forces on the design', bullets(r.forces)) : null,
      obligationsOf(r).length ? section('Obligations', chips(obligationsOf(r).map(o => o.id))) : null);
    const regimeCards = () => el('div', {class: 'operations-cards operations-cards--regimes'}, ...regimes.map(r => card(r, {
      cls: r.constraint ? 'operations-card--constraint' : 'operations-card--open',
      head: cardHead(r),
      body: el('span', {class: 'operations-card-body'},
        el('small', {class: 'operations-card-kicker'}, r.area ?? ''),
        r.forces?.length ? el('span', {class: 'operations-clip-2'}, r.forces.join('. ')) : null,
        el('small', {class: 'operations-card-hint'}, plural(obligationsOf(r).length, 'obligation'))),
      onOpen: () => openDrawer(r, el('span', {class: 'dm-kicker-text'}, r.area ?? 'Regulation'), regimeDetail(r))
    })));
    const obligationsCatalogue = () => catalogue({
      items: obligations,
      noun: 'obligations',
      columns: [
        {label: 'Obligation', width: 'minmax(220px, 1.4fr)', cell: o => el('span', {class: 'operations-stack'}, el('b', {}, o.label), el('small', {}, regimeById.get(o.regime)?.name ?? ''))},
        {label: 'Control that satisfies it', width: 'minmax(220px, 1.6fr)', cell: o => el('span', {class: 'operations-clip-2'}, o.control ?? '')}
      ],
      filters: [
        {key: 'constraint', label: 'Constraints', test: o => Boolean(o.constraint)},
        {key: 'open', label: 'Open decisions', test: o => openIds(o).length > 0}
      ],
      detail: o => detailBody(o, facts([
        ['Regime', chips([o.regime])],
        ['Forces', o.forces],
        ['Control', o.control]
      ]))
    });

    const telemetryCards = () => el('div', {class: 'operations-cards operations-cards--telemetry'}, ...telemetry.map(t => card(t, {
      head: cardHead(t, el('span', {class: 'operations-kind'}, TELEMETRY[t.kind])),
      body: el('span', {class: 'operations-card-body'},
        t.what ? el('span', {}, t.what) : null,
        t.rules?.length ? bullets(t.rules) : null,
        t.retention ? el('small', {class: 'operations-card-hint'}, `Kept ${t.retention.charAt(0).toLowerCase()}${t.retention.slice(1)}`) : null)
    })));
    const alertsFor = slo => alerts.filter(a => a.slo === slo.id);
    const sloCatalogue = () => catalogue({
      items: slos,
      noun: 'objectives',
      columns: [
        {label: 'Objective', width: 'minmax(170px, 1fr)', cell: s => el('b', {}, s.name)},
        {label: 'Indicator', width: 'minmax(220px, 1.8fr)', cell: s => el('span', {class: 'operations-clip-2'}, s.sli ?? '')},
        {label: 'Target', width: 'minmax(120px, 0.7fr)', cell: s => el('span', {class: 'operations-stack'}, el('b', {class: 'operations-num'}, s.objective ?? ''), el('small', {}, s.window ?? ''))}
      ],
      detail: s => detailBody(s, facts([
        ['Indicator', s.sli],
        ['Target', [s.objective, s.window].filter(Boolean).join(' over ')],
        ['Budget policy', s.budget],
        ['Alerts', alertsFor(s).length ? chips(alertsFor(s).map(a => a.id)) : null]
      ]))
    });
    const routeChip = a => a.route === 'page'
      ? el('span', {class: 'operations-route operations-route--page', html: svg('page')}, 'Page')
      : el('span', {class: 'operations-route'}, capital(a.route));
    const alertsBySeverity = alerts.toSorted(bySeverity);
    const alertsCatalogue = () => catalogue({
      items: alertsBySeverity,
      noun: 'alerts',
      columns: [
        {label: 'Alert', width: 'minmax(200px, 1.4fr)', cell: a => el('span', {class: 'operations-stack'}, el('b', {}, a.name), el('small', {class: 'operations-clip'}, a.condition ?? ''))},
        {label: 'Severity', width: '96px', cell: a => sevChip(a.severity)},
        {label: 'Route', width: '84px', cell: routeChip},
        {label: 'Who', width: 'minmax(140px, 1fr)', cell: a => el('span', {class: 'operations-clip'}, a.pages ?? '')},
        {label: 'Playbook', width: 'minmax(140px, 1fr)', cell: a => el('span', {class: 'operations-clip'}, byId.get(a.playbook)?.name ?? '')}
      ],
      filters: [
        {key: 'page', label: 'Pages a person', test: a => a.route === 'page'},
        ...severityFilters
      ],
      detail: a => detailBody(a, facts([
        ['Condition', a.condition],
        ['Severity', sevChip(a.severity)],
        ['Route', a.route === 'page' ? 'Pages a person' : 'Opens a ticket'],
        ['Who', a.pages],
        ['Playbook', a.playbook ? chips([a.playbook]) : null],
        ['Objective', a.slo ? chips([a.slo]) : null]
      ]))
    });
    const dashboardCards = () => el('div', {class: 'operations-cards operations-cards--dash'}, ...dashboards.map(d => card(d, {
      head: cardHead(d),
      body: el('span', {class: 'operations-card-body'},
        d.audience ? el('small', {class: 'operations-card-kicker'}, d.audience) : null,
        d.panels?.length ? bullets(d.panels) : null)
    })));

    const riskDetail = r => detailBody(r, facts([
      ['Cause', r.cause],
      ['Blast radius', r.blast],
      ['Likelihood', capital(r.likelihood)],
      ['Severity', sevChip(r.severity)],
      ['Detection', r.detection],
      ['Mitigation', r.mitigation],
      ['Playbook', r.playbook ? chips([r.playbook]) : null]
    ]));
    const risksCatalogue = () => catalogue({
      items: risks,
      noun: 'risks',
      columns: [
        {label: 'Failure', width: 'minmax(220px, 1.5fr)', cell: r => el('span', {class: 'operations-stack'}, el('b', {}, r.failure), el('small', {class: 'operations-clip'}, r.cause ?? ''))},
        {label: 'Severity', width: '96px', cell: r => sevChip(r.severity)},
        {label: 'Likelihood', width: '92px', cell: r => el('span', {class: `operations-like operations-like--${r.likelihood}`}, capital(r.likelihood))},
        {label: 'Blast radius', width: 'minmax(180px, 1.3fr)', cell: r => el('span', {class: 'operations-clip-2'}, r.blast ?? '')}
      ],
      filters: [
        ...severityFilters,
        {key: 'likely', label: 'Likely', test: r => r.likelihood === 'likely'}
      ],
      detail: riskDetail
    });
    const playbookDetail = p => {
      const triggeredBy = alerts.filter(a => a.playbook === p.id).map(a => a.id);
      const covers = risks.filter(r => r.playbook === p.id).map(r => r.id);
      return detailBody(p,
        facts([['Trigger', p.trigger], ['Owner', p.owner]]),
        p.steps?.length ? section('First steps', steps(p.steps)) : null,
        facts([
          ['Escalation', p.escalation],
          ['Rollback', p.rollback],
          ['Alerts', triggeredBy.length ? chips(triggeredBy) : null],
          ['Risks', covers.length ? chips(covers) : null]
        ]));
    };
    const playbooksCatalogue = () => catalogue({
      items: playbooks,
      noun: 'playbooks',
      columns: [
        {label: 'Playbook', width: 'minmax(180px, 1fr)', cell: p => el('b', {}, p.name)},
        {label: 'Trigger', width: 'minmax(220px, 1.6fr)', cell: p => el('span', {class: 'operations-clip'}, p.trigger ?? '')},
        {label: 'Owner', width: 'minmax(140px, 1fr)', cell: p => el('span', {class: 'operations-clip'}, p.owner ?? '')},
        {label: 'Linked', width: '120px', cell: p => el('small', {class: 'operations-muted'}, `${plural(alerts.filter(a => a.playbook === p.id).length, 'alert')}, ${plural(risks.filter(r => r.playbook === p.id).length, 'risk')}`)}
      ],
      filters: [{key: 'paged', label: 'Paged', test: p => alerts.some(a => a.playbook === p.id && a.route === 'page')}],
      detail: playbookDetail
    });

    const safeguardKinds = p => unique((p.safeguards ?? []).map(s => s.kind));
    const pathsCatalogue = () => catalogue({
      items: paths,
      noun: 'critical paths',
      columns: [
        {label: 'Critical path', width: 'minmax(200px, 1.2fr)', cell: p => el('span', {class: 'operations-stack'}, el('b', {}, p.name), el('small', {class: 'operations-clip'}, p.owners ?? ''))},
        {label: 'Tier', width: '96px', cell: p => sevChip(p.tier)},
        {label: 'Safeguards', width: 'minmax(260px, 2fr)', cell: p => pills(safeguardKinds(p).map(k => SAFEGUARDS[k]), 'operations-pill--guard')}
      ],
      filters: [
        {key: 'critical', label: 'Critical', test: p => p.tier === 'critical'},
        {key: 'switch', label: 'Kill switch', test: p => safeguardKinds(p).includes('kill-switch')}
      ],
      detail: p => detailBody(p,
        p.why ? el('p', {class: 'operations-lead'}, p.why) : null,
        facts([['Code', p.code?.length ? pills(p.code) : null], ['Owners', p.owners]]),
        p.safeguards?.length ? section('Safeguards required',
          el('ul', {class: 'operations-guards'}, ...p.safeguards.map(s => el('li', {}, pill(SAFEGUARDS[s.kind], 'operations-pill--guard'), el('span', {}, s.text))))) : null)
    });

    const ciKinds = unique(ciRules.map(r => r.kind));
    const ciCatalogue = () => catalogue({
      items: ciRules,
      noun: 'rules',
      columns: [
        {label: 'Rule', width: 'minmax(220px, 1.6fr)', cell: r => el('span', {class: 'operations-stack'}, el('b', {}, r.name), el('small', {class: 'operations-clip'}, r.rule ?? ''))},
        {label: 'Kind', width: '120px', cell: r => pill(CI_KINDS[r.kind], 'operations-pill--kind')},
        {label: 'Effect', width: '110px', cell: r => r.blocking ? el('span', {class: 'operations-block'}, 'Blocks merge') : el('span', {class: 'operations-muted'}, 'Advisory')},
        {label: 'Scope', width: 'minmax(140px, 1fr)', cell: r => el('span', {class: 'operations-clip'}, r.scope ?? '')}
      ],
      filters: [
        {key: 'blocking', label: 'Blocks merge', test: r => Boolean(r.blocking)},
        ...ciKinds.filter(k => ciRules.filter(r => r.kind === k).length > 1).map(k => ({key: `kind-${k}`, label: CI_KINDS[k], test: r => r.kind === k}))
      ],
      detail: r => detailBody(r, facts([
        ['Rule', r.rule],
        ['Scope', r.scope],
        ['Effect', r.blocking ? 'Blocks merge' : 'Advisory: reported, does not block']
      ]))
    });

    const stageOf = gate => stages.find(s => s.gate === gate);
    const migrationsFor = stage => migrations.filter(m => m.stage === stage.id);
    const stageDetail = s => detailBody(s,
      s.what ? el('p', {class: 'operations-lead'}, s.what) : null,
      s.steps?.length ? section('What runs', steps(s.steps)) : null,
      facts([
        ['Duration', s.duration],
        ['Exit gate', s.gate ? chips([s.gate.id]) : 'None: last stage'],
        ['Migrations', migrationsFor(s).length ? bullets(migrationsFor(s).map(m => m.step)) : null],
        ['Rollback', s.rollback ?? data.pipeline?.rollback]
      ]));
    const gateDetail = g => detailBody(g,
      facts([
        ['Kind', GATES[g.kind]],
        ['Exits', stageOf(g) ? chips([stageOf(g).id]) : null],
        ['Detail', g.detail]
      ]));
    const stageNode = (s, i) => {
      const node = el('button', {type: 'button', class: 'operations-stage', onclick: () => openDrawer(s, el('span', {class: 'dm-kicker-text'}, `Stage ${i + 1} of ${stages.length}`), stageDetail(s))},
        el('span', {class: 'operations-stage-top'}, el('span', {class: 'operations-stage-n'}, String(i + 1)), el('b', {}, s.name)),
        s.what ? el('small', {class: 'operations-stage-what'}, s.what) : null,
        el('span', {class: 'operations-stage-foot'}, s.duration ? el('span', {class: 'operations-muted'}, s.duration) : null, statusBadge(s)));
      ctx.registerElement(s.id, node, {label: s.name});
      return node;
    };
    const gateNode = g => {
      const node = el('button', {type: 'button', class: `operations-gate operations-gate--${g.kind}`, title: g.label, onclick: () => openDrawer(g, el('span', {class: 'dm-kicker-text'}, `${GATES[g.kind]} gate`), gateDetail(g))},
        el('span', {class: 'operations-gate-mark', html: svg(g.kind)}),
        el('span', {class: 'operations-gate-text'}, el('small', {}, `${GATES[g.kind]} gate`), el('span', {}, g.label)));
      ctx.registerElement(g.id, node, {label: g.label});
      return node;
    };
    const connector = gate => el('li', {class: 'operations-link', 'aria-label': gate ? `Gate: ${gate.label}` : 'then'},
      el('span', {class: 'operations-link-line', 'aria-hidden': 'true'}),
      gate ? gateNode(gate) : null);
    const pipeline = () => el('div', {class: 'operations-pipeline'},
      el('div', {class: 'operations-pipeline-scroll'},
        el('ol', {class: 'operations-pipeline-track', 'aria-label': 'Deploy pipeline'},
          ...stages.flatMap((s, i) => [
            el('li', {class: 'operations-stage-item'}, stageNode(s, i)),
            i < stages.length - 1 || s.gate ? connector(s.gate) : null
          ]).filter(Boolean))),
      data.pipeline?.rollback ? el('div', {class: 'operations-rollback'},
        el('span', {class: 'operations-rollback-mark', html: svg('back')}),
        el('span', {}, el('span', {class: 'dm-q-label'}, 'Rollback'), data.pipeline.rollback)) : null,
      migrations.length ? el('div', {class: 'operations-migrations'},
        el('span', {class: 'dm-q-label'}, 'Migration order'),
        el('ol', {class: 'operations-migration-list'}, ...migrations.map((m, i) => el('li', {},
          el('span', {class: 'operations-migration-n'}, String(i + 1)),
          el('span', {class: 'operations-stack'}, el('span', {}, m.step), stages.find(s => s.id === m.stage) ? el('small', {}, `with ${stages.find(s => s.id === m.stage).name}`) : null))))) : null);

    const topRisks = risks.slice(0, 5);
    const pagers = alertsBySeverity.filter(a => a.route === 'page').slice(0, 6);
    const glanceItem = (item, ...content) => el('li', {}, el('button', {
      type: 'button',
      class: 'operations-glance-item',
      title: 'Show in the register',
      onclick: () => ctx.jump(ctx.ref(item.id))
    }, ...content, el('span', {class: 'operations-glance-go', html: icon('arrow')})));
    const glanceList = (title, iconName, items, line, emptyText) => el('section', {class: 'operations-glance'},
      el('h3', {class: 'operations-glance-title'}, el('span', {html: svg(iconName)}), title),
      items.length ? el('ul', {class: 'operations-glance-list'}, ...items.map(item => glanceItem(item, ...line(item)))) : el('p', {class: 'operations-none'}, emptyText));

    const sections = [
      {
        key: 'events', title: 'Events and webhooks', iconName: 'stream',
        items: [...events, ...policy, ...exposed],
        stats: [[events.length, 'events'], [exposed.length, 'webhooks'], [events.filter(e => e.audit).length, 'audit-relevant']],
        body: () => [
          events.length ? sub('Domain events', 'producer, consumers, guarantees and retention', eventsCatalogue()) : null,
          policy.length ? sub('Webhook delivery', 'signing, retries, replay', policyCards()) : null,
          exposed.length ? sub('Exposed as webhooks', 'which events leave the system', exposedCatalogue()) : null
        ]
      },
      {
        key: 'compliance', title: 'Audit and compliance', iconName: 'shield',
        items: [...(audit ? [audit] : []), ...auditActions, ...regimes, ...obligations],
        stats: [[obligations.length, 'obligations'], [regimes.length, 'regimes'], [auditActions.length, 'audited actions']],
        body: () => [
          el('p', {class: 'operations-disclaimer'}, el('span', {html: icon('alert')}), el('span', {}, 'Design guidance, not legal advice. What applies depends on jurisdiction, licensing route and partners; anything marked open needs counsel or compliance to confirm.')),
          audit ? sub('Audit trail', 'who did what to what, when, from where', auditCard()) : null,
          auditActions.length ? sub('What must be audited', null, auditCatalogue()) : null,
          regimes.length ? sub('Regulations and standards', 'click one for what it forces', regimeCards()) : null,
          obligations.length ? sub('Obligations and controls', 'each obligation mapped to the control that satisfies it', obligationsCatalogue()) : null
        ]
      },
      {
        key: 'observability', title: 'Observability', iconName: 'pulse',
        items: [...telemetry, ...slos, ...dashboards, ...alerts],
        stats: [[slos.length, 'objectives'], [alerts.length, 'alerts'], [alerts.filter(a => a.route === 'page').length, 'page someone']],
        body: () => [
          slos.length ? sub('Service-level objectives', null, sloCatalogue()) : null,
          alerts.length ? sub('Alerts', 'condition, severity, who is paged, playbook', alertsCatalogue()) : null,
          telemetry.length ? sub('Telemetry', null, telemetryCards()) : null,
          dashboards.length ? sub('Dashboards', null, dashboardCards()) : null
        ]
      },
      {
        key: 'risk', title: 'Risk and playbooks', iconName: 'risk',
        items: [...risks, ...playbooks],
        stats: [[risks.length, 'risks'], [risks.filter(r => r.severity === 'critical').length, 'critical'], [playbooks.length, 'playbooks']],
        body: () => [
          risks.length ? sub('Failure-mode register', 'most severe and most likely first', risksCatalogue()) : null,
          playbooks.length ? sub('Playbooks', 'trigger, first steps, escalation, rollback', playbooksCatalogue()) : null
        ]
      },
      {
        key: 'code', title: 'Code protection', iconName: 'lock',
        items: paths,
        stats: [[paths.length, 'critical paths'], [paths.reduce((n, p) => n + (p.safeguards ?? []).length, 0), 'safeguards'], [paths.filter(p => safeguardKinds(p).includes('kill-switch')).length, 'kill switches']],
        body: () => [paths.length ? sub('Critical paths', 'where a bug is money or trust lost', pathsCatalogue()) : null]
      },
      {
        key: 'delivery', title: 'CI and delivery', iconName: 'pipeline',
        items: [...ciRules, ...stages, ...gates],
        stats: [[ciRules.length, 'CI rules'], [stages.length, 'stages'], [gates.filter(g => g.kind === 'approval').length, 'approval gates']],
        body: () => [
          ciRules.length ? sub('CI rules', 'what must pass before merge', ciCatalogue()) : null,
          stages.length ? el('p', {class: 'operations-muted operations-pipeline-note'}, 'The deploy pipeline, its gates, rollback and migration order are drawn at the top of this tab.') : null
        ]
      }
    ].filter(s => s.items.length);

    const sectionQuestionIds = s => unique(s.items.flatMap(linkedIds));
    const blockedLabel = items => {
      const node = el('span', {class: 'operations-blocked'});
      return ctx.live(node, () => {
        const n = blockedCount(items);
        node.textContent = n ? `${n} blocked` : 'nothing blocked';
        node.classList.toggle('operations-blocked--clear', n === 0);
      });
    };
    const constraintLabel = items => {
      const n = items.filter(i => i.constraint).length;
      return n ? el('span', {class: 'operations-constraints'}, plural(n, 'constraint')) : null;
    };

    const sectionNodes = new Map(sections.map(s => [s.key, ctx.collapsible({
      title: el('span', {class: 'operations-sec-title'}, el('span', {html: svg(s.iconName)}), s.title),
      meta: el('span', {class: 'operations-sec-meta'},
        constraintLabel(s.items),
        blockedLabel(s.items),
        sectionQuestionIds(s).length ? ctx.progress(sectionQuestionIds(s)) : null),
      open: false,
      id: `operations-${s.key}`,
      className: 'operations-section',
      body: el('div', {class: 'operations-section-body'}, ...s.body().filter(Boolean))
    })]));

    const openSection = key => {
      const node = sectionNodes.get(key);
      node.dmSetOpen(true);
      requestAnimationFrame(() => node.scrollIntoView({block: 'start', behavior: ctx.motion()}));
    };
    const healthCard = s => {
      const meter = el('span', {class: 'operations-health-meter', 'aria-hidden': 'true'});
      const node = el('button', {type: 'button', class: 'operations-health', onclick: () => openSection(s.key), 'aria-controls': `operations-${s.key}`},
        el('span', {class: 'operations-health-head'}, el('span', {class: 'operations-health-icon', html: svg(s.iconName)}), el('b', {}, s.title), el('span', {class: 'operations-health-go', html: icon('arrow')})),
        el('span', {class: 'operations-health-stats'}, ...s.stats.map(([n, label]) => el('span', {class: 'operations-stat'}, el('b', {}, String(n)), el('small', {}, label)))),
        meter,
        el('span', {class: 'operations-health-foot'}, constraintLabel(s.items) ?? el('span', {class: 'operations-muted'}, 'no constraints'), blockedLabel(s.items)));
      return ctx.live(node, () => {
        const total = s.items.length;
        const blocked = blockedCount(s.items);
        const constraints = s.items.filter(i => i.constraint).length;
        meter.replaceChildren(
          el('i', {class: 'operations-meter-con', style: {flexGrow: String(constraints)}}),
          el('i', {class: 'operations-meter-open', style: {flexGrow: String(blocked)}}),
          el('i', {class: 'operations-meter-rest', style: {flexGrow: String(Math.max(total - constraints - blocked, 0))}}));
        node.classList.toggle('operations-health--blocked', blocked > 0);
      });
    };

    root.append(...[
      ctx.tabHeader({title: TITLE, lede: LEDE, aside: own.length ? ctx.progress(own) : null}),
      sections.length ? el('div', {class: 'operations-health-grid'}, ...sections.map(healthCard)) : null,
      sections.length ? el('div', {class: 'operations-health-legend'},
        el('span', {}, el('i', {class: 'operations-meter-con'}), 'Constraint: imposed from outside'),
        el('span', {}, el('i', {class: 'operations-meter-open'}), 'Blocked: waits on an open decision'),
        el('span', {}, el('i', {class: 'operations-meter-rest'}), 'Settled or needed either way')) : null,
      stages.length ? el('section', {class: 'operations-glance-block'},
        el('h3', {class: 'operations-glance-title'}, el('span', {html: svg('pipeline')}), 'Deploy pipeline', el('small', {}, 'click a stage or gate for detail')),
        pipeline()) : null,
      topRisks.length || pagers.length ? el('div', {class: 'operations-glance-grid'},
        glanceList('Highest risks', 'risk', topRisks, r => [sevChip(r.severity), el('span', {class: 'operations-stack'}, el('b', {}, r.failure), el('small', {}, `${capital(r.likelihood)}. ${r.blast ?? ''}`))], 'No risks recorded.'),
        glanceList('What pages a person', 'page', pagers, a => [sevChip(a.severity), el('span', {class: 'operations-stack'}, el('b', {}, a.name), el('small', {}, [a.pages, byId.get(a.playbook)?.name ? `playbook: ${byId.get(a.playbook).name}` : null].filter(Boolean).join('. ')))], 'Nothing pages anyone yet.')) : null,
      ...sections.map(s => sectionNodes.get(s.key)),
      own.length ? ctx.collapsible({
        title: 'Operations questions',
        meta: ctx.progress(own),
        open: true,
        body: ctx.questionList(own, {groupBy: 'category', filters: true})
      }) : null
    ].filter(Boolean));
  };

  DesignMap.registerTab({key: KEY, title: TITLE, render});
})();
