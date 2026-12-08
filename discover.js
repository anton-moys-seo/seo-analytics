/*
 * Независимый интерфейс Google Discover, без сетевых вызовов.
 * Подключение: <link rel="stylesheet" href="discover.css">,
 * <script src="discover.js"></script>, затем
 * DiscoverUI.mount(document.querySelector('[data-discover]'), {loadJSON, name: 'discover.json'}).
 * mount возвращает {reload(), destroy()}; экземпляры независимы. loadJSON(name,
 * {softFail:true}) возвращает Promise с объектом; ошибки показываются локально.
 *
 * Контракт входа: schema_version: '1.0'; source: {service, property, type,
 * page_regex, data_state, start_date, end_date, timezone, devices, countries,
 * aggregation}; daily: [{date:'YYYY-MM-DD', clicks, impressions,
 * has_returned_data:boolean}]; page_daily: [{date, url, clicks, impressions}];
 * coverage: {days:[{date, page_rows, page_requests, pagination_exhausted,
 * page_sums:{clicks,impressions}, totals_match_page_sums:boolean|null}],
 * all_totals_match:boolean|null, completeness_guaranteed:boolean, note?:string};
 * generated_at_utc?:string. Это формат локального discover_gsc.py; ctr входа
 * игнорируется. Сборщик указывает timezone='America/Los_Angeles' и
 * data_state='final'; при отсутствии или несовпадении этих значений UI
 * показывает предупреждение и фактические метаданные. Метрики конечные
 * неотрицательные числа; даты в пределах source;
 * одна строка daily на день, одна строка page_daily на пару день/URL.
 * Отсутствующий день, has_returned_data:false и отсутствующая страница за день
 * считаются неизвестными, не нулями. Страницы без строк не перечисляются.
 */
