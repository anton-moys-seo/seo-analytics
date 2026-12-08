/* Ежемесячный отчёт Skillbox Media: источники не смешиваются. */
(function (global) {
  'use strict';
  let loaded = false, loading = false, data;
  const sections = {all:'Всё Skillbox Media',code:'Код',design:'Дизайн',marketing:'Маркетинг',management:'Управление',education:'Образование',gamedev:'Геймдев',business:'Бизнес',money:'Деньги'};
  const keysFields = [['pages','Страниц'],['top1','В топ 1'],['top3','В топ 3'],['top5','В топ 5'],['top10','В топ 10'],['top50','В топ 50']];
  const metrikaFields = [['visits','Визиты'],['users','Посетители'],['bounceRate','Отказы, %'],['pageDepth','Глубина просмотра'],['avgVisitDurationSeconds','Время на сайте, сек'],['robotVisits','Визиты роботов'],['robotPercentage','Роботность, %']];
  const searchFields = [['impressions','Показы'],['clicks','Клики'],['ctr','CTR, %'],['position','Средняя позиция'],['clickPosition','Средняя позиция клика']];
  const fmt = new Intl.NumberFormat('ru-RU', {maximumFractionDigits:2});
  const format = value => typeof value === 'number' && Number.isFinite(value) ? fmt.format(value) : '—';

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function makeTable(title, note, groups, rows, periodLabel = 'Месяц') {
    const article = element('article', undefined, 'table-card ms-card');
    article.append(element('h3', title), element('p', note, 'ms-note'));
    const wrap = element('div', undefined, 'table-wrap ms-report-wrap');
    wrap.tabIndex = 0;
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', title + ': таблица с горизонтальной прокруткой');
    const table = element('table', undefined, 'ms-report-table');
    table.setAttribute('aria-label', title);
    table.classList.toggle('ms-report-wide', groups.length > 1);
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
      const period = element('th', row.label); period.scope = 'row'; tr.append(period);
      groups.forEach((group, index) => group.fields.forEach(([key]) => {
        tr.append(element('td', format(row.values[index]?.[key])));
      }));
      body.append(tr);
    });
    table.append(body); wrap.append(table); article.append(wrap);
    return article;
  }
  function render() {
    if (!data) return;
    const root = document.getElementById('ms-results');
    const section = document.getElementById('ms-section').value;
    const engine = document.getElementById('ms-engine').value;
    const month = document.getElementById('ms-month').value;
    const relevant = data.rows.filter(row => row.section === section && row.search_engine === engine);
    const byMonth = new Map(relevant.map(row => [row.month, row]));
    const snapshot = relevant.map(row => row.keys_current).filter(item => item && item.values)
      .sort((a,b) => String(b.observed_at || '').localeCompare(String(a.observed_at || '')))[0];
    const searchName = engine === 'google' ? 'Google Search Console' : 'Яндекс Вебмастер';
    const columns = document.getElementById('ms-columns').value;
    const groups = [{id:'metrika',label:'Яндекс Метрика',fields:metrikaFields},{id:'search',label:searchName,fields:searchFields}]
      .filter(group => columns === 'all' || group.id === columns);
    const monthlyRows = data.meta.months.slice().reverse().map(m => {
      const row = byMonth.get(m), metrika = row?.metrika;
      const source = engine === 'google' ? row?.search_console : row?.webmaster;
      const values = {metrika: metrika?.complete && !metrika?.sampled ? metrika.values : null, search: source?.complete ? source.values : null};
      return {label: m, selected: m === month, values: groups.map(group => values[group.id])};
    });
    const report = makeTable('Месячный отчёт: ' + sections[section] + ', ' + (engine === 'google' ? 'Google' : 'Яндекс'),
      'Выбранный месяц выделен. Прочерк означает, что показатель недоступен или не подтверждён.', groups, monthlyRows);
    const method = element('details', undefined, 'plan-method ms-method');
    method.append(element('summary', 'Как собраны данные'),
      element('p', 'Метрика: счётчик 45205785, страница входа, последний значимый переход кросс-девайс, Europe/Moscow. Семплированные данные не показаны.'),
      element('p', engine === 'google' ? 'Search Console: финальные данные веб-поиска, итог по страницам, America/Los_Angeles. Средняя позиция клика недоступна.' : 'Вебмастер: итоги по группам запросов. Для заполнения нужна выгрузка из отчёта «Статистика по группам».'));
    report.append(method);
    root.replaceChildren(report);
    const date = snapshot?.observed_at?.slice(0,10) || 'дата недоступна';
    root.append(makeTable('Keys.so: текущий срез',
      'Москва. Снимок на дату сбора, не месячный итог; выбор месяца на него не влияет. Показатели по базе Keys.so.',
      [{label:'Keys.so',fields:keysFields}], [{label:date,values:[snapshot?.values]}], 'Дата среза'));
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
      data.meta.months.slice().reverse().forEach(m => months.add(new Option(m,m)));
      months.value = data.meta.full_month;
      loaded = true; status.textContent = ''; render();
    } catch (e) { status.textContent = 'Не удалось загрузить отчёт. Попробуйте открыть вкладку ещё раз.'; }
    finally { loading = false; }
  }
  function init() {
    const sel = document.getElementById('ms-section'); if (!sel) return;
    Object.entries(sections).forEach(([v,t]) => sel.add(new Option(t,v)));
    sel.addEventListener('change',render);
    document.getElementById('ms-engine').addEventListener('change',render);
    document.getElementById('ms-month').addEventListener('change',render);
    const columns = document.getElementById('ms-columns');
    if (global.matchMedia('(max-width: 640px)').matches) columns.value = 'search';
    columns.addEventListener('change',render);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init,{once:true}); else init();
  global.ensureMediaSummary = ensure;
})(window);
