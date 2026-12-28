/* Прогноз SEO-трафика 2027. Skillbox Media: сезонная база и цели по визитам без роботов.
   Skillfactory и Contented: исходный коридор. Источники факта различаются по проектам. */
(function () {
  'use strict';
  const VIEW = 'traffic-forecast-2027';
  const OTHER = 'Прочие страницы';
  const tf = { data: null, loading: null, failed: false, project: 'skillbox-media', view: 'total', from: null, to: null };
  const $ = (sel) => document.querySelector(sel);
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
  const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const monthLabel = (m) => `${monthNames[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
  const shortMonth = (m) => `${MONTHS_SHORT[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;
  const signedPct = (v) => (Number.isFinite(v) ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${pctf.format(Math.abs(v))}` : '—');
  const STATUS = {
    top: { label: 'Выше благоприятного', short: 'Выше плана', cls: 'plan-top' },
    norm: { label: 'В коридоре', short: 'Норма', cls: 'plan-norm' },
    low: { label: 'Ниже базы', short: 'Ниже базы', cls: 'plan-low' },
  };
  const status = (fact, base, fav) => {
    if (![fact, base, fav].every(Number.isFinite) || base <= 0) return null;
    const key = fact > fav ? 'top' : fact >= base ? 'norm' : 'low';
    return { key, ...STATUS[key] };
  };
  const badge = (st) => (st ? `<span class="plan-badge ${st.cls}" title="${esc(st.label)}">${esc(st.short)}</span>` : '—');

  function project() { return tf.data.projects[tf.project]; }
  function current() { const p = project(); return p.views.find((v) => v.id === tf.view) || p.views[0]; }
  const growth = () => project().planMethod === 'seasonal-growth-v1';
  const unit = () => growth() ? 'SEO-визиты без роботов' : 'SEO-визиты';
  function goalStatus(fact, base, plan, ambition) {
    if (![fact, base, plan, ambition].every(Number.isFinite) || plan <= 0) return null;
    if (fact >= ambition) return { key: 'top', cls: 'plan-top', short: 'Цель достигнута', label: 'Достигнута амбициозная цель' };
    if (fact >= plan) return { key: 'norm', cls: 'plan-norm', short: 'План выполнен', label: 'План выполнен' };
    if (fact >= base) return { key: 'low', cls: 'plan-low', short: 'Ниже плана', label: 'Выше базы или на её уровне, ниже плана' };
    return { key: 'low', ...STATUS.low };
  }
  const rowStatus = (fact, row) => growth() ? goalStatus(fact, row.base, row.plan, row.favorable) : status(fact, row.base, row.favorable);
  function cleanFact(viewId) {
    const clean = tf.clean;
    if (!clean || clean.meta?.schema !== 'skillbox-media-clean-fact-v1' || !Array.isArray(clean.dates)) return null;
    const values = clean.views?.[viewId];
    if (!Array.isArray(values) || values.length !== clean.dates.length) return null;
    return aggregateFact(clean.dates, values, clean.meta.asOf);
  }

  // Факт из data.json (ежедневная вкладка «Трафик») по месяцам начиная с декабря 2026.
  // Срезы /glossary/ Skillfactory и Contented в data.json нет — для них факт 2027 пока не показывается.
  function liveFact(projectId, viewId) {
    if (growth()) return cleanFact(viewId);
    const media = typeof state !== 'undefined' && state.data && state.data.media;
    if (!media) return null;
    const p = media.projects.find((x) => x.id === projectId);
    if (!p) return null;
    let values = null;
    if (projectId === 'skillbox-media') {
      if (viewId === 'total') values = p.seo;
      else if (viewId === OTHER) {
        values = p.dates.map((_, i) => {
          if (p.seo[i] === null || p.seo[i] === undefined) return null;
          let rest = p.seo[i];
          for (const s of p.sections) { if (s.seo[i] === null || s.seo[i] === undefined) return null; rest -= s.seo[i]; }
          return Math.max(0, rest);
        });
      } else {
        const s = p.sections.find((x) => x.name === viewId);
        if (s) values = s.seo;
      }
    } else if (viewId === 'total') values = p.seo;
    if (!values) return null;
    return aggregateFact(p.dates, values, state.data.meta.asOf);
  }

  function aggregateFact(dates, values, asOf) {
    const byMonth = new Map();
    dates.forEach((d, i) => {
      if (d > asOf) return;
      const m = d.slice(0, 7);
      if (m < '2026-12') return;
      const row = byMonth.get(m) || { sum: 0, days: 0, missing: 0, last: d };
      if (values[i] === null || values[i] === undefined) row.missing += 1; else { row.sum += values[i]; row.days += 1; }
      row.last = d;
      byMonth.set(m, row);
    });
    byMonth.forEach((row, m) => {
      const total = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate();
      row.totalDays = total;
      row.complete = row.missing === 0 && row.days === total && row.last <= asOf;
    });
    return byMonth;
  }

  function rows() {
    const v = current();
    const live = liveFact(tf.project, tf.view);
    const fact2026 = new Map(v.fact.months.map((m, i) => [m, v.fact.values[i]]));
    return v.forecast.map((f) => {
      const prev = `2026-${f.month.slice(5)}`;
      const lf = live && live.get(f.month);
      let prevValue = fact2026.get(prev) ?? null, prevEstimate = false;
      if (prev === '2026-12') {
        const ld = live && live.get('2026-12');
        if (ld && ld.complete) prevValue = ld.sum; else { prevValue = v.december.estimate; prevEstimate = true; }
      }
      return { ...f, prev: prevValue, prevEstimate, prevMonth: prev, fact: lf || null };
    });
  }

  function populate(select, options, value) {
    select.replaceChildren(...options.map(([v, t]) => new Option(t, v)));
    select.value = options.some(([v]) => v === value) ? value : options[0][0];
    return select.value;
  }

  function renderControls() {
    const projects = Object.entries(tf.data.projects).map(([id, p]) => [id, p.label]);
    tf.project = populate($('#tf27-project'), projects, tf.project);
    const views = project().views.map((v) => [v.id, v.id === 'total' && tf.project === 'skillbox-media' ? 'TOTAL — все редакции' : v.label]);
    tf.view = populate($('#tf27-view'), views, tf.view);
    $('#tf27-view-label').textContent = tf.project === 'skillbox-media' ? 'Редакция' : 'Срез';
  }

  function renderKpis(list) {
    const v = current();
    const base = v.total2027.base, fav = v.total2027.favorable, ref = v.fact2026.withDecemberEstimate;
    const done = list.filter((r) => r.fact && r.fact.complete);
    if (growth()) {
      const p = v.total2027.plan, gross = v.total2027AllVisits;
      const roundedGross = (x) => `${(x / 1e6).toFixed(1).replace('.', ',')} млн`;
      const equiv = (key) => gross ? ` · оценка с роботами ≈ ${roundedGross(gross[key])}` : '';
      const kp = [
        kpi('Новая база + сезонность', formatInt(base), `Визиты без роботов · ${signedPct(base / ref - 1)} к 2026`),
        kpi('План развития', formatInt(p), `Визиты без роботов · ${signedPct(p / base - 1)} к базе${equiv('plan')}`, true),
        kpi('Амбициозная цель', formatInt(fav), `Визиты без роботов · ${signedPct(fav / base - 1)} к базе${equiv('favorable')}`),
      ];
      if (done.length) {
        const totals = (k) => done.reduce((n, r) => n + r[k], 0);
        const f = done.reduce((n, r) => n + r.fact.sum, 0), target = totals('plan');
        const st = goalStatus(f, totals('base'), target, totals('favorable'));
        kp.push(kpi('Выполнение плана 2027', target > 0 ? pctf.format(f / target) : '—', `${done.length} полн. мес. · факт ${formatInt(f)}, план ${formatInt(target)}`, false, '', st ? `plan-kpi-${st.key === 'norm' ? 'good' : st.key}` : ''));
      } else {
        kp.push(kpi('2026 год', formatInt(ref), 'Визиты без роботов · январь–ноябрь и оценка декабря на дату расчёта'));
      }
      $('#tf27-kpis').innerHTML = kp.join('');
      return;
    }
    const kp = [
      kpi('База 2027', formatInt(base), `${signedPct(base / ref - 1)} к 2026 году (янв–ноя факт + оценка декабря ${formatInt(v.december.estimate)})`, true),
      kpi('Благоприятный 2027', formatInt(fav), `${signedPct(fav / ref - 1)} к 2026 году · коридор ${signedPct(fav / base - 1)} над базой`),
      kpi('2026 год', formatInt(ref), `факт янв–ноя ${formatInt(v.fact2026.janNov)} + оценка декабря; на ${formatDate(v.december.partialThrough)} в декабре ${formatInt(v.december.partial)}`),
    ];
    if (done.length) {
      const f = done.reduce((a, r) => a + r.fact.sum, 0), b = done.reduce((a, r) => a + r.base, 0), u = done.reduce((a, r) => a + r.favorable, 0);
      const st = status(f, b, u);
      kp.push(kpi('Факт 2027 против коридора', formatInt(f), `${done.length} полн. мес. · база ${formatInt(b)}, благоприятный ${formatInt(u)} · ${st ? st.label.toLowerCase() : ''}`, false, '', st ? `plan-kpi-${st.key === 'top' ? 'top' : st.key === 'norm' ? 'good' : 'low'}` : ''));
    } else {
      kp.push(kpi('Как читать', 'Коридор', 'Факт месяца не ниже базы — норма; выше благоприятного — сильный результат; ниже базы — отставание'));
    }
    $('#tf27-kpis').innerHTML = kp.join('');
  }

  // Все месяцы графика: факт с января 2025, декабрь 2026 (оценка), план 2027.
  function allMonths() { const v = current(); return [...v.fact.months, '2026-12', ...v.forecast.map((r) => r.month)]; }
  function range() {
    const months = allMonths();
    let from = months.includes(tf.from) ? tf.from : months[0];
    let to = months.includes(tf.to) ? tf.to : months[months.length - 1];
    if (from > to) [from, to] = [to, from];
    return { from, to, full: from === months[0] && to === months[months.length - 1] };
  }
  function renderRange() {
    const months = allMonths(), r = range();
    const fromSel = $('#tf27-from'), toSel = $('#tf27-to');
    fromSel.replaceChildren(...months.map((m) => new Option(monthLabel(m), m)));
    toSel.replaceChildren(...months.filter((m) => m >= r.from).map((m) => new Option(monthLabel(m), m)));
    [...fromSel.options].forEach((o) => { o.disabled = o.value > r.to; });
    fromSel.value = r.from; toSel.value = r.to;
    $('#tf27-reset').hidden = r.full;
    return r;
  }

  function renderChart(list, r) {
    const v = current();
    const all = allMonths();
    const iDec = v.fact.months.length;
    const fact = all.map((m, i) => (i < iDec ? v.fact.values[i] : null));
    const live = liveFact(tf.project, tf.view);
    const decLive = live && live.get('2026-12');
    if (decLive && decLive.complete) fact[iDec] = decLive.sum;
    list.forEach((row, k) => { if (row.fact && row.fact.complete) fact[iDec + 1 + k] = row.fact.sum; });
    const est = all.map((_, i) => (i === iDec - 1 ? v.fact.values[iDec - 1] : i === iDec ? v.december.estimate : null));
    const start = growth() ? null : v.december.estimate;
    const base = all.map((_, i) => (i === iDec ? start : i > iDec ? list[i - iDec - 1].base : null));
    const fav = all.map((_, i) => (i === iDec ? start : i > iDec ? list[i - iDec - 1].favorable : null));
    const ly = all.map((_, i) => (i > iDec ? (list[i - iDec - 1].prev ?? null) : null));
    const a = all.indexOf(r.from), z = all.indexOf(r.to) + 1;
    const cut = (arr) => arr.slice(a, z);
    const months = cut(all);
    const series = [
      { name: 'Благоприятный', values: cut(fav), className: 'line-plan-fav', swatch: 'fav', pointClass: 'point-fav' },
      { name: 'База', values: cut(base), className: 'line-plan-base', swatch: 'base' },
      { name: 'Тот же месяц 2026', values: cut(ly), className: 'line-tf27-ly', hideNull: true },
      { name: 'Оценка декабря 2026', values: cut(est), className: 'line-tf27-est', hideNull: true },
      { name: 'Факт', values: cut(fact), className: 'line-primary', hideNull: true },
    ];
    const plan = months.filter((m) => m >= '2027-01');
    const band = { lower: series[1].values, upper: series[0].values };
    if (growth()) {
      series[0].name = 'Амбициозная цель';
      series[1].name = 'Новая база + сезонность';
      const target = all.map((_, i) => i > iDec ? list[i - iDec - 1].plan : null);
      series.splice(2, 0, { name: 'План развития', values: cut(target), className: 'line-tf27-target', swatch: 'tf27-target', pointClass: 'point-tf27-target', hideNull: true });
    }
    renderLineChart($('#tf27-chart'), months.map((m) => `${m}-01`), series, {
      width: window.innerWidth < 640 ? 360 : 1200,
      band: growth() ? undefined : band,
      axisUnit: `${unit()} в месяц`,
      tickFormat: (d) => shortMonth(d.slice(0, 7)),
      periodFormat: (d) => monthLabel(d.slice(0, 7)),
      windows: plan.length ? [{ from: `${plan[0]}-01`, to: `${plan[plan.length - 1]}-01`, label: 'План 2027', className: 'tf27-window' }] : [],
      tooltipExtra: (i) => {
        const gi = a + i;
        if (gi <= iDec) return '';
        const row = list[gi - iDec - 1];
        const st = row.fact && row.fact.complete ? rowStatus(row.fact.sum, row) : null;
        return (row.prev ? `<br><span class="plan-sub">База к 2026: ${signedPct(row.base / row.prev - 1)}</span>` : '')
          + (st ? `<br><span class="tt-plan ${st.cls}">${esc(st.label)}</span>` : '');
      },
    });
    $('#tf27-chart-note').textContent = growth()
      ? `${project().label} · ${current().label}. Все линии в визитах без роботов. Пунктиром показаны оценка декабря 2026 на ${formatDate(v.december.partialThrough)} и соответствующие месяцы 2026 года.`
      : `${project().label} · ${current().label} · ${monthLabel(r.from)} — ${monthLabel(r.to)}. Факт — по ноябрь 2026, пунктир синим — оценка декабря 2026 по факту на ${formatDate(v.december.partialThrough)}. Зелёная полоса — коридор 2027 года между базой и благоприятным сценарием; серый пунктир — тот же месяц 2026 года.`;
  }

  const LABELS = ['Месяц', 'База', 'Благоприятный', 'Коридор', 'Тот же месяц 2026', 'База к 2026', 'Благоприятный к 2026', 'Факт 2027', 'Статус'];
  const tr = (cls, cells) => `<tr${cls ? ` class="${cls}"` : ''}>${cells.map((c, i) => `<td data-label="${LABELS[i]}">${c}</td>`).join('')}</tr>`;

  function renderGrowthTable(list, r) {
    const labels = ['Месяц', 'Новая база', 'План развития', 'Амбициозная цель', 'Тот же месяц 2026', 'План к 2026', 'Выполнение плана', 'Факт 2027', 'Статус'];
    const shown = list.filter((x) => x.month >= r.from && x.month <= r.to);
    const fmt = (n) => n == null ? '—' : formatInt(n);
    const keep = (k) => (part) => part.reduce((sum, x) => sum + x[k], 0);
    const draw = (label, row, cls = '') => {
      const closed = row.fact?.complete, target = row.plan;
      const fact = row.fact?.days ? `${formatInt(row.fact.sum)}${closed ? '' : `<span class="plan-sub">по ${formatDate(row.fact.last)}${row.fact.missing ? ' · есть пропуски' : ' · неполный период'}</span>`}` : '—';
      const prev = fmt(row.prev) + (row.prevEstimate ? `<span class="plan-sub">оценка, факт по ${formatDate(current().december.partialThrough)}</span>` : '');
      const cells = [esc(label), fmt(row.base), fmt(target), fmt(row.favorable), prev,
        row.prev ? signedPct(target / row.prev - 1) : '—', closed && target > 0 ? pctf.format(row.fact.sum / target) : '—', fact,
        closed ? badge(rowStatus(row.fact.sum, row)) : row.fact?.days && !row.fact.missing ? '<span class="plan-badge plan-future">Идёт</span>' : '—'];
      return `<tr class="${cls}">${cells.map((c, i) => `<td data-label="${labels[i]}">${c}</td>`).join('')}</tr>`;
    };
    const sumRow = (label, part, cls) => draw(label, {
      base: keep('base')(part), plan: keep('plan')(part), favorable: keep('favorable')(part),
      prev: part.every((x) => x.prev != null) ? keep('prev')(part) : null,
      prevEstimate: part.some((x) => x.prevEstimate),
      fact: part.every((x) => x.fact?.complete) ? { days: 1, complete: true, sum: part.reduce((n, x) => n + x.fact.sum, 0) } : null,
    }, cls);
    const sections = shown.length ? shown.map((row) => {
      const idx = list.indexOf(row), q = list.slice(idx - 2, idx + 1);
      return draw(monthLabel(row.month), row) + (idx % 3 === 2 && q.every((x) => shown.includes(x))
        ? sumRow(`${['I', 'II', 'III', 'IV'][Math.floor(idx / 3)]} квартал 2027`, q, 'tf27-quarter') : '');
    }) : ['<tr><td colspan="9" class="empty">В выбранном диапазоне нет месяцев 2027 года.</td></tr>'];
    if (shown.length) sections.push(sumRow(shown.length === 12 ? 'Итого 2027' : 'Итого за выбранные месяцы', shown, 'direction-total'));
    $('#tf27-table').innerHTML = sections.join('');
    $('#tf27-table-head').innerHTML = labels.map((s) => `<th scope="col">${s}</th>`).join('');
    $('#tf27-table-note').textContent = 'Визиты без роботов. Выполнение = факт / план развития. Процент и статус показываем после закрытия месяца без пропусков.'
      + (tf.view !== 'total' ? ' Значения по редакциям — распределение общего плана, без отдельных обязательств по выпуску.' : '');
  }

  function renderTable(list, r) {
    if (growth()) return renderGrowthTable(list, r);
    $('#tf27-table-head').innerHTML = LABELS.map((s) => `<th scope="col">${s}</th>`).join('');
    const inRange = (m) => m >= r.from && m <= r.to;
    const shown = list.filter((row) => inRange(row.month));
    const sumRow = (label, part, cls) => {
      const b = part.reduce((acc, x) => acc + x.base, 0), u = part.reduce((acc, x) => acc + x.favorable, 0);
      const p = part.every((x) => x.prev !== null) ? part.reduce((acc, x) => acc + x.prev, 0) : null;
      const f = part.every((x) => x.fact && x.fact.complete) ? part.reduce((acc, x) => acc + x.fact.sum, 0) : null;
      return tr(cls, [esc(label), formatInt(b), formatInt(u), signedPct(u / b - 1), p === null ? '—' : formatInt(p),
        p ? signedPct(b / p - 1) : '—', p ? signedPct(u / p - 1) : '—', f === null ? '—' : formatInt(f), f === null ? '—' : badge(status(f, b, u))]);
    };
    let html = '';
    list.forEach((row, k) => {
      if (inRange(row.month)) {
        let factCell = '—', st = '<span class="plan-badge plan-future">Впереди</span>';
        if (row.fact && row.fact.complete) { factCell = formatInt(row.fact.sum); st = badge(status(row.fact.sum, row.base, row.favorable)); }
        else if (row.fact && row.fact.days) { factCell = `${formatInt(row.fact.sum)}<span class="plan-sub">по ${formatDate(row.fact.last)}, неполный</span>`; st = '<span class="plan-badge plan-future">Идёт</span>'; }
        const prevCell = row.prev === null ? '—' : formatInt(row.prev) + (row.prevEstimate ? `<span class="plan-sub">оценка, факт по ${formatDate(current().december.partialThrough)}</span>` : '');
        html += tr('', [esc(monthLabel(row.month)), formatInt(row.base), formatInt(row.favorable), signedPct(row.favorable / row.base - 1), prevCell,
          row.prev ? signedPct(row.base / row.prev - 1) : '—', row.prev ? signedPct(row.favorable / row.prev - 1) : '—', factCell, st]);
      }
      const q = list.slice(k - 2, k + 1);
      if (k % 3 === 2 && q.every((x) => inRange(x.month))) html += sumRow(`${['I', 'II', 'III', 'IV'][Math.floor(k / 3)]} квартал 2027`, q, 'tf27-quarter');
    });
    if (!shown.length) html = `<tr><td colspan="9" class="empty">В выбранном диапазоне нет месяцев 2027 года — план начинается с января 2027.</td></tr>`;
    else html += sumRow(shown.length === 12 ? 'Итого 2027' : `Итого ${shortMonth(shown[0].month)} — ${shortMonth(shown[shown.length - 1].month)}`, shown, 'direction-total');
    $('#tf27-table').innerHTML = html;
    const agg = tf.view === 'total';
    $('#tf27-table-note').textContent = `${project().label} · ${current().label}. Таблица показывает месяцы 2027 года из выбранного диапазона; квартал — только если он попал в диапазон целиком. «Тот же месяц 2026» — факт Метрики того же определения. `
      + (agg ? 'Итог проекта: база — сумма баз сегментов, благоприятный — по ошибкам прогноза самого итога (отклонения сегментов частично гасят друг друга), поэтому он меньше суммы благоприятных сценариев сегментов.'
        : 'Благоприятный сценарий сегмента — по ошибкам прогноза этого сегмента; сумма сегментов шире коридора итога.');
  }

  function renderMethod() {
    const p = project(), meta = tf.data.meta, cov = p.backtestCoverage;
    if (growth()) {
      $('#tf27-method').innerHTML = [
        `<p><b>Метрика.</b> SEO-визиты в Яндекс Метрике (счётчик 45205785, последний значимый источник, вход на skillbox.ru/media/). Из факта и плановых рядов исключены визиты, которые Метрика распознала как роботные. Расчёт зафиксирован на ${formatDate(p.forecastSlice)}; факт обновляется отдельно.</p>`,
        '<p><b>Новая база + сезонность.</b> Уровень рассчитан отдельно для Яндекса, Google и прочих поисковиков по сентябрю–декабрю 2026 года после снятия сезонности. Помесячные коэффициенты взяты из истории 2024–2026 годов. Декабрь 2026 досчитан по праздничным дням прошлых лет. Ноябрьский апдейт и отклонение декабря не переносятся отдельным множителем на весь 2027 год.</p>',
        '<p><b>План развития.</b> За год сверх сезонной базы: около 540 тыс. визитов от обновления 30 статей в месяц, 830 тыс. от роста кликов Google на 10% к базовой траектории после выхода на целевой темп, 140 тыс. от 20 дополнительных статей в месяц. Амбициозная цель предполагает 60 обновлений, до 20% роста кликов и 40 дополнительных статей в месяц. Эффекты нарастают с лагом; эти оценки нужно сверять по факту.</p>',
        '<p><b>Что не входит.</b> Реферальные переходы из ИИ-сервисов учитываются отдельно. Распределение по редакциям опирается на их доли в чистом трафике сентября–декабря 2026 года; это ориентир, а не утверждённые квоты. Суммы с роботами в карточках приведены для сопоставления с прежним прогнозом.</p>',
      ].join('');
      return;
    }
    const acc = p.accuracy.filter((a) => [2, 4, 7, 10, 13].includes(a.h)).map((a) => `${a.h} мес. — ${pctf.format(a.wape)}`).join(', ');
    const dec = p.december;
    const num = (v) => String(v).replace('.', ',');
    $('#tf27-method').innerHTML = [
      `<p><b>Определение.</b> ${esc(meta.definition)} ${esc(meta.glossaryDefinition)} Срез расчёта — ${formatDate(meta.asOf)}, последний полный месяц — ${esc(monthLabel(meta.lastFullMonth))}.</p>`,
      '<p><b>Метод — как у плана IV квартала 2026 во вкладке «Трафик»</b>, горизонт расширен с 1–3 до 13 месяцев. Ряды «итог проекта × поисковик» (Яндекс, Google, прочие) с января 2024 года. Десять кандидатов: повтор прошлого года, плоский уровень за 1 и 3 месяца, год к году за 1/3/6 месяцев, сезонность двух лет, затухающий тренд, локальный дрейф и их смесь. Скользящая ретропроверка: точки решения январь 2025 — октябрь 2026, горизонты 1–13 месяцев. Для каждого ряда и группы горизонтов (1–3, 4–6, 7–9, 10–13) берутся 2 лучших кандидата по WAPE с весом давности 0,5^(мес/3), веса обратны ошибке; затем поправка систематического смещения (медиана «факт / прогноз» последних 4 исходов, 0,6–1,4).</p>',
      '<p><b>Что изменено для годового горизонта и почему.</b> 1) Поправка смещения для месяцев дальше третьего берётся с горизонта 3: исходы дальних горизонтов становятся известны с опозданием на 4–13 месяцев и описывают обвал первой половины 2026 года — множитель упирался в нижнюю границу 0,6 и закладывал повторение обвала в 2027 год. 2) Стыки групп горизонтов сглажены средним трёх соседних месяцев, иначе смена моделей давала ступеньки до ±30 %. 3) Прогноз строится по итогу проекта, редакции и глоссарий — долей от итога (медиана долей за сентябрь — декабрь 2026, разовые всплески вроде «Денег» в ноябре её не сдвигают). На ретропроверке такой вариант точнее прямого перенесения метода на все горизонты и расчёта по каждой редакции отдельно; таблица сравнения вариантов лежит рядом с расчётом (variant_comparison.csv).</p>',
      `<p><b>Сигнал декабря.</b> Факт 1–${Number(meta.asOf.slice(8))} декабря (${formatInt(dec.partial_monthly_api)}) пересчитан в оценку месяца ${formatInt(dec.nowcast)} по профилю дней недели за 56 дней с поправкой на праздничный конец года (по декабрю 2025). Модель ждала ${formatInt(dec.prior)}; отношение ${num(dec.ratio.toFixed(2))} перенесено на весь 2027 год (β = ${num(meta.beta)}, γ = ${num(meta.gamma)}, ограничение 0,6–1,4).</p>`,
      '<p><b>База</b> — рабочий прогноз при текущем темпе публикаций и обновлений, нижняя граница нормы. <b>Благоприятный сценарий</b> = база × exp(max(q85, ln(1+δ))), где q85 — 85-й перцентиль лог-ошибки ретропроверки для этого среза и горизонта, δ — экспертный минимум ширины коридора: 20 % на январь, 25 % дальше. В IV квартале 2026 было 15/20/25 % на 1/2/3 месяца, рост δ дальше 25 % не продолжен: иначе к декабрю коридор раздувается до +75 % и перестаёт быть критерием. Для редакций потолок — +50 % к базе (у «Музыки» в истории запуск раздела, у «Денег» — разовые всплески). Итог проекта считается по ошибкам самого итога, поэтому сумма благоприятных сценариев редакций больше благоприятного итога. Эффект новых SEO-работ в формулу не заложен.</p>',
      `<p><b>Насколько можно доверять (${esc(p.label)}, итог).</b> WAPE ретропроверки по горизонтам: ${esc(acc)}. В ретропроверке (${cov.rows} прогнозов на 2–13 месяцев, целевые месяцы ${esc(cov.targets.replace('..', '–'))}) факт оказался ниже базы в ${pctf.format(cov.below)} случаев, в коридоре — в ${pctf.format(cov.inCorridor)}, выше благоприятного — в ${pctf.format(cov.above)}: в 2025–2026 годах трафик падал быстрее, чем предсказывала любая модель (средний перекос прогноза +${pctf.format(p.backtestBias)}). Поэтому база 2027 года — не гарантированный минимум, а сценарий «падение остановилось на текущем уровне с учётом сезонности»: если спад 2026 года продолжится, факт окажется ниже базы.</p>`,
      '<p><b>Ограничения.</b> История с января 2024 года: для горизонта 10–13 месяцев в ретропроверке 10–13 точек решения на ряд, дальние месяцы оценены грубее ближних. Апдейты поисковиков, ответы нейросетей в выдаче, изменения разметки и переезды URL модель не предсказывает. Факт 2027 года для «Глоссария» и «Без глоссария» Skillfactory и Contented появится после добавления среза /glossary/ в ежедневное обновление; итоги проектов и редакции Skillbox Media сравниваются с коридором автоматически.</p>',
    ].join('');
  }

  function render() {
    const section = $('#' + VIEW);
    if (!section || section.hidden) return;
    const status = $('#tf27-status');
    if (!tf.data) { status.textContent = tf.failed ? 'Прогноз недоступен: файл traffic-forecast-2027.json не опубликован.' : 'Загрузка прогноза…'; $('#tf27-body').hidden = true; return; }
    $('#tf27-body').hidden = false;
    renderControls();
    const sb = growth();
    status.textContent = sb && !tf.clean ? 'Факт без роботов недоступен. Плановые значения доступны.' : '';
    $('#tf27-intro').textContent = sb
      ? 'Skillbox Media: новая сезонная база, план развития и амбициозная цель. План и факт считаем по SEO-визитам без роботов.'
      : 'План SEO-трафика по месяцам 2027 года: коридор между базой и благоприятным сценарием. Факт месяца в коридоре — норма, выше благоприятного — сильный результат, ниже базы — отставание.';
    $('#tf27-chart-title').textContent = sb ? 'Динамика по месяцам и цели на 2027 год' : 'Динамика по месяцам и коридор 2027';
    $('#tf27-legend-base').textContent = sb ? 'Новая база + сезонность' : 'База';
    $('#tf27-legend-fav').textContent = sb ? 'Амбициозная цель' : 'Благоприятный';
    $('#tf27-legend-plan').hidden = !sb;
    $('#tf27-legend-band').hidden = sb;
    $('#tf27-chart').setAttribute('aria-label', sb ? 'SEO-визиты без роботов по месяцам: факт и план 2027' : 'SEO-визиты по месяцам: факт и коридор плана 2027');
    const list = rows();
    const r = renderRange();
    renderKpis(list);
    renderChart(list, r);
    renderTable(list, r);
    renderMethod();
  }

  function updateUrl() {
    const params = new URLSearchParams();
    params.set('view', VIEW); params.set('tf_project', tf.project); params.set('tf_view', tf.view);
    const r = tf.data ? range() : null;
    if (r && !r.full) { params.set('tf_from', r.from); params.set('tf_to', r.to); }
    (window.DashboardUrl?.replace || history.replaceState.bind(history))(null, '', `${location.pathname}?${params.toString()}${location.hash}`);
  }

  async function ensure() {
    if (!tf.data && !tf.loading) {
      const params = new URLSearchParams(location.search);
      if (params.get('tf_project')) tf.project = params.get('tf_project');
      if (params.get('tf_view')) tf.view = params.get('tf_view');
      if (/^\d{4}-\d{2}$/.test(params.get('tf_from') || '')) tf.from = params.get('tf_from');
      if (/^\d{4}-\d{2}$/.test(params.get('tf_to') || '')) tf.to = params.get('tf_to');
      tf.loading = window.loadJSON('traffic-forecast-2027.json', { softFail: true })
        .then(async (d) => {
          if (!d || !d.projects) throw new Error('invalid');
          if (d.projects['skillbox-media']?.planMethod === 'seasonal-growth-v1') {
            tf.clean = await window.loadJSON('skillbox-media-clean-fact.json', { softFail: true }).catch(() => null);
          }
          tf.data = d;
          if (!d.projects[tf.project]) tf.project = 'skillbox-media';
        })
        .catch(() => { tf.failed = true; });
      render();
    }
    await tf.loading;
    render();
  }

  function setup() {
    $('#tf27-project')?.addEventListener('change', (e) => { tf.project = e.target.value; tf.view = 'total'; render(); updateUrl(); });
    $('#tf27-view')?.addEventListener('change', (e) => { tf.view = e.target.value; render(); updateUrl(); });
    $('#tf27-from')?.addEventListener('change', (e) => { tf.from = e.target.value; if (tf.to && tf.to < tf.from) tf.to = tf.from; render(); updateUrl(); });
    $('#tf27-to')?.addEventListener('change', (e) => { tf.to = e.target.value; render(); updateUrl(); });
    $('#tf27-reset')?.addEventListener('click', () => { tf.from = null; tf.to = null; render(); updateUrl(); });
    let lastWidth = window.innerWidth, timer;
    window.addEventListener('resize', () => {
      clearTimeout(timer);
      timer = setTimeout(() => { if (window.innerWidth !== lastWidth) { lastWidth = window.innerWidth; if (tf.data) render(); } }, 200);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup, { once: true }); else setup();
  window.ensureTrafficForecast2027 = ensure;
  window.updateTrafficForecastUrl = updateUrl;
})();