(function (global) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  let nextChartId = 0;
  const num = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 0});
  const pct = new Intl.NumberFormat('ru-RU', {style:'percent', maximumFractionDigits: 2});
  const text = (node, value) => { node.textContent = value; };
  function day(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const d = new Date(s + 'T00:00:00Z');
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === s;
  }
  const metric = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;
  const matchValue = v => v === null || typeof v === 'boolean';
  function validate(data) {
    if (!data || data.schema_version !== '1.0' || !data.source || !Array.isArray(data.daily) || !Array.isArray(data.page_daily) || !data.coverage || !Array.isArray(data.coverage.days) || !matchValue(data.coverage.all_totals_match) || typeof data.coverage.completeness_guaranteed !== 'boolean') throw Error('Некорректный формат данных.');
    const s = data.source;
    if (!day(s.start_date) || !day(s.end_date) || s.start_date > s.end_date || s.type !== 'discover') throw Error('Некорректный период или тип отчёта.');
    const dates = new Set(), pairs = new Set(), coverage = new Set();
    const inRange = d => day(d) && d >= s.start_date && d <= s.end_date;
    for (const r of data.daily) {
      if (!r || !inRange(r.date) || dates.has(r.date) || typeof r.has_returned_data !== 'boolean' || (r.has_returned_data ? !metric(r.clicks) || !metric(r.impressions) : r.clicks !== null || r.impressions !== null)) throw Error('Некорректные дневные данные.');
      dates.add(r.date);
    }
    for (const r of data.page_daily) {
      const key = r && JSON.stringify([r.date,r.url]);
      if (!r || !inRange(r.date) || typeof r.url !== 'string' || !r.url || pairs.has(key) || !metric(r.clicks) || !metric(r.impressions)) throw Error('Некорректные данные страниц.');
      pairs.add(key);
    }
    for (const r of data.coverage.days) {
      if (!r || !inRange(r.date) || coverage.has(r.date) || !matchValue(r.totals_match_page_sums) || typeof r.pagination_exhausted !== 'boolean' || !Number.isSafeInteger(r.page_rows) || r.page_rows < 0 || !Number.isSafeInteger(r.page_requests) || r.page_requests < 0 || !r.page_sums || !metric(r.page_sums.clicks) || !metric(r.page_sums.impressions)) throw Error('Некорректные данные покрытия.');
      coverage.add(r.date);
    }
    return data;
  }
  function datesBetween(from,to) {
    const out=[]; let d=new Date(from+'T00:00:00Z');
    while (d.toISOString().slice(0,10) <= to) { out.push(d.toISOString().slice(0,10)); d.setUTCDate(d.getUTCDate()+1); }
    return out;
  }
  function bucket(date, granularity) {
    if (granularity === 'day') return date;
    if (granularity === 'month') return date.slice(0,7)+'-01';
    const d=new Date(date+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7); return d.toISOString().slice(0,10);
  }
  function safeURL(raw) {
    try { const u=new URL(raw); return (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password ? u.href : null; } catch (_) { return null; }
  }
  // Pure helpers shared by the UI and tests. Dates are filtered before tableRows.
  function tableRows(pageRows, page, search) {
    const pages=new Map(); pageRows.forEach(r=>{if(page && r.url!==page)return; if(!pages.has(r.url))pages.set(r.url,{clicks:0,impressions:0});const v=pages.get(r.url);v.clicks+=r.clicks;v.impressions+=r.impressions;});
    const query=(search || '').trim().toLocaleLowerCase('ru');
    return [...pages].filter(([url])=>url.toLocaleLowerCase('ru').includes(query)).sort((a,b)=>b[1].clicks-a[1].clicks || a[0].localeCompare(b[0]));
  }
  const editorialLabels={code:'Код',design:'Дизайн',marketing:'Маркетинг',management:'Управление',education:'Образование',gamedev:'Геймдев',business:'Бизнес',money:'Деньги',cinemusic:'Кино',music:'Музыка',photo:'Проектная фотография',growth:'Развитие',health:'Здоровье',edtech:'EdTech',corptrain:'Корпоративное обучение','skillbox-blog':'Блог Skillbox',glossary:'Глоссарий','topic/history':'Истории','topic/specials':'Спецпроекты',other:'Другие страницы'};
  const editorialPaths=Object.keys(editorialLabels).filter(key=>key!=='other').sort((a,b)=>b.length-a.length);
  function editorial(url) {
    try { const u=new URL(url); if(u.hostname.toLowerCase()!=='skillbox.ru')return 'other';const path=u.pathname.toLowerCase();return editorialPaths.find(key=>path==='/media/'+key || path.startsWith('/media/'+key+'/')) || 'other'; } catch (_) { return 'other'; }
  }
  function sortEntries(entries,key,ascending) {
    const value=v=>key==='ctr' ? (v.impressions ? v.clicks/v.impressions : null) : v[key];
    return entries.sort((a,b)=>{const x=value(a[1]),y=value(b[1]); if(x===null || y===null) return x===y ? a[0].localeCompare(b[0]) : x===null ? 1 : -1; return (ascending ? x-y : y-x) || a[0].localeCompare(b[0]);});
  }
  function paginate(entries, page, pageSize) {
    const size=pageSize === 'all' ? Math.max(entries.length,1) : Number(pageSize);
    if (!Number.isSafeInteger(size) || size < 1) throw new RangeError('Invalid page size');
    const pageCount=Math.max(1,Math.ceil(entries.length/size));
    const currentPage=Math.max(1,Math.min(Number.isSafeInteger(page) ? page : 1,pageCount));
    const start=(currentPage-1)*size, end=Math.min(start+size,entries.length);
    return {currentPage,pageCount,start,end,entries:entries.slice(start,end)};
  }
  function exportRows(entries, from, to) { return entries.map(([url,v])=>[url,v.clicks,v.impressions,v.impressions ? v.clicks/v.impressions : null,from,to]); }
  function csv(rows) {
    const cell=value=>{let s=value == null ? '' : (typeof value === 'number' && Number.isFinite(value) ? String(value).replace('.', ',') : String(value)); if(typeof value === 'string' && /^[\s\x00-\x1f]*[=+@\-\t\r]/.test(s)) s="'"+s; return '"'+s.replace(/"/g,'""')+'"';};
    return '\ufeff'+rows.map(row=>row.map(cell).join(';')).join('\r\n');
  }
  function mount(root, options) {
    if (!root || !options || typeof options.loadJSON !== 'function') throw new TypeError('Нужны контейнер и функция loadJSON.');
    const name=options.name || 'discover.json'; let data=null, disposed=false, request=0;
    root.innerHTML = '<header><h2>Google Discover</h2><p class="d-intro">Клики, показы и страницы по данным Search Console</p></header><div class="d-status" role="status" aria-live="polite"></div><div class="d-content" hidden><div class="d-panel d-controls"><label>С даты<input type="date" data-field="from"></label><label>По дату<input type="date" data-field="to"></label><label>Детализация<select data-field="granularity"><option value="day">По дням</option><option value="week">По неделям</option><option value="month">По месяцам</option></select></label><label>Страница<select data-field="page"><option value="">Все страницы</option></select></label></div><div class="d-kpis" aria-live="polite"><div class="d-kpi"><span>Клики</span><strong data-kpi="clicks"></strong></div><div class="d-kpi"><span>Показы</span><strong data-kpi="impressions"></strong></div><div class="d-kpi"><span>CTR</span><strong data-kpi="ctr"></strong></div></div><div class="d-panel"><h3>Динамика кликов</h3><p class="d-note" data-chart-note></p><svg class="d-chart" viewBox="0 0 800 240" role="img" aria-label="График кликов по выбранному периоду"></svg><p class="d-caption" data-chart-caption></p></div><div class="d-panel"><div class="d-table-head"><div><h3>Страницы</h3><p class="d-note">Сумма доступных строк за период; поиск применяется только к таблице.</p></div><label>Поиск по URL<input type="search" data-field="search" placeholder="Адрес страницы"></label></div><div class="d-table-wrap"><table><thead><tr><th scope="col">Страница</th><th scope="col">Клики</th><th scope="col">Показы</th><th scope="col">CTR</th></tr></thead><tbody></tbody></table></div><p class="d-note" data-table-note></p></div><details class="d-panel"><summary>Методика и ограничения</summary><p data-method></p><p>CTR = клики / показы; при нулевых показах не рассчитывается. Недели начинаются в понедельник, месяцы - с первого числа; крайние интервалы могут быть неполными. Период включительный. График и показатели используют итоговые дневные строки или строки выбранной страницы. Таблица суммирует только возвращённые строки страниц.</p><p>Отсутствующие дни и страницы не заменяются нулями. Итоги и точки с пропусками показывают только доступную часть данных. Google может не вернуть часть строк; совпадение сумм и исчерпанная пагинация не гарантируют полноту. Пустой ответ может означать отсутствие данных или порог отчётности.</p></details></div>';
    const q=s=>root.querySelector(s), field=n=>q('[data-field="'+n+'"]');
    const status=q('.d-status'), content=q('.d-content'), tbody=q('tbody');
    q('details').insertAdjacentHTML('beforebegin', '<section class="d-panel"><h3>Покрытие выгрузки</h3><p class="d-note" data-coverage-summary></p><p class="d-note" data-coverage-source></p><details><summary>Сверка по дням</summary><div class="d-table-wrap"><table><thead><tr><th scope="col">Дата</th><th scope="col">Строк страниц</th><th scope="col">Запросов страниц</th><th scope="col">Пагинация завершена</th><th scope="col">Клики страниц</th><th scope="col">Показы страниц</th><th scope="col">Сверка с итогом</th></tr></thead><tbody data-coverage-body></tbody></table></div></details></section>');
    let currentPage=1, tableEntries=[], sortKey='clicks', sortAscending=false;
    q('[data-table-note]').insertAdjacentHTML('beforebegin', '<div class="d-table-actions"><label>Строк на странице<select data-field="page-size"><option value="50">50</option><option value="100">100</option><option value="200">200</option><option value="all">Все</option></select></label><span class="d-note" data-all-warning role="status" aria-live="polite"></span><div class="d-export"><button type="button" data-action="csv">Скачать CSV</button><button type="button" data-action="xlsx">Скачать XLSX</button></div></div><nav class="d-pager" aria-label="Страницы таблицы"><button type="button" data-action="prev">Назад</button><span data-page-indicator aria-live="polite"></span><button type="button" data-action="next">Вперёд</button></nav><p class="d-note" data-export-status role="status" aria-live="polite"></p>');
    const controls=q('.d-controls');
    controls.insertAdjacentHTML('beforeend', '<label>Метрика графика<select data-field="metric"><option value="clicks">Клики</option><option value="impressions">Показы</option></select></label><label>Редакция по URL<select data-field="editorial"><option value="">Все редакции</option></select></label>');
    Object.entries(editorialLabels).forEach(([key,label])=>field('editorial').add(new Option(label,key)));
    q('.d-table-head').insertAdjacentHTML('beforeend','<label>Группировка<select data-field="group"><option value="pages">Страницы</option><option value="editorial">Редакции по URL</option></select></label>');
    const headers=tbody.closest('table').querySelectorAll('th');
    ['clicks','impressions','ctr'].forEach((key,i)=>{headers[i+1].innerHTML='<button type="button" class="d-sort" data-sort="'+key+'">'+['Клики','Показы','CTR'][i]+' <span aria-hidden="true">↕</span></button>'; headers[i+1].setAttribute('aria-sort','none');});
    const results=document.createElement('div'); results.className='d-results';
    while (controls.nextSibling) results.append(controls.nextSibling);
    content.append(results);
    const chart=q('svg'), chartPanel=chart.closest('.d-panel'), chartTitle=chartPanel.querySelector('h3'), chartId=++nextChartId;
    chartPanel.classList.add('d-chart-panel');
    chart.insertAdjacentHTML('beforebegin', '<div class="d-legend"><span class="d-legend-line"></span><span data-legend-label>Клики</span></div>');
    const chartWrap=document.createElement('div'); chartWrap.className='d-chart-wrap';
    chart.parentNode.insertBefore(chartWrap,chart); chartWrap.append(chart);
    chartWrap.insertAdjacentHTML('beforeend', '<div class="d-tooltip" role="tooltip" hidden></div>');
    chartWrap.insertAdjacentHTML('afterend', '<p class="d-hover" role="status" aria-live="polite"></p><p class="d-chart-instruction">Точки: ← → · Home / End · Esc. На телефоне коснитесь графика.</p>');
    q('.d-table-head .d-note').textContent += ' На узком экране таблицу можно прокручивать по горизонтали.';
    const coverageSummary=q('[data-coverage-body]').closest('details').querySelector('summary');
    coverageSummary.insertAdjacentHTML('afterend', '<p class="d-scroll-hint">На узком экране таблицу можно прокручивать по горизонтали.</p>');
    root.querySelectorAll('.d-table-wrap').forEach((wrap) => { wrap.tabIndex=0; wrap.setAttribute('role','region'); wrap.setAttribute('aria-label','Таблица: горизонтальная прокрутка'); });
    function render() {
      if (!data) return;
      const from=field('from').value, to=field('to').value, page=field('page').value;
      if (!day(from) || !day(to) || from > to || from < data.source.start_date || to > data.source.end_date) {
        results.hidden=true; text(status,'Укажите корректный период в пределах доступных дат.'); status.hidden=false; status.className='d-status d-warning'; return;
      }
      results.hidden=false;
      const days=datesBetween(from,to), daily=new Map(data.daily.map(r=>[r.date,r]));
      const section=field('editorial').value;
      const pageRows=data.page_daily.filter(r=>r.date>=from && r.date<=to && (!section || editorial(r.url)===section));
      const selected=new Map();
      pageRows.filter(r=>!page || r.url===page).forEach(r=>{const x=selected.get(r.date)||{clicks:0,impressions:0}; x.clicks+=r.clicks;x.impressions+=r.impressions;selected.set(r.date,x);});
      const covered=new Map(data.coverage.days.map(r=>[r.date,r]));
      const values=days.map(d=> { const r=(page || section) ? selected.get(d) : daily.get(d); return r && (page || section || r.has_returned_data) ? r : null; });
      const missing=values.filter(v=>!v).length, available=values.length-missing;
      const unmatched=days.filter(d=>covered.get(d)?.totals_match_page_sums === false).length;
      const unchecked=days.filter(d=>!covered.has(d) || covered.get(d).totals_match_page_sums === null).length;
      const warnings=[];
      if (data.source.timezone !== 'America/Los_Angeles' || data.source.data_state !== 'final') warnings.push('Метаданные не соответствуют контракту сборщика: ожидаются часовой пояс America/Los_Angeles и состояние final. Проверьте методику и источник данных.');
      if (!available) warnings.push('Нет доступных данных для выбранного периода и страницы.');
      else if (missing) warnings.push('Дней без данных: '+missing+'. Показана доступная часть.');
      if (unchecked) warnings.push('Дней без сверки сумм страниц: '+unchecked+'.');
      if (unmatched) warnings.push('Дней с расхождением сумм страниц: '+unmatched+'.');
      const incompletePagination=days.filter(d=>covered.has(d) && !covered.get(d).pagination_exhausted).length;
      if (incompletePagination) warnings.push('Дней с незавершённой пагинацией: '+incompletePagination+'.');
      const checked=days.length-unchecked;
      text(q('[data-coverage-summary]'),'За выбранный период: сверено '+checked+' из '+days.length+' дней; без сверки: '+unchecked+'; с расхождением: '+unmatched+'; пагинация не завершена: '+incompletePagination+'. Сверка относится ко всем страницам, независимо от фильтра страницы.');
      const c=data.coverage;
      const overall=c.all_totals_match === true ? 'суммы совпадают' : c.all_totals_match === false ? 'есть расхождения сумм' : 'сверка не завершена';
      text(q('[data-coverage-source]'),'Вся выгрузка: '+overall+'; полнота '+(c.completeness_guaranteed?'заявлена':'не гарантирована')+'.'+(data.generated_at_utc?' Выгрузка сформирована: '+data.generated_at_utc+'.':'')+(typeof c.note==='string' && c.note?' Примечание источника: '+c.note:''));
      const coverageBody=q('[data-coverage-body]'); coverageBody.replaceChildren();
      days.forEach(d=>{const r=covered.get(d), tr=document.createElement('tr'); const cells=r?[d,num.format(r.page_rows),num.format(r.page_requests),r.pagination_exhausted?'Да':'Нет',num.format(r.page_sums.clicks),num.format(r.page_sums.impressions),r.totals_match_page_sums === true?'Совпадает':r.totals_match_page_sums === false?'Расхождение':'Нет сверки']:[d,'—','—','—','—','—','Нет данных']; cells.forEach(v=>{const td=document.createElement('td');text(td,v);tr.append(td);});coverageBody.append(tr);});
      if (data.coverage.completeness_guaranteed !== true) warnings.push('Полнота данных Google не гарантирована.');
      text(status,warnings.join(' ')); status.hidden=!warnings.length; status.className='d-status d-warning';
      const clicks=values.reduce((s,r)=>s+(r?r.clicks:0),0), impressions=values.reduce((s,r)=>s+(r?r.impressions:0),0);
      text(q('[data-kpi="clicks"]'),available?num.format(clicks):'—'); text(q('[data-kpi="impressions"]'),available?num.format(impressions):'—'); text(q('[data-kpi="ctr"]'),available && impressions?pct.format(clicks/impressions):'—');
      const metricName=field('metric').value === 'impressions' ? 'impressions' : 'clicks';
      const metricLabel=metricName === 'clicks' ? 'кликов' : 'показов';
      text(chartTitle,'Динамика '+metricLabel); text(q('[data-legend-label]'),metricName === 'clicks' ? 'Клики' : 'Показы'); chart.setAttribute('aria-label','График '+metricLabel+' по выбранному периоду. Стрелки влево и вправо выбирают интервал.');
      const groups=new Map(); days.forEach((d,i)=>{const k=bucket(d,field('granularity').value); if(!groups.has(k)) groups.set(k,{sum:0,clicks:0,impressions:0,known:0,missing:0,from:d,to:d}); const g=groups.get(k); g.to=d; if(values[i]) {g.sum+=values[i][metricName];g.clicks+=values[i].clicks;g.impressions+=values[i].impressions;g.known++;} else g.missing++;});
      const points=[...groups].map(([date,g])=>({date,...g})); draw(points,metricLabel);
      text(q('[data-chart-note]'),page || section?'Строки страниц по выбранному фильтру. Дни без строк считаются неизвестными; полнота данных Google не гарантирована.':'Все страницы: дневные итоги источника.');
      text(q('[data-chart-caption]'),'На графике: сумма '+metricLabel+'. Неполные интервалы отмечены кружком; интервалы без данных разрывают линию. Доступные значения: '+available+' из '+days.length+' дней.');
      let entries=tableRows(pageRows,page,field('search').value);
      if(field('group').value==='editorial') { const sections=new Map(); entries.forEach(([url,v])=>{const label=editorialLabels[editorial(url)];const total=sections.get(label)||{clicks:0,impressions:0};total.clicks+=v.clicks;total.impressions+=v.impressions;sections.set(label,total);});entries=[...sections]; }
      entries=sortEntries(entries,sortKey,sortAscending);
      headers[0].textContent=field('group').value==='editorial'?'Редакция':'Страница';
      q('.d-table-head h3').textContent=field('group').value==='editorial'?'Редакции':'Страницы';
      ['clicks','impressions','ctr'].forEach((key,i)=>headers[i+1].setAttribute('aria-sort',key===sortKey?(sortAscending?'ascending':'descending'):'none'));
      tableEntries=entries;
      text(q('[data-all-warning]'),field('page-size').value === 'all' && entries.length > 200 ? 'Показ всех строк ('+num.format(entries.length)+') может замедлить работу страницы. Выберите меньший размер страницы, чтобы ускорить её.' : '');
      const pagination=paginate(entries,currentPage,field('page-size').value);
      const {pageCount,start,end}=pagination; currentPage=pagination.currentPage;
      tbody.replaceChildren(); pagination.entries.forEach(([url,v])=>{const tr=document.createElement('tr'), first=document.createElement('td'), href=safeURL(url); if(href){const a=document.createElement('a');a.href=href;a.target='_blank';a.rel='noopener noreferrer';text(a,url);first.append(a);}else text(first,url);tr.append(first);[num.format(v.clicks),num.format(v.impressions),v.impressions?pct.format(v.clicks/v.impressions):'—'].forEach(t=>{const td=document.createElement('td');text(td,t);tr.append(td);});tbody.append(tr);});
      text(q('[data-page-indicator]'),'Страница '+currentPage+' из '+pageCount+' · '+(entries.length?num.format(start+1)+'–'+num.format(end):'0')+' из '+num.format(entries.length));
      q('[data-action="prev"]').disabled=currentPage===1; q('[data-action="next"]').disabled=currentPage===pageCount;
      q('[data-action="csv"]').disabled=!entries.length; q('[data-action="xlsx"]').disabled=!entries.length || !global.DashboardXlsx;
      text(q('[data-table-note]'),entries.length?'Строк: '+num.format(entries.length)+'. Редакции определяются по пути URL, а не рубрикам CMS; данные по страницам могут быть неполными. Экспорт содержит все строки по текущим фильтрам.':'По выбранным условиям строк страниц нет.');
    }
    function draw(points, metricLabel) {
      const svg=chart; svg.replaceChildren();
      const W=Math.max(280,Math.round(chartWrap.getBoundingClientRect().width) || 800), H=W<600?310:340, left=72,right=24,top=52,bottom=42, innerW=W-left-right,innerH=H-top-bottom;
      svg.setAttribute('viewBox',`0 0 ${W} ${H}`); svg.setAttribute('tabindex','0');
      const raw=Math.max(1,...points.filter(p=>p.known).map(p=>p.sum)), targetStep=Math.max(1,raw/4), magnitude=Math.pow(10,Math.floor(Math.log10(targetStep))), step=[1,2,5,10].map(v=>v*magnitude).find(v=>v>=targetStep), max=Math.ceil(raw/step)*step;
      const x=i=>left+(points.length===1?innerW/2:i*innerW/(points.length-1)), y=v=>top+innerH-v/max*innerH;
      const compact=v=>v>=1000000 ? (v/1000000).toLocaleString('ru-RU',{maximumFractionDigits:1})+' млн' : v>=1000 ? (v/1000).toLocaleString('ru-RU',{maximumFractionDigits:1})+' тыс.' : num.format(v);
      function el(tag,attrs,t,parent=svg){const n=document.createElementNS(NS,tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));if(t!==undefined)text(n,t);parent.append(n);return n;}
      el('text',{class:'d-axis-label',x:left,y:15},metricLabel === 'кликов'?'Клики':'Показы');
      const defs=el('defs',{}), gradient=el('linearGradient',{id:'d-area-'+chartId,x1:'0',y1:'0',x2:'0',y2:'1'},undefined,defs);
      el('stop',{offset:'0','stop-color':'#3D3BFF','stop-opacity':'.22'},undefined,gradient);el('stop',{offset:'1','stop-color':'#3D3BFF','stop-opacity':'0'},undefined,gradient);
      for(let tick=0;tick<=Math.round(max/step);tick++){const v=tick*step, yy=y(v);el('line',{class:'d-grid-line',x1:left,y1:yy,x2:W-right,y2:yy});el('text',{class:'d-axis-label',x:left-12,y:yy+4,'text-anchor':'end'},compact(v));}
      el('line',{class:'d-axis-line',x1:left,y1:top,x2:left,y2:top+innerH});el('line',{class:'d-axis-line',x1:left,y1:top+innerH,x2:W-right,y2:top+innerH});
      const tickStep=Math.max(1,Math.ceil((points.length-1)/(W<700?4:8))), indexes=[];for(let i=0;i<points.length;i+=tickStep) indexes.push(i);
      if(indexes[indexes.length-1]!==points.length-1){if(indexes.length>1 && points.length-1-indexes[indexes.length-1]<tickStep*.65)indexes.pop();indexes.push(points.length-1);}
      indexes.forEach(i=>{el('line',{class:'d-axis-line',x1:x(i),y1:top+innerH,x2:x(i),y2:top+innerH+6});el('text',{class:'d-axis-label',x:x(i),y:H-20,'text-anchor':'middle'},points[i].date.slice(8,10)+'.'+points[i].date.slice(5,7));});
      let path='', run=[], area=''; const flush=()=>{if(run.length>1)area+='M'+run.map(i=>x(i)+','+y(points[i].sum)).join(' L')+' L'+x(run[run.length-1])+','+(top+innerH)+' L'+x(run[0])+','+(top+innerH)+' Z ';run=[];};
      points.forEach((p,i)=>{if(!p.known){flush();return;} path+=(run.length?' L':' M')+x(i)+','+y(p.sum);run.push(i);});flush();
      el('path',{d:area,fill:'url(#d-area-'+chartId+')'});el('path',{class:'d-line-primary',d:path});
      points.forEach((p,i)=>{if(p.known && (p.missing || (!points[i-1]?.known && !points[i+1]?.known)))el('circle',{class:p.missing?'d-partial-point':'d-point',cx:x(i),cy:y(p.sum),r:5});});
      const last=points.map(p=>p.known).lastIndexOf(true);if(last>=0 && !points[last].missing){el('circle',{class:'d-last-dot',cx:x(last),cy:y(points[last].sum),r:6});}
      const hoverLine=el('line',{class:'d-hover-line',x1:0,x2:0,y1:top,y2:top+innerH,visibility:'hidden'}), hoverPoint=el('circle',{class:'d-point',r:5,visibility:'hidden'});
      const overlay=el('rect',{x:left,y:top,width:innerW,height:innerH,fill:'transparent',class:'d-hit-area'}), hover=q('.d-hover'), tooltip=q('.d-tooltip');tooltip.hidden=true;
      let selected=points.length-1;
      const show=(i,event)=>{selected=i;const p=points[i], message=(p.from===p.to?p.from:p.from+' — '+p.to)+' · '+(p.known?'Клики: '+num.format(p.clicks)+' · Показы: '+num.format(p.impressions)+(p.missing?' · неполный интервал':''):'Нет данных');text(hover,message);text(tooltip,message);hoverLine.setAttribute('x1',x(i));hoverLine.setAttribute('x2',x(i));hoverLine.setAttribute('visibility','visible');hoverPoint.setAttribute('visibility',p.known?'visible':'hidden');if(p.known){hoverPoint.setAttribute('cx',x(i));hoverPoint.setAttribute('cy',y(p.sum));}tooltip.hidden=!event || event.pointerType==='touch';if(!tooltip.hidden){const rect=chartWrap.getBoundingClientRect();tooltip.style.left=Math.max(0,Math.min(rect.width-tooltip.offsetWidth,event.clientX-rect.left+16))+'px';tooltip.style.top=Math.max(0,event.clientY-rect.top-tooltip.offsetHeight-12)+'px';}};
      const pointer=e=>{const rect=svg.getBoundingClientRect(), pos=(e.clientX-rect.left)*W/rect.width;show(points.length===1?0:Math.max(0,Math.min(points.length-1,Math.round((pos-left)*(points.length-1)/innerW))),e);};
      overlay.addEventListener('pointermove',pointer);overlay.addEventListener('pointerdown',pointer);overlay.addEventListener('pointerleave',()=>{tooltip.hidden=true;hoverLine.setAttribute('visibility','hidden');hoverPoint.setAttribute('visibility','hidden');});
      svg.onfocus=()=>show(selected);svg.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End','Escape'].includes(e.key))return;e.preventDefault();if(e.key==='Escape'){tooltip.hidden=true;hoverLine.setAttribute('visibility','hidden');hoverPoint.setAttribute('visibility','hidden');return;}show(e.key==='Home'?0:e.key==='End'?points.length-1:Math.max(0,Math.min(points.length-1,selected+(e.key==='ArrowRight'?1:-1))));};
      const p=points[selected];text(hover,(p.from===p.to?p.from:p.from+' — '+p.to)+' · '+(p.known?(metricLabel === 'кликов'?'Клики: ':'Показы: ')+num.format(p.sum)+(p.missing?' · неполный интервал':''):'Нет данных'));
    }
    async function reload() {
      const id=++request; data=null;currentPage=1;tableEntries=[];content.hidden=true;status.hidden=false;status.className='d-status';text(status,'Загрузка данных...');
      try { const result=validate(await options.loadJSON(name,{softFail:true})); if(disposed || id!==request)return;data=result;
        const s=data.source; for(const f of [field('from'),field('to')]){f.min=s.start_date;f.max=s.end_date;}field('from').value=s.start_date;field('to').value=s.end_date;
        const select=field('page');select.replaceChildren(new Option('Все страницы',''));[...new Set(data.page_daily.map(r=>r.url))].sort().forEach(url=>select.add(new Option(url,url)));
        const metaValue=v=>typeof v==='string' && v.trim() ? v : 'не указано';
        text(q('[data-method]'),'Источник: '+[s.service,s.property,s.type,s.aggregation].filter(v=>typeof v==='string').join(' · ')+'. Часовой пояс входных данных: '+metaValue(s.timezone)+'; состояние данных: '+metaValue(s.data_state)+'. Период источника: '+s.start_date+' - '+s.end_date+'. Устройства: '+String(s.devices || 'не указано')+'; страны: '+String(s.countries || 'не указано')+'. Фильтр страниц: '+String(s.page_regex || 'не указан')+'. Сборщик discover_gsc.py запрашивает отдельные итоговые и постраничные данные за каждый день; завершение пагинации и сверка сумм не подтверждают полноту ответа Google. Отсутствие итоговой строки (has_returned_data=false) не означает подтверждённый ноль; сверка за такой день недоступна.');
        content.hidden=false;render();
      } catch (_) {if(disposed || id!==request)return;text(status,'Не удалось загрузить или прочитать данные Discover. Проверьте доступ и формат. ');const b=document.createElement('button');b.type='button';text(b,'Повторить');b.addEventListener('click',reload,{once:true});status.append(b);}
    }
    function download(kind) {
      if (!data || !tableEntries.length) return;
      const headers=[field('group').value==='editorial'?'Редакция':'URL','Клики','Показы','CTR (доля)','Период с (YYYY-MM-DD)','Период по (YYYY-MM-DD)'];
      const rows=exportRows(tableEntries,field('from').value,field('to').value);
      const message=q('[data-export-status]');
      try {
        let blob;
        if (kind === 'csv') {
          blob=new Blob([csv([headers,...rows])],{type:'text/csv;charset=utf-8'});
        } else {
          if (!global.DashboardXlsx) throw Error('XLSX unavailable');
          const bytes=global.DashboardXlsx.writeWorkbook([{name:'Страницы',rows:[headers,...rows],widths:[75,18,18,18,26,26],freezeRows:1,autoFilter:true}]);
          blob=new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
        }
        const url=URL.createObjectURL(blob), link=document.createElement('a'); link.href=url; link.download='google-discover_'+field('from').value+'_'+field('to').value+'.'+kind; document.body.append(link); link.click(); link.remove(); setTimeout(()=>URL.revokeObjectURL(url),30000);
        text(message,'Выгружено строк: '+num.format(rows.length)+'.');
      } catch (_) { text(message,'Не удалось сформировать файл.'); }
    }
    const onChange=event=>{if (!event.target.matches('[data-field]')) return; currentPage=1; text(q('[data-export-status]'),''); render();};
    const onClick=event=>{const sort=event.target.closest('[data-sort]'); if(sort && root.contains(sort)){const key=sort.dataset.sort;sortAscending=sortKey===key ? !sortAscending : false;sortKey=key;currentPage=1;render();return;} const button=event.target.closest('[data-action]'); if (!button || !root.contains(button)) return; const action=button.dataset.action;
      if (action === 'csv' || action === 'xlsx') {download(action); return;}
      if (action === 'prev' || action === 'next') {currentPage+=action === 'prev' ? -1 : 1; render(); if (button.disabled) {const indicator=q('[data-page-indicator]'); indicator.tabIndex=-1; indicator.focus();}}
    };
    const onResize=()=>{if(data && !content.hidden)render();};
    root.addEventListener('input',onChange);root.addEventListener('change',onChange);root.addEventListener('click',onClick);global.addEventListener('resize',onResize);reload();
    return {reload,destroy(){disposed=true;request++;root.removeEventListener('input',onChange);root.removeEventListener('change',onChange);root.removeEventListener('click',onClick);global.removeEventListener('resize',onResize);root.replaceChildren();}};
  }
  global.DiscoverUI={mount, tableRows, paginate, exportRows, csv};
})(window);
