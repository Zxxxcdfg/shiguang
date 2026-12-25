'use strict';
// One reading per local date. A missing entry is distinct from a measured zero.
const trendMetrics={
  energy:['摄入热量','kcal',0],protein:['蛋白质','g',1],carbs:['碳水化合物','g',2],
  fat:['脂肪','g',3],fiber:['膳食纤维','g',4],sodium:['钠','mg',5],
  minutes:['运动时长','分钟'],net:['运动净消耗','kcal']
};
function trendDays(end,span,metric){
  const nutrient=trendMetrics[metric][2],work=nutrient===undefined;
  const weight=readLocal('profile',null)?.weight;
  const days=Array.from({length:span*2},(_,i)=>({day:shiftDay(end,i+1-span*2),count:0,total:0}));
  const byDay=new Map(days.map(row=>[row.day,row]));
  for(const entry of readLocal(work?'work':'diary',[])){
    const row=byDay.get(entry.day);
    if(!row)continue;
    row.count++;
    // Preserve unknowns (e.g. a legacy workout without weight) for the entire day.
    if(!work)row.total+=entry.per[nutrient];
    else if(metric==='minutes')row.total+=entry.mins;
    else row.total+=burn(entry.weight||weight,entry.index,entry.mins).net;
  }
  for(const row of days)if(!row.count||!Number.isFinite(row.total))row.total=null;
  return days;
}
function trendStats(days){
  const known=days.filter(row=>row.total!==null);
  const sum=known.reduce((total,row)=>total+row.total,0);
  return {count:known.length,mean:known.length?sum/known.length:null};
}
function openTrends(){
  popup('饮食与运动趋势',`<section id="trends">
    <div class="trendControls">
      <select id="trendMetric" aria-label="趋势指标">${Object.entries(trendMetrics).map(([key,[name]])=>
        `<option value="${key}">${name}</option>`).join('')}</select>
      <div class="trendSpans" role="group" aria-label="统计周期">
        <button data-span="7" aria-pressed="true">7 天</button><button data-span="30" aria-pressed="false">30 天</button>
      </div>
    </div>
    <div class="trendDates">
      <button id="trendBack" aria-label="上一周期">${icon('arrow')}</button>
      <span id="trendRange"></span>
      <button id="trendForward" aria-label="下一周期">${icon('arrow')}</button>
    </div>
    <div class="trendCard" aria-live="polite"><div id="trendSummary"></div><div id="trendPrevious"></div></div>
    <div id="trendChart" role="group"></div>
    <button id="trendDetail" aria-live="polite"></button>
    <div class="trendFoot"><span id="trendNote"></span><button id="trendToday">回到今天</button></div>
  </section>`);
  const panel=$('trends');
  panel.dataset.end=selectedDay;
  $('trendMetric').onchange=drawTrends;
  panel.querySelectorAll('[data-span]').forEach(button=>button.onclick=()=>{
    for(const option of panel.querySelectorAll('[data-span]'))option.setAttribute('aria-pressed',option===button);
    drawTrends();
  });
  $('trendToday').onclick=()=>{panel.dataset.end='';panel.dataset.selected=today();drawTrends()};
  drawTrends();
}
function drawTrends(){
  const panel=$('trends');
  if(!panel)return;
  const span=+panel.querySelector('[aria-pressed=true][data-span]').dataset.span;
  const metric=$('trendMetric').value,[name,unit,nutrient]=trendMetrics[metric];
  const now=today(),end=panel.dataset.end||now,start=shiftDay(end,1-span);
  const days=trendDays(end,span,metric),current=days.slice(span);
  const stats=trendStats(current),prior=trendStats(days.slice(0,span));
  const value=n=>n.toFixed(unit==='g'?1:0)+' '+unit;
  const short=day=>+day.slice(5,7)+'月'+(+day.slice(8))+'日';
  const range=day=>day.replaceAll('-','/');
  const dayValue=row=>row.total!==null?value(row.total):row.count?'数据不全':'未记录';
  const changePeriod=delta=>{
    const next=shiftDay(end,delta);
    panel.dataset.end=next>=today()?'':next;
    drawTrends();
  };
  $('trendRange').textContent=range(start)+' – '+range(end).slice(start.slice(0,4)===end.slice(0,4)?5:0);
  $('trendBack').disabled=!validDay(shiftDay(end,-span));
  $('trendForward').disabled=end>=now;
  $('trendToday').hidden=end===now;
  $('trendBack').onclick=()=>changePeriod(-span);
  $('trendForward').onclick=()=>changePeriod(span);
  const incomplete=current.some(row=>row.count&&row.total===null);
  $('trendSummary').innerHTML=`<small>本期日均</small><strong>${stats.count?value(stats.mean):incomplete?'数据不全':'暂无记录'}</strong>
    <span>${incomplete?'可计算':'已记'} ${stats.count} 天</span>`;
  $('trendPrevious').innerHTML=`<small>上期日均</small><strong>${prior.count?value(prior.mean):'—'}</strong>
    <span>${prior.count?'已记 '+prior.count+' 天':'暂无可用记录'}</span>`;
  const chart=$('trendChart'),month=span===30;
  $('trendNote').textContent=incomplete?'日均已排除数据不全的日期。':!stats.count?'点选日期，查看明细或补记。':
    month?'颜色越深，数值越高。日均只算记录日。':'日均只算有记录的日期，漏记会影响结果。';
  chart.className=month?'trendMonth':'trendWeek';
  chart.setAttribute('aria-label',name+(month?'，颜色越深表示数值越高':'，柱高表示当日总量'));
  const max=Math.max(...current.map(row=>row.total||0));
  const weekday=day=>(new Date(day).getUTCDay()+6)%7;
  const headings=month?[...'一二三四五六日'].map(d=>`<small>${d}</small>`).join(''):'';
  chart.innerHTML=headings+current.map(({day,total},i)=>{
    const ratio=max&&total!==null?total/max:0;
    const label=day===now?'今':'一二三四五六日'[weekday(day)];
    const offset=month&&i===0?'grid-column:'+(weekday(day)+1):'';
    return `<button data-day="${day}" aria-label="${day} ${name} ${dayValue(current[i])}"
      class="${total===null?'trendMissing':''}" style="${offset};--level:${ratio}" ${!validDay(day)?'disabled':''}>
      ${month?'':`<i></i><small>${label}</small>`}<b>${+day.slice(-2)}</b></button>`;
  }).join('');
  const buttons=chart.querySelectorAll('button');
  function select(row){
    panel.dataset.selected=row.day;
    for(const button of buttons)button.setAttribute('aria-pressed',button.dataset.day===row.day);
    const count=row.count?' · '+row.count+(nutrient===undefined?' 次运动':' 餐'):'';
    const detail=$('trendDetail');
    detail.innerHTML=`<span><small>${short(row.day)}${count}</small><b>${dayValue(row)}</b></span>
      <span>${row.count?'查看明细':row.day===now?'去记录':'去补记'} ${icon('arrow')}</span>`;
    detail.onclick=()=>{
      closeModal();selectDay(row.day);
      document.querySelector('.journalActions').parentElement.scrollIntoView({block:'start'});
    };
  }
  buttons.forEach((button,i)=>button.onclick=()=>select(current[i]));
  select(current.find(row=>row.day===panel.dataset.selected)||current[span-1]);
}
