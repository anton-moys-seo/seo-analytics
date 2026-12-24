/* Прогноз SEO-трафика 2027: коридор «база — благоприятный» по месяцам для Skillbox Media (итог и редакции),
   блога Skillfactory и медиа Contented (весь хост, без глоссария, глоссарий).
   Данные — traffic-forecast-2027.json (статичный расчёт на срез, метод плана IV квартала 2026 во вкладке «Трафик»).
   Факт 2027 года подтягивается из data.json по мере ежедневного обновления, где срез есть в данных вкладки «Трафик». */
(function () {
  'use strict';
  const VIEW = 'traffic-forecast-2027';
  const OTHER = 'Прочие страницы';
  const tf = { data: null, loading: null, failed: false, project: 'skillbox-media', view: 'total' };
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

  function renderChart(list) {
    const v = current();
    const months = [...v.fact.months, '2026-12', ...list.map((r) => r.month)];
    const dates = months.map((m) => `${m}-01`);
    const n = months.length, iDec = v.fact.months.length;
    const fact = months.map((m, i) => (i < iDec ? v.fact.values[i] : null));
    const live = liveFact(tf.project, tf.view);
    const decLive = live && live.get('2026-12');
    if (decLive && decLive.complete) fact[iDec] = decLive.sum;
    list.forEach((r, k) => { if (r.fact && r.fact.complete) fact[iDec + 1 + k] = r.fact.sum; });
    const est = months.map((_, i) => (i === iDec - 1 ? v.fact.values[iDec - 1] : i === iDec ? v.december.estimate : null));
    const base = months.map((_, i) => (i === iDec ? v.december.estimate : i > iDec ? list[i - iDec - 1].base : null));
    const fav = months.map((_, i) => (i === iDec ? v.december.estimate : i > iDec ? list[i - iDec - 1].favorable : null));
    const ly = months.map((m, i) => (i > iDec ? (list[i - iDec - 1].prev ?? null) : null));
    const series = [
      { name: 'Благоприятный', values: fav, className: 'line-plan-fav', swatch: 'fav', pointClass: 'point-fav' },
      { name: 'База', values: base, className: 'line-plan-base', swatch: 'base' },
      { name: 'Тот же месяц 2026', values: ly, className: 'line-tf27-ly', hideNull: true },
      { name: 'Оценка декабря 2026', values: est, className: 'line-tf27-est', hideNull: true },
      { name: 'Факт', values: fact, className: 'line-primary', hideNull: true },
    ];
    renderLineChart($('#tf27-chart'), dates, series, {
      width: window.innerWidth < 640 ? 360 : 1200,
      band: { lower: base, upper: fav },
      axisUnit: 'SEO-визиты в месяц',
      tickFormat: (d) => shortMonth(d.slice(0, 7)),
      periodFormat: (d) => monthLabel(d.slice(0, 7)),
      windows: [{ from: '2027-01-01', to: '2027-12-01', label: 'План 2027', className: 'tf27-window' }],
      tooltipExtra: (i) => {
        if (i <= iDec) return '';
        const r = list[i - iDec - 1];
        const st = r.fact && r.fact.complete ? status(r.fact.sum, r.base, r.favorable) : null;
        return (r.prev ? `<br><span class="plan-sub">База к 2026: ${signedPct(r.base / r.prev - 1)}</span>` : '')
          + (st ? `<br><span class="tt-plan ${st.cls}">${esc(st.label)}</span>` : '');
      },
    });
    $('#tf27-chart-note').textContent = `${project().label} · ${current().label}. Факт — январь 2025 — ноябрь 2026, пунктир синим — оценка декабря 2026 по факту на ${formatDate(v.december.partialThrough)}. Зелёная полоса — коридор 2027 года между базой и благоприятным сценарием; серый пунктир — тот же месяц 2026 года.`;
  }

  function renderTable(list) {
    const quarter = (k) => Math.floor(k / 3);
    let html = '';
    const sumRow = (label, part, cls) => {
      const b = part.reduce((a, r) => a + r.base, 0), u = part.reduce((a, r) => a + r.favorable, 0);
      const prevOk = part.every((r) => r.prev !== null); const p = prevOk ? part.reduce((a, r) => a + r.prev, 0) : null;
      const factOk = part.every((r) => r.fact && r.fact.complete); const f = factOk ? part.reduce((a, r) => a + r.fact.sum, 0) : null;
      return `<tr class="${cls}"><td>${esc(label)}</td><td>${formatInt(b)}</td><td>${formatInt(u)}</td><td>${signedPct(u / b - 1)}</td>`
        + `<td>${p === null ? '—' : formatInt(p)}</td><td>${p ? signedPct(b / p - 1) : '—'}</td><td>${p ? signedPct(u / p - 1) : '—'}</td>`
        + `<td>${f === null ? '—' : formatInt(f)}</td><td>${f === null ? '—' : badge(status(f, b, u))}</td></tr>`;
    };
    list.forEach((r, k) => {
      let factCell = '—', st = '<span class="plan-badge plan-future">Впереди</span>';
      if (r.fact && r.fact.complete) { factCell = formatInt(r.fact.sum); st = badge(status(r.fact.sum, r.base, r.favorable)); }
      else if (r.fact && r.fact.days) { factCell = `${formatInt(r.fact.sum)}<span class="plan-sub">по ${formatDate(r.fact.last)}, неполный</span>`; st = '<span class="plan-badge plan-future">Идёт</span>'; }
      else if (tf.project !== 'skillbox-media' && tf.view !== 'total') { st = '<span class="plan-badge plan-future" title="Факт /glossary/ пока не входит в ежедневное обновление">Впереди</span>'; }
      html += `<tr><td>${esc(monthLabel(r.month))}</td><td>${formatInt(r.base)}</td><td>${formatInt(r.favorable)}</td><td>${signedPct(r.favorable / r.base - 1)}</td>`
        + `<td>${r.prev === null ? '—' : formatInt(r.prev)}${r.prevEstimate ? '<span class="plan-sub">оценка, факт по ${formatDate(current().december.partialThrough)}</span>' : ''}</td><td>${r.prev ? signedPct(r.base / r.prev - 1) : '—'}</td><td>${r.prev ? signedPct(r.favorable / r.prev - 1) : '—'}</td>`
        + `<td>${factCell}</td><td>${st}</td></tr>`;
      if (k % 3 === 2) html += sumRow(`${['I', 'II', 'III', 'IV'][quarter(k)]} квартал 2027`, list.slice(k - 2, k + 1), 'tf27-quarter');
    });
    html += sumRow('Итого 2027', list, 'direction-total');
    $('#tf27-table').innerHTML = html;
    const agg = tf.view === 'total';
    $('#tf27-table-note').textContent = `${project().label} · ${current().label}. «Тот же месяц 2026» — факт Метрики того же определения. `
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
    renderKpis(list);
    renderChart(list);
    renderTable(list);
    renderMethod();
  }

  function updateUrl() {
    const params = new URLSearchParams();
    params.set('view', VIEW); params.set('tf_project', tf.project); params.set('tf_view', tf.view);
    (window.DashboardUrl?.replace || history.replaceState.bind(history))(null, '', `${location.pathname}?${params.toString()}${location.hash}`);
  }

  async function ensure() {
    if (!tf.data && !tf.loading) {
      const params = new URLSearchParams(location.search);
      if (params.get('tf_project')) tf.project = params.get('tf_project');
      if (params.get('tf_view')) tf.view = params.get('tf_view');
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
