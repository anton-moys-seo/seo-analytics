/* Ежемесячный отчёт Skillbox Media: источники не смешиваются. */
(function (global) {
  'use strict';
  let loaded = false, loading = false, data;
  let chartMetric = 'metrika:visits', chartCompare = true;
  const sections = {all:'Всё Skillbox Media',code:'Код',design:'Дизайн',marketing:'Маркетинг',management:'Управление',education:'Образование',gamedev:'Геймдев',business:'Бизнес',money:'Деньги'};
  const engines = {yandex:'Яндекс', google:'Google'};
  const keysFields = [['pages','Страниц'],['top1','В топ 1'],['top3','В топ 3'],['top5','В топ 5'],['top10','В топ 10'],['top50','В топ 50']];
  const metrikaFields = [['visits','Визиты'],['users','Посетители'],['bounceRate','Отказы, %'],['pageDepth','Глубина просмотра'],['avgVisitDurationSeconds','Время на сайте, сек'],['robotVisits','Визиты роботов'],['robotPercentage','Роботность, %']];
  const searchFields = [['impressions','Показы'],['clicks','Клики'],['ctr','CTR, %'],['position','Средняя позиция'],['clickPosition','Средняя позиция клика']];
  const chartGroups = [
    {id:'metrika', label:'Яндекс Метрика', fields:metrikaFields},
    {id:'search', label:'Search Console (только Google)', fields:searchFields.filter(([key]) => key !== 'clickPosition')},
    {id:'keys', label:'Keys.so', fields:keysFields},
  ];
  const monthShort = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
  const monthLong = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  const fmt = new Intl.NumberFormat('ru-RU', {maximumFractionDigits:2});
  const compact = new Intl.NumberFormat('ru-RU', {notation:'compact', maximumFractionDigits:1});
  const format = value => typeof value === 'number' && Number.isFinite(value) ? fmt.format(value) : '—';
  const monthLabel = m => monthLong[Number(m.slice(5,7)) - 1] + ' ' + m.slice(0,4);
  const monthTick = m => monthShort[Number(m.slice(5,7)) - 1] + (m.slice(5,7) === '01' ? ' ' + m.slice(2,4) : '');
  const esc = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[ch]));

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function makeTable(title, note, groups, rows, periodLabel = 'Месяц') {
    const article = element('article', undefined, 'table-card ms-card');
    article.append(element('h3', title));
    (Array.isArray(note) ? note : [note]).filter(Boolean).forEach(text => article.append(element('p', text, 'ms-note')));
    const wrap = element('div', undefined, 'table-wrap ms-report-wrap');
    wrap.tabIndex = 0;
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', title + ': таблица с горизонтальной прокруткой');
    const table = element('table', undefined, 'ms-report-table');
    table.setAttribute('aria-label', title);
    table.classList.toggle('ms-report-wide', groups.reduce((n, g) => n + g.fields.length, 0) > 7);
    const head = element('thead'), groupRow = element('tr'), headerRow = element('tr');
    const first = element('th', periodLabel);
    first.scope = 'col'; first.rowSpan = 2; groupRow.append(first);
    groups.forEach(group => {
      const th = element('th', group.label);
      th.scope = 'colgroup'; th.colSpan = group.fields.length; groupRow.append(th);
      group.fields.forEach(([, label]) => {
        const field = element('th', label); field.scope = 'col'; headerRow.append(field);
      });
    });
    head.append(groupRow, headerRow); table.append(head);
    const body = element('tbody');
    rows.forEach(row => {
      const tr = element('tr');
      if (row.selected) tr.className = 'ms-selected';
      if (row.current) tr.classList.add('ms-current');
      const period = element('th', row.label); period.scope = 'row'; tr.append(period);
      groups.forEach((group, index) => group.fields.forEach(([key]) => {
        const value = row.values[index]?.[key];
        const approx = row.approx?.[index]?.includes(key) && typeof value === 'number';
        const cell = element('td', (approx ? '≈ ' : '') + format(value));
        if (approx) cell.title = 'Оценка Метрики по выборке: уникальных посетителей нельзя сложить из частей месяца';
        tr.append(cell);
      }));
      body.append(tr);
    });
    table.append(body); wrap.append(table); article.append(wrap);
    return article;
  }

  // Значения одного показателя по месяцам для раздела и поисковой системы.
  // Проект отчёта: Skillbox Media (корневые rows) или дополнительный проект из data.projects.
  function currentProject() {
    const id = document.getElementById('ms-project')?.value || 'skillbox-media';
    const extra = id !== 'skillbox-media' ? data?.projects?.[id] : null;
    if (extra) return {id, label: extra.label, host: extra.host, counter: extra.counter, sections: extra.sections, rows: extra.rows, subdomain: true};
    return {id: 'skillbox-media', label: 'Skillbox Media', host: 'skillbox.ru/media', counter: 45205785, sections, rows: data.rows, subdomain: false};
  }
  const sectionLabel = section => currentProject().sections[section] || section;
  function rowsFor(section, engine) {
    return new Map(currentProject().rows.filter(row => row.section === section && row.search_engine === engine).map(row => [row.month, row]));
  }
  function fillSections() {
    const sel = document.getElementById('ms-section'), previous = sel.value;
    sel.replaceChildren();
    Object.entries(currentProject().sections).forEach(([v,t]) => sel.add(new Option(t,v)));
    sel.value = [...sel.options].some(o => o.value === previous) ? previous : 'all';
  }
  function metrikaValues(row) {
    const m = row?.metrika;
    return m?.complete && !m?.sampled ? m.values : null;
  }
  function searchValues(row, engine) {
    const source = engine === 'google' ? row?.search_console : row?.webmaster;
    return source?.complete ? source.values : null;
  }
  function keysValues(row) {
    return row?.keys_monthly?.values || null;
  }
  function seriesValue(row, engine, groupId, key) {
    const values = groupId === 'metrika' ? metrikaValues(row) : groupId === 'search' ? searchValues(row, engine) : keysValues(row);
    const value = values?.[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }

  function niceScale(min, max) {
    if (!(max > min)) { const pad = Math.abs(max) * 0.1 || 1; min -= pad; max += pad; }
    const rough = (max - min) / 5, magnitude = 10 ** Math.floor(Math.log10(rough)), n = rough / magnitude;
    const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * magnitude;
    return {min: Math.floor(min / step) * step, max: Math.ceil(max / step) * step, step};
  }

  function renderChart(host, months, series, label) {
    const tooltip = document.getElementById('tooltip');
    const all = series.flatMap(s => s.values).filter(v => v !== null);
    if (!all.length) {
      host.replaceChildren(element('div', 'Нет данных для выбранного показателя, раздела и поисковой системы. Пропуски не означают ноль.', 'empty'));
      return;
    }
    const width = Math.max(300, Math.round(host.getBoundingClientRect().width) || 1100);
    const height = width < 600 ? 280 : 320;
    const margin = {top: 28, right: 24, bottom: 40, left: 64};
    const innerW = width - margin.left - margin.right, innerH = height - margin.top - margin.bottom;
    const lo = Math.min(...all), hi = Math.max(...all);
    const scale = niceScale(lo >= 0 && lo < hi * 0.35 ? 0 : lo, hi);
    const x = i => margin.left + (months.length === 1 ? innerW / 2 : i * innerW / (months.length - 1));
    const y = v => margin.top + innerH - (v - scale.min) / (scale.max - scale.min) * innerH;
    const tick = v => Math.abs(scale.max) >= 10000 ? compact.format(v) : fmt.format(Math.round(v * 100) / 100);
    let svg = `<svg viewBox="0 0 ${width} ${height}" role="img" tabindex="0" aria-label="${esc(label)}. Стрелки влево и вправо выбирают месяц.">`;
    for (let v = scale.min; v <= scale.max + scale.step / 2; v += scale.step) {
      svg += `<line class="grid-line" x1="${margin.left}" y1="${y(v)}" x2="${width - margin.right}" y2="${y(v)}"></line>`;
      svg += `<text class="axis-label" x="${margin.left - 10}" y="${y(v) + 4}" text-anchor="end">${esc(tick(v))}</text>`;
    }
    svg += `<line class="axis-line" x1="${margin.left}" y1="${margin.top + innerH}" x2="${width - margin.right}" y2="${margin.top + innerH}"></line>`;
    const every = width < 600 ? 2 : 1;
    months.forEach((m, i) => {
      if (i % every && i !== months.length - 1) return;
      svg += `<text class="axis-label" x="${x(i)}" y="${height - 14}" text-anchor="middle">${esc(monthTick(m))}</text>`;
    });
    series.forEach(s => {
      let path = '', drawing = false;
      s.values.forEach((v, i) => {
        if (v === null) { drawing = false; return; }
        path += `${drawing ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)} `; drawing = true;
      });
      svg += `<path class="${s.className}" d="${path.trim()}"></path>`;
      s.values.forEach((v, i) => { if (v !== null) svg += `<circle class="${s.pointClass}" r="4" cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}"></circle>`; });
    });
    svg += `<line class="hover-line" x1="0" y1="${margin.top}" x2="0" y2="${margin.top + innerH}" visibility="hidden"></line>`;
    svg += `<rect class="hit-area" x="${margin.left - 12}" y="${margin.top}" width="${innerW + 24}" height="${innerH}"></rect></svg>`;
    host.innerHTML = svg + '<p class="chart-readout ms-readout" aria-live="polite"></p>';
    const root = host.querySelector('svg'), hover = root.querySelector('.hover-line'), hit = root.querySelector('.hit-area');
    const readout = host.querySelector('.ms-readout');
    let selected = months.length - 1;
    const text = i => series.map(s => `${s.name}: ${format(s.values[i])}`).join(' · ');
    const show = (i, event) => {
      selected = i;
      hover.setAttribute('x1', x(i)); hover.setAttribute('x2', x(i)); hover.setAttribute('visibility', 'visible');
      readout.textContent = `${monthLabel(months[i])} — ${text(i)}`;
      if (tooltip && event && event.pointerType !== 'touch') {
        tooltip.innerHTML = `<strong>${esc(monthLabel(months[i]))}</strong>` + series.map(s => `<br>${esc(s.name)}: ${esc(format(s.values[i]))}`).join('');
        tooltip.classList.add('visible');
        tooltip.style.left = Math.min(event.clientX + 14, window.innerWidth - 270) + 'px';
        tooltip.style.top = (event.clientY + 14) + 'px';
      }
    };
    const indexAt = event => {
      const box = root.getBoundingClientRect(), px = (event.clientX - box.left) * width / box.width;
      return Math.max(0, Math.min(months.length - 1, Math.round((px - margin.left) / (innerW / Math.max(1, months.length - 1)))));
    };
    readout.textContent = `${monthLabel(months[selected])} — ${text(selected)}`;
    hit.addEventListener('pointermove', event => show(indexAt(event), event));
    hit.addEventListener('pointerdown', event => show(indexAt(event), event));
    hit.addEventListener('pointerleave', () => { tooltip?.classList.remove('visible'); hover.setAttribute('visibility', 'hidden'); });
    root.addEventListener('keydown', event => {
      const step = {ArrowLeft: -1, ArrowRight: 1}[event.key];
      if (event.key === 'Home') selected = 0; else if (event.key === 'End') selected = months.length - 1;
      else if (step) selected = Math.max(0, Math.min(months.length - 1, selected + step)); else return;
      event.preventDefault(); show(selected);
    });
  }

  function chartCard(section, engine) {
    const article = element('article', undefined, 'chart-card ms-chart-card');
    const [groupId, key] = chartMetric.split(':');
    const group = chartGroups.find(g => g.id === groupId) || chartGroups[0];
    const field = group.fields.find(([k]) => k === key) || group.fields[0];
    const heading = element('div', undefined, 'card-heading ms-chart-heading');
    const copy = element('div');
    copy.append(element('h3', 'Динамика: ' + field[1]), element('p', sectionLabel(section) + ' · ' + group.label.replace(' (только Google)', '') + ' · по месяцам', 'ms-note'));
    heading.append(copy);
    const controls = element('div', undefined, 'controls-row chart-controls ms-chart-controls');
    const metricLabel = element('label', undefined, 'select-control project-control');
    metricLabel.append(element('span', 'Показатель на графике'));
    const select = document.createElement('select'); select.id = 'ms-metric';
    chartGroups.forEach(g => {
      const optgroup = document.createElement('optgroup'); optgroup.label = g.label;
      g.fields.forEach(([k, l]) => optgroup.append(new Option(l, g.id + ':' + k)));
      select.append(optgroup);
    });
    select.value = group.id + ':' + field[0];
    select.addEventListener('change', () => { chartMetric = select.value; render(); document.getElementById('ms-metric')?.focus(); });
    metricLabel.append(select);
    const compareLabel = element('label', undefined, 'ms-compare');
    const box = document.createElement('input'); box.type = 'checkbox'; box.id = 'ms-compare'; box.checked = chartCompare;
    box.addEventListener('change', () => { chartCompare = box.checked; render(); document.getElementById('ms-compare')?.focus(); });
    compareLabel.append(box, element('span', 'Сравнить Яндекс и Google'));
    controls.append(metricLabel, compareLabel);
    article.append(heading, controls);
    const months = data.meta.months.slice();
    const other = engine === 'google' ? 'yandex' : 'google';
    const list = [{engine, className:'line-primary', pointClass:'point-primary', legend:'seo'}];
    if (chartCompare) list.push({engine: other, className:'line-black', pointClass:'point-black', legend:'direct'});
    const series = list.map(item => {
      const byMonth = rowsFor(section, item.engine);
      return {...item, name: engines[item.engine], values: months.map(m => seriesValue(byMonth.get(m), item.engine, group.id, field[0]))};
    });
    const legend = element('div', undefined, 'legend');
    legend.setAttribute('aria-label', 'Легенда');
    series.forEach(s => { const span = element('span'); span.append(element('i', undefined, 'legend-line ' + s.legend), document.createTextNode(s.name)); legend.append(span); });
    heading.append(legend);
    const notes = [];
    if (group.id === 'search') notes.push('Помесячные показатели выдачи есть только у Google Search Console. Вебмастер по API отдаёт лишь последние 14 дней, поэтому линии Яндекса здесь нет.');
    const project = currentProject();
    if (group.id === 'keys') notes.push(section !== 'all' ? 'Для разделов Keys.so не хранит историю: точки появятся по мере ежемесячных снимков. Помесячная динамика — в разделе «' + project.sections.all + '».'
      : project.subdomain ? 'Помесячная история Keys.so по поддомену ' + project.host + '.' : 'Keys.so хранит помесячную историю только по домену: линии показывают весь skillbox.ru (на Media приходится 95–98% ключей).');
    if (field[0] === 'position') notes.push('Чем меньше позиция, тем лучше.');
    if (field[0] === 'users') notes.push('Посетители за семплированный месяц — оценка Метрики по выборке.');
    notes.forEach(n => article.append(element('p', n, 'ms-note')));
    const host = element('div', undefined, 'chart ms-chart');
    host.id = 'ms-chart';
    host.setAttribute('aria-label', 'Динамика показателя «' + field[1] + '» по месяцам');
    article.append(host);
    return {article, draw: () => renderChart(host, months, series, 'График: ' + field[1] + ', ' + sectionLabel(section))};
  }

  function render() {
    if (!data) return;
    document.getElementById('tooltip')?.classList.remove('visible');
    const root = document.getElementById('ms-results');
    const section = document.getElementById('ms-section').value;
    const engine = document.getElementById('ms-engine').value;
    const month = document.getElementById('ms-month').value;
    const project = currentProject();
    const byMonth = rowsFor(section, engine);
    const snapshot = [...byMonth.values()].map(row => row.keys_current).filter(item => item && item.values)
      .sort((a,b) => String(b.observed_at || '').localeCompare(String(a.observed_at || '')))[0];
    let columns = document.getElementById('ms-columns').value;
    // Вебмастер не отдаёт помесячную историю: для Яндекса показатели берутся из Метрики.
    if (engine === 'yandex' && columns === 'search') columns = 'metrika';
    const groups = [{id:'metrika',label:'Яндекс Метрика',fields:metrikaFields},{id:'search',label:'Google Search Console',fields:searchFields}]
      .filter(group => !(engine === 'yandex' && group.id === 'search'))
      .filter(group => columns === 'all' || group.id === columns);
    const monthlyRows = data.meta.months.slice().reverse().map(m => {
      const row = byMonth.get(m);
      const values = {metrika: metrikaValues(row), search: searchValues(row, engine)};
      return {label: monthLabel(m), selected: m === month, values: groups.map(group => values[group.id]),
        approx: groups.map(group => group.id === 'metrika' && row?.metrika?.users_sampled ? ['users'] : [])};
    });
    const notes = ['Выбранный месяц выделен. Прочерк означает, что показатель недоступен или не подтверждён.'];
    if (engine === 'yandex') notes.push('Яндекс Вебмастер по API отдаёт статистику страниц только за последние 14 дней, помесячной истории в нём нет. Поэтому по Яндексу показаны данные Яндекс Метрики: визиты из поиска Яндекса на страницы раздела.');
    const chart = chartCard(section, engine);
    const report = makeTable('Месячный отчёт: ' + project.label + (section === 'all' ? '' : ' · ' + sectionLabel(section)) + ', ' + engines[engine], notes, groups, monthlyRows);
    const method = element('details', undefined, 'plan-method ms-method');
    method.append(element('summary', 'Как собраны данные'),
      element('p', 'Метрика: счётчик ' + project.counter + ', страница входа содержит ' + project.host + ' и путь раздела, поисковая система по последнему значимому переходу (кросс-девайс), Europe/Moscow, accuracy=full. Если Метрика семплирует месяц целиком, он собирается из несемплированных частей: визиты и визиты роботов складываются, отказы, глубина и время взвешиваются по визитам. Посетителей нельзя сложить из частей, поэтому для таких месяцев это оценка Метрики по выборке (помечено «≈»).'),
      element('p', engine === 'google' ? 'Search Console: финальные данные веб-поиска, итог по страницам, America/Los_Angeles. Средняя позиция клика недоступна.' : 'Вебмастер: API query-analytics хранит только скользящее окно в 14 дней, поэтому помесячные показы, клики и позиции Яндекса недоступны.'));
    report.append(method);
    root.replaceChildren(chart.article, report);
    // Keys.so: помесячная история и текущий срез.
    const observed = snapshot?.observed_at;
    const date = observed ? observed.slice(8,10) + '.' + observed.slice(5,7) + '.' + observed.slice(0,4) : 'дата недоступна';
    const keysRows = [{label: 'Срез ' + date, current: true, values: [snapshot?.values]}]
      .concat(data.meta.months.slice().reverse().map(m => ({label: monthLabel(m), selected: m === month, values: [keysValues(byMonth.get(m))]})));
    const keysNotes = [(engine === 'google' ? 'База Keys.so: Google, Москва.' : 'База Keys.so: Яндекс, Москва.') + ' Период тот же, что в таблице выше.',
      section !== 'all'
        ? 'Для разделов Keys.so хранит только текущий срез (первая строка), поэтому прошлые месяцы пусты. С декабря 2026 срез сохраняется ежемесячно, и таблица будет заполняться. Помесячная динамика — в разделе «' + project.sections.all + '».'
        : project.subdomain ? 'Помесячные значения — история Keys.so по поддомену ' + project.host + '. Первая строка — текущий срез.'
        : 'Помесячные значения — история Keys.so по домену skillbox.ru целиком: для папок Keys.so историю не хранит. На /media/ приходится 95–98% ключей домена. Первая строка — текущий срез только по /media/.'];
    root.append(makeTable('Keys.so по месяцам', keysNotes, [{label:'Keys.so',fields:keysFields}], keysRows, 'Месяц'));
    chart.draw();
  }
  async function ensure() {
    if (loaded) { render(); return; }
    if (loading) return;
    loading = true;
    const status = document.getElementById('ms-status'); status.textContent = 'Загрузка данных...';
    try {
      data = await global.loadJSON('media-summary.json', {softFail:true});
      if (!data || !Array.isArray(data.rows) || !Array.isArray(data.meta?.months)) throw Error('invalid');
      const months = document.getElementById('ms-month'); months.replaceChildren();
      data.meta.months.slice().reverse().forEach(m => months.add(new Option(monthLabel(m),m)));
      months.value = data.meta.full_month;
      const projectSelect = document.getElementById('ms-project');
      if (projectSelect) [...projectSelect.options].forEach(o => { o.disabled = o.value !== 'skillbox-media' && !data.projects?.[o.value]; });
      fillSections();
      loaded = true; status.textContent = ''; render();
    } catch (e) { status.textContent = 'Не удалось загрузить отчёт. Попробуйте открыть вкладку ещё раз.'; }
    finally { loading = false; }
  }
  function init() {
    const sel = document.getElementById('ms-section'); if (!sel) return;
    Object.entries(sections).forEach(([v,t]) => sel.add(new Option(t,v)));
    sel.addEventListener('change',render);
    document.getElementById('ms-project')?.addEventListener('change', () => { if (!data) return; fillSections(); render(); });
    document.getElementById('ms-engine').addEventListener('change',render);
    document.getElementById('ms-month').addEventListener('change',render);
    const columns = document.getElementById('ms-columns');
    if (global.matchMedia('(max-width: 640px)').matches) columns.value = 'search';
    columns.addEventListener('change',render);
    let resizeTimer, lastWidth = global.innerWidth;
    global.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (global.innerWidth === lastWidth) return;
        lastWidth = global.innerWidth;
        if (loaded && document.getElementById('ms-chart')?.offsetParent) render();
      }, 200);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init,{once:true}); else init();
  global.ensureMediaSummary = ensure;
})(window);
