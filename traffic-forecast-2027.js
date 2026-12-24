/* Прогноз SEO-трафика 2027: коридор «база — благоприятный» по месяцам для Skillbox Media (итог и редакции),
   блога Skillfactory и медиа Contented (весь хост, без глоссария, глоссарий).
   Данные — traffic-forecast-2027.json (статичный расчёт на срез, метод плана IV квартала 2026 во вкладке «Трафик»).
   Факт 2027 года подтягивается из data.json по мере ежедневного обновления, где срез есть в данных вкладки «Трафик». */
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

  // Факт из data.json (ежедневная вкладка «Трафик») по месяцам начиная с декабря 2026.
  // Срезы /glossary/ Skillfactory и Contented в data.json нет — для них факт 2027 пока не показывается.
  function liveFact(projectId, viewId) {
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
    const asOf = state.data.meta.asOf;
    const byMonth = new Map();
    p.dates.forEach((d, i) => {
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
    const base = all.map((_, i) => (i === iDec ? v.december.estimate : i > iDec ? list[i - iDec - 1].base : null));
    const fav = all.map((_, i) => (i === iDec ? v.december.estimate : i > iDec ? list[i - iDec - 1].favorable : null));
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
    renderLineChart($('#tf27-chart'), months.map((m) => `${m}-01`), series, {
      width: window.innerWidth < 640 ? 360 : 1200,
      band: { lower: series[1].values, upper: series[0].values },
      axisUnit: 'SEO-визиты в месяц',
      tickFormat: (d) => shortMonth(d.slice(0, 7)),
      periodFormat: (d) => monthLabel(d.slice(0, 7)),
      windows: plan.length ? [{ from: `${plan[0]}-01`, to: `${plan[plan.length - 1]}-01`, label: 'План 2027', className: 'tf27-window' }] : [],
      tooltipExtra: (i) => {
        const gi = a + i;
        if (gi <= iDec) return '';
        const row = list[gi - iDec - 1];
        const st = row.fact && row.fact.complete ? status(row.fact.sum, row.base, row.favorable) : null;
        return (row.prev ? `<br><span class="plan-sub">База к 2026: ${signedPct(row.base / row.prev - 1)}</span>` : '')
          + (st ? `<br><span class="tt-plan ${st.cls}">${esc(st.label)}</span>` : '');
      },
    });
    $('#tf27-chart-note').textContent = `${project().label} · ${current().label} · ${monthLabel(r.from)} — ${monthLabel(r.to)}. Факт — по ноябрь 2026, пунктир синим — оценка декабря 2026 по факту на ${formatDate(v.december.partialThrough)}. Зелёная полоса — коридор 2027 года между базой и благоприятным сценарием; серый пунктир — тот же месяц 2026 года.`;
  }

  const LABELS = ['Месяц', 'База', 'Благоприятный', 'Коридор', 'Тот же месяц 2026', 'База к 2026', 'Благоприятный к 2026', 'Факт 2027', 'Статус'];
  const tr = (cls, cells) => `<tr${cls ? ` class="${cls}"` : ''}>${cells.map((c, i) => `<td data-label="${LABELS[i]}">${c}</td>`).join('')}</tr>`;

  function renderTable(list, r) {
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
    status.textContent = '';
    $('#tf27-body').hidden = false;
    renderControls();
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
        .then((d) => { if (!d || !d.projects) throw new Error('invalid'); tf.data = d; if (!d.projects[tf.project]) tf.project = 'skillbox-media'; })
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
