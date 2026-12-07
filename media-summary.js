/* Ежемесячный отчёт Skillbox Media: источники не смешиваются. */
(function (global) {
  'use strict';
  let loaded=false, loading=false, data;
  const sections={all:'Всё Skillbox Media',code:'Код',design:'Дизайн',marketing:'Маркетинг',management:'Управление',education:'Образование',gamedev:'Геймдев',business:'Бизнес',money:'Деньги'};
  const fields=[['pages','Страниц'],['top1','В топ 1'],['top3','В топ 3'],['top5','В топ 5'],['top10','В топ 10'],['top50','В топ 50']];
  const metrika=[['visits','Визиты'],['users','Посетители'],['bounceRate','Отказы, %'],['pageDepth','Глубина просмотра'],['avgVisitDurationSeconds','Время на сайте, сек'],['robotVisits','Визиты роботов'],['robotPercentage','Роботность, %']];
  const search=[['impressions','Показы'],['clicks','Клики'],['ctr','CTR, %'],['position','Средняя позиция'],['clickPosition','Средняя позиция клика']];
  const fmt=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
  const format=value=>typeof value==='number' && Number.isFinite(value)?fmt.format(value):'—';
  function table(title,subtitle,columns,values) {
    const article=document.createElement('article');article.className='table-card ms-card';
    const h=document.createElement('h3');h.textContent=title;article.append(h);
    const p=document.createElement('p');p.className='ms-note';p.textContent=subtitle;article.append(p);
    const wrap=document.createElement('div');wrap.className='table-wrap';wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label',title+': горизонтальная прокрутка');
    const table=document.createElement('table'),head=document.createElement('thead'),hr=document.createElement('tr');
    columns.forEach(([,label])=>{const th=document.createElement('th');th.scope='col';th.textContent=label;hr.append(th);});head.append(hr);table.append(head);
    const body=document.createElement('tbody'),row=document.createElement('tr');columns.forEach(([key])=>{const td=document.createElement('td');td.textContent=format(values?.[key]);row.append(td);});body.append(row);table.append(body);wrap.append(table);article.append(wrap);return article;
  }
  function render(){
    if (!data) return;
    const root=document.getElementById('ms-results'),section=document.getElementById('ms-section').value,engine=document.getElementById('ms-engine').value,month=document.getElementById('ms-month').value;
    const row=data.rows.find(r=>r.month===month&&r.section===section&&r.search_engine===engine)||{};
    root.replaceChildren();
    const snap=row.keys_current;
    root.append(table('Keys.so: текущий срез','Москва · '+(snap?.observed_at?.slice(0,10)||'дата недоступна')+'. Это снимок на дату сбора, не итог ноября. Оценки по базе keys.so, позиции в выдаче и число страниц.',fields,snap?.values));
    const m=row.metrika;
    const metrikaStatus=m?.complete?'Без семплирования.':m?.sampled?'Метрика вернула семплированный ответ, поэтому значения не показаны.':'Данные недоступны или не подтверждены.';
    root.append(table('Яндекс Метрика: '+month,'Счётчик 45205785 · визиты по странице входа · последний значимый переход кросс-девайс · Europe/Moscow. '+metrikaStatus,metrika,m?.complete?m.values:null));
    const source=engine==='google'?row.search_console:row.webmaster;
    const title=(engine==='google'?'Google Search Console: ':'Яндекс Вебмастер: ')+month;
    const note=engine==='google'?'Веб-поиск · sc-domain:skillbox.ru · final · итог по страницам · America/Los_Angeles. Средняя позиция клика в GSC недоступна.':'Данные по группе запросов из штатной выгрузки Вебмастера. При отсутствии выгрузки значения не подменяются данными API сайта.';
    root.append(table(title,note,search,source?.complete?source.values:null));
  }
  async function ensure(){
    if(loaded){render();return;} if(loading)return; loading=true;
    const status=document.getElementById('ms-status');status.textContent='Загрузка данных...';
    try {data=await global.loadJSON('media-summary.json',{softFail:true});if(!data||!Array.isArray(data.rows)||!Array.isArray(data.meta?.months))throw Error('invalid');const months=document.getElementById('ms-month');months.replaceChildren();data.meta.months.slice().reverse().forEach(m=>months.add(new Option(m,m)));months.value=data.meta.full_month;loaded=true;status.textContent='';render();}
    catch(e){status.textContent='Не удалось загрузить отчёт. Попробуйте открыть вкладку ещё раз.';}
    finally{loading=false;}
  }
  function init(){const sel=document.getElementById('ms-section');if(!sel)return;Object.entries(sections).forEach(([v,t])=>sel.add(new Option(t,v)));sel.addEventListener('change',render);document.getElementById('ms-engine').addEventListener('change',render);document.getElementById('ms-month').addEventListener('change',render);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
  global.ensureMediaSummary=ensure;
})(window);
