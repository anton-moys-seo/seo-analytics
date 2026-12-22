/* LLM уже включён в SEO в Power BI; отдельный срез не подменяет план. */
(function (global) {
  'use strict';
  let data,loading=false;
  const q=id=>document.getElementById(id);
  const isCount=value=>Number.isSafeInteger(value)&&value>=0;
  const projectSources=new WeakMap();
  function sourcesFor(project){
    if(projectSources.has(project))return projectSources.get(project);
    const sources=project.llmSources;
    const valid=Array.isArray(sources)&&sources.length&&sources.every(source=>
      typeof source?.name==='string'&&source.name.trim()&&Array.isArray(source.values)&&source.values.length===project.dates.length)&&
      new Set(sources.map(source=>source.name)).size===sources.length&&project.dates.every((_,i)=>{
        const values=sources.map(source=>source.values[i]);
        return values.every(value=>value===null)||values.every(isCount)&&values.reduce((sum,value)=>sum+value,0)===project.llm[i];
      });
    const result=valid?sources:[];
    projectSources.set(project,result);
    return result;
  }
  function renderSources(project,indices,from,to,llm){
    const section=q('lc-sources'),details=q('lc-sources-data'),note=q('lc-sources-note');
    const sources=sourcesFor(project),covered=indices.filter(i=>sources.length&&sources[0].values[i]!==null);
    section.hidden=false;
    details.hidden=!covered.length;
    if(!covered.length){
      note.textContent='За выбранный период нет данных по отдельным нейросетям. Общий объём лидов LLM показан выше.';
      return;
    }
    const total=covered.reduce((sum,i)=>sum+project.llm[i],0),partial=covered.length!==indices.length;
    note.textContent=partial
      ? `Данные по источникам есть за ${formatInt(covered.length)} из ${formatInt(indices.length)} дней, за эти дни учтено ${formatInt(total)} из ${formatInt(llm)} лидов LLM. Доли посчитаны по учтённым лидам.`
      : 'Доля рассчитана от всех лидов LLM за выбранный период, включая лиды без определённой нейросети.';
    if(data.meta.llmSourcesRefresh)note.textContent+=' Нейросеть определяем по метке источника перехода (utm_source).';
    const rows=sources.map(source=>({source,total:covered.reduce((sum,i)=>sum+source.values[i],0)}))
      .sort((a,b)=>b.total-a.total||a.source.name.localeCompare(b.source.name,'ru'));
    const select=q('lc-source-select'),selected=select.value;
    const body=q('lc-sources-rows');
    body.replaceChildren(...rows.map(row=>{
      const tr=document.createElement('tr');
      for(const [index,value] of [row.source.name,formatInt(row.total),total?pctf2.format(row.total/total):'—'].entries()){
        const cell=document.createElement(index?'td':'th');
        if(!index)cell.scope='row';
        cell.textContent=value;tr.append(cell);
      }
      return tr;
    }));
    if(rows.length!==select.options.length||rows.some((row,i)=>row.source.name!==select.options[i].value)){
      select.replaceChildren(...rows.map(({source})=>new Option(source.name,source.name)));
      if(rows.some(({source})=>source.name===selected))select.value=selected;
    }
    const source=(rows.find(row=>row.source.name===select.value)||rows[0]).source;
    const chart=aggregateRange(project.dates,[{...source,className:'line-primary',requireComplete:true}],from,to,q('lc-grain').value);
    renderLineChart(q('lc-sources-chart'),chart.dates,chart.series,{axisUnit:'Лиды'});
  }
  function render(){
    if(!data)return;
    const project=data.projects[q('lc-project').value],channel=q('lc-channel').value,from=q('lc-from').value,to=q('lc-to').value;
    if(!project || !from || !to || from>to || from<project.dates[0] || to>project.dates[project.dates.length-1]) {q('lc-status').textContent='Выберите корректный период в пределах доступных дат.';q('lc-chart').replaceChildren();q('lc-kpis').replaceChildren();q('lc-sources').hidden=true;return;}
    q('lc-status').textContent='';
    const indices=rangeIndexes(project.dates,from,to),values=project[channel],total=indices.reduce((s,i)=>s+values[i],0),all=indices.reduce((s,i)=>s+project.combined[i],0),llm=indices.reduce((s,i)=>s+project.llm[i],0);
    q('lc-kpis').replaceChildren();
    for(const [label,value] of [['Выбранный канал',formatInt(total)],['LLM в SEO + LLM',formatInt(llm)],['Доля LLM',all?pctf.format(llm/all):'—']]){const div=document.createElement('span');div.className='mini-kpi';div.append(document.createTextNode(label+' '));const b=document.createElement('b');b.textContent=value;div.append(b);q('lc-kpis').append(div);}
    const labels={combined:'SEO + LLM',seoWithoutLlm:'SEO без LLM',llm:'LLM'};
    const chart=aggregateRange(project.dates,[{name:labels[channel],values,className:'line-primary'}],from,to,q('lc-grain').value);
    renderLineChart(q('lc-chart'),chart.dates,chart.series,{axisUnit:'Лиды'});
    renderSources(project,indices,from,to,llm);
  }
  async function ensure(){
    if(data){render();return;} if(loading)return;loading=true;q('lc-status').textContent='Загрузка разбивки...';
    try{const x=await global.loadJSON('llm-leads.json',{softFail:true});if(x?.meta?.schema!=='llm-leads-v1'||!x.projects)throw Error('invalid');data=x;
      if(data.meta.refresh_note)q('lc-note').textContent='Данные Power BI с 1 июня 2026 года. '+data.meta.refresh_note+' План по отдельным каналам не разделён; SF и Contented пока недоступны в этом разрезе.';
      const p=data.projects.core,first=p.dates[0],last=p.dates[p.dates.length-1];for(const id of ['lc-from','lc-to']){q(id).min=first;q(id).max=last;}q('lc-from').value=first;q('lc-to').value=last;if(pending)applyPeriod(pending.from,pending.to);render();
    }catch(e){q('lc-status').textContent='Не удалось загрузить разбивку каналов. Откройте вкладку ещё раз.';}
    finally{loading=false;}
  }
  function init(){
    for(const id of ['lc-project','lc-channel','lc-grain','lc-from','lc-to','lc-source-select'])q(id)?.addEventListener('change',render);
    window.addEventListener('resize',()=>{if(!q('leads').hidden)render();});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
  global.ensureLeadChannels=ensure;
  // Период с верхнего графика «План и факт»: приводим к доступным датам разбивки.
  let pending=null;
  function applyPeriod(from,to){
    const p=data.projects.core,first=p.dates[0],last=p.dates[p.dates.length-1];
    const clamp=v=>v<first?first:v>last?last:v;
    let a=clamp(from),b=clamp(to);if(a>b)[a,b]=[b,a];
    q('lc-from').value=a;q('lc-to').value=b;
  }
  global.setLeadChannelsPeriod=function(from,to){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(from||'')||!/^\d{4}-\d{2}-\d{2}$/.test(to||''))return;
    pending={from,to};
    if(data){applyPeriod(from,to);render();}
  };
})(window);
