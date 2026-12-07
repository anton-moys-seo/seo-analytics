/* LLM уже включён в SEO в Power BI; отдельный срез не подменяет план. */
(function (global) {
  'use strict';
  let data,loading=false;
  const q=id=>document.getElementById(id);
  function render(){
    if(!data)return;
    const project=data.projects[q('lc-project').value],channel=q('lc-channel').value,from=q('lc-from').value,to=q('lc-to').value;
    if(!project || !from || !to || from>to || from<project.dates[0] || to>project.dates[project.dates.length-1]) {q('lc-status').textContent='Выберите корректный период в пределах доступных дат.';q('lc-chart').replaceChildren();q('lc-kpis').replaceChildren();return;}
    q('lc-status').textContent='';
    const indices=rangeIndexes(project.dates,from,to),values=project[channel],total=indices.reduce((s,i)=>s+values[i],0),all=indices.reduce((s,i)=>s+project.combined[i],0),llm=indices.reduce((s,i)=>s+project.llm[i],0);
    q('lc-kpis').replaceChildren();
    for(const [label,value] of [['Выбранный канал',formatInt(total)],['LLM в SEO + LLM',formatInt(llm)],['Доля LLM',all?pctf.format(llm/all):'—']]){const div=document.createElement('span');div.className='mini-kpi';div.append(document.createTextNode(label+' '));const b=document.createElement('b');b.textContent=value;div.append(b);q('lc-kpis').append(div);}
    const labels={combined:'SEO + LLM',seoWithoutLlm:'SEO без LLM',llm:'LLM'};
    const chart=aggregateRange(project.dates,[{name:labels[channel],values,className:'line-primary'}],from,to,q('lc-grain').value);
    renderLineChart(q('lc-chart'),chart.dates,chart.series,{axisUnit:'Лиды'});
  }
  async function ensure(){
    if(data){render();return;} if(loading)return;loading=true;q('lc-status').textContent='Загрузка разбивки...';
    try{const x=await global.loadJSON('llm-leads.json',{softFail:true});if(x?.meta?.schema!=='llm-leads-v1'||!x.projects)throw Error('invalid');data=x;
      if(data.meta.refresh_note)q('lc-note').textContent='Данные Power BI с 1 июня 2026 года. '+data.meta.refresh_note+' План по отдельным каналам не разделён; SF и Contented пока недоступны в этом разрезе.';
      const p=data.projects.core,first=p.dates[0],last=p.dates[p.dates.length-1];for(const id of ['lc-from','lc-to']){q(id).min=first;q(id).max=last;}q('lc-from').value=first;q('lc-to').value=last;render();
    }catch(e){q('lc-status').textContent='Не удалось загрузить разбивку каналов. Откройте вкладку ещё раз.';}
    finally{loading=false;}
  }
  function init(){for(const id of ['lc-project','lc-channel','lc-grain','lc-from','lc-to'])q(id)?.addEventListener('change',render);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
  global.ensureLeadChannels=ensure;
})(window);
