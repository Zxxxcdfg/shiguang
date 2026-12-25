'use strict';
// Packaged in the Android app only. The native command handler accepts the asset origin.
window.MealReminders=(()=>{
  const names=['早餐','午餐','午后休息','晚餐'];
  const ranges=[[450,540],[690,750],[870,930],[1050,1140]];
  const colors=['#b36821','#b64e2a','#416d59','#605a93'];
  const marks=[
    'M3 18h18M6 15a6 6 0 0 1 12 0M12 3v2M3 7l2 2m14 0 2-2M8 21h8',
    'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0',
    'M3 9h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zM17 10h1a3 3 0 1 1 0 6h-1M8 3v2m4-2v2',
    'M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11M17 3v6m-3-3h6'
  ];
  const call=(op,data={})=>prompt('shiguang:reminder',JSON.stringify({op,...data}));
  const read=()=>JSON.parse(call('state'));
  const clock=m=>[Math.floor(m/60),m%60].map(v=>String(v).padStart(2,'0')).join(':');
  const minutes=v=>{const [h,m]=v.split(':');return Number(h)*60+Number(m)};
  const time=(label,m)=>`<input aria-label="${label}" type="time" required value="${clock(m)}">`;
  const toggle=(label,on)=>`<input class="rmSwitch" type="checkbox" aria-label="${label}" ${on?'checked':''}>`;
  const feedback=()=>call('feedback');
  const defaults=()=>({slots:ranges.map(([start,end])=>({on:false,start,end})),days:127,
    quietFrom:1320,quietTo:420,coffee:false});
  function addEntry(list){
    paths.bell='M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3zM9 20q3 3 6 0M12 2v1';
    const button=document.createElement('button');
    button.innerHTML=icon('bell')+'<span>温馨提醒<small>用餐与午后休息</small></span>'+icon('arrow');
    button.onclick=settings;
    list.prepend(button);
  }
  function settings(){
    const state=read(),cfg=state.config.slots?state.config:defaults();
    const tones=['全部','温柔','俏皮','简短'];
    cfg.tone=cfg.tone||tones[0];
    let selected=Math.max(0,cfg.slots.findIndex(s=>s.on));
    popup('温馨提醒',`<form id="rmForm">
      <section id="rmSample"><div class="between"><span id="rmName"></span>
        <button id="rmAnother" type="button">${icon('rotate')}换一句</button></div>
        <p id="rmLine" aria-live="polite"></p></section>
      <div id="rmTone" role="group" aria-label="提醒语气">${tones.map(t=>
        `<button type="button" aria-pressed="${cfg.tone===t}">${t}</button>`).join('')}</div>
      <div id="rmSlots">${cfg.slots.map((slot,i)=>`<section class="rmSlot" style="--tint:${colors[i]}">
        <div class="rmMain"><button type="button" class="rmRange" aria-expanded="false">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${marks[i]}"/></svg>
          <span>${names[i]}<small></small></span>${icon('arrow')}</button>${toggle(names[i]+'提醒',slot.on)}</div>
        <div class="rmDetail" hidden>
          <div class="rmTimes">${time(names[i]+'开始',slot.start)}<span>至</span>${time(names[i]+'结束',slot.end)}</div>
          ${i===2?`<label class="rmCoffee">加入咖啡文案${toggle('加入咖啡文案',cfg.coffee)}</label>`:''}
          <button class="rmSkip" type="button" ${slot.on?'':'hidden'}>今天跳过</button>
        </div></section>`).join('')}</div>
      <details id="rmMore"><summary>重复与免打扰 <span id="rmWhen"></span></summary>
        <div id="rmDays">${Array.from('一二三四五六日',(d,i)=>`<button type="button" aria-label="周${d}" aria-pressed="${!!(cfg.days&(1<<i))}">${d}</button>`).join('')}</div>
        <label class="rmQuiet">免打扰${toggle('免打扰',cfg.quietFrom!==cfg.quietTo)}</label>
        <div id="rmQuietTimes" class="rmTimes">${time('免打扰开始',cfg.quietFrom===cfg.quietTo?1320:cfg.quietFrom)}<span>至</span>${time('免打扰结束',cfg.quietFrom===cfg.quietTo?420:cfg.quietTo)}</div>
      </details>
      <div id="rmBlocked" hidden>通知未开启<button id="rmSystem" type="button">系统设置 ${icon('arrow')}</button></div>
      <div class="rmBar"><p id="rmHint" role="status">每个时段随机提醒一次，过时不补发</p>
        <button type="submit" class="rmSave">保存提醒</button></div>
    </form>`);
    const form=$('rmForm'),hint=$('rmHint');
    const days=[...$('rmDays').children],quiet=form.querySelector('.rmQuiet input');
    const slots=[...form.querySelectorAll('.rmSlot')];
    const coffee=form.querySelector('.rmCoffee input');
    function showSample(i){
      selected=i;
      const pool=i===2&&coffee.checked?4:i;
      $('rmName').textContent=(pool===4?'咖啡':names[i])+' · 预览';
      const line=$('rmLine');
      line.textContent=call('preview',{pool,tone:cfg.tone});
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
        line.animate([{opacity:.2,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:235});
    }
    function update(){
      cfg.days=days.reduce((n,b,i)=>b.getAttribute('aria-pressed')==='true'?n|(1<<i):n,0);
      $('rmWhen').textContent=cfg.days===127?'每天':cfg.days===31?'工作日':cfg.days===96?'周末':'每周 '+days.filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.textContent).join('、');
      $('rmQuietTimes').hidden=!quiet.checked;
      const q=[...$('rmQuietTimes').querySelectorAll('input')].map(b=>minutes(b.value));
      cfg.quietFrom=quiet.checked?q[0]:0;cfg.quietTo=quiet.checked?q[1]:0;
      cfg.coffee=coffee.checked;
      slots.forEach((row,i)=>{
        const slot=cfg.slots[i];
        slot.on=row.querySelector('.rmMain input').checked;
        [slot.start,slot.end]=[...row.querySelectorAll('.rmTimes input')].map(b=>minutes(b.value));
        row.querySelector('small').textContent=clock(slot.start)+' – '+clock(slot.end);
        row.querySelector('.rmSkip').hidden=!slot.on;
      });
    }
    slots.forEach((row,i)=>{
      const expand=row.querySelector('.rmRange');
      expand.onclick=()=>{
        const opening=row.querySelector('.rmDetail').hidden;
        slots.forEach(el=>{
          const active=el===row&&opening;
          el.querySelector('.rmDetail').hidden=!active;
          el.querySelector('.rmRange').setAttribute('aria-expanded',active);
        });
        showSample(i);
      };
      row.querySelector('.rmSkip').onclick=()=>{
        if(call('skip',{slot:i})==='ok')toast('今天已跳过'+names[i]+'提醒');
      };
      row.onchange=()=>showSample(i);
    });
    for(const b of days)b.onclick=()=>{
      b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true');feedback();update();
    };
    const options=[...$('rmTone').children];
    options.forEach((b,i)=>b.onclick=()=>{
      if(cfg.tone===tones[i])return;
      cfg.tone=tones[i];
      options.forEach(el=>el.setAttribute('aria-pressed',el===b));
      feedback();showSample(selected);
    });
    $('rmAnother').onclick=()=>showSample(selected);
    $('rmSystem').onclick=()=>call('settings');
    $('rmBlocked').hidden=state.allowed||!state.asked;
    form.onchange=e=>{update();if(e.target.type==='checkbox')feedback()};
    form.onsubmit=e=>{
      e.preventDefault();update();
      const active=cfg.slots.filter(s=>s.on);
      if(active.length&&!cfg.days)return hint.textContent='请选择重复的星期';
      if(active.some(s=>s.end-s.start<20))return hint.textContent='同一天内，提醒时段至少 20 分钟';
      if(active.length&&quiet.checked&&cfg.quietFrom===cfg.quietTo)return hint.textContent='请调整免打扰的起止时间';
      for(const slot of active){
        let run=0;
        for(let m=slot.start;m<slot.end&&run<10;m++){
          const silent=cfg.quietFrom<cfg.quietTo?m>=cfg.quietFrom&&m<cfg.quietTo:m>=cfg.quietFrom||m<cfg.quietTo;
          run=quiet.checked&&silent?0:run+1;
        }
        if(run<10)return hint.textContent='请在免打扰之外留出 10 分钟';
      }
      const result=call('save',{config:cfg});
      if(result==='asking')return;
      if(result==='blocked')return permissionChanged();
      if(result!=='saved')return hint.textContent='保存失败，请检查时段';
      feedback();closeModal();toast(active.length?'提醒已保存':'提醒已关闭');
    };
    update();showSample(selected);
  }
  function syncPermission(){
    if(!$('rmForm'))return;
    const state=read();
    $('rmBlocked').hidden=state.allowed||!state.asked;
    if(state.allowed)$('rmHint').textContent='每个时段随机提醒一次，过时不补发';
  }
  function permissionChanged(){
    if(!$('rmForm'))return;
    if(read().allowed){closeModal();toast('提醒已开启')}
    else{$('rmBlocked').hidden=false;$('rmHint').textContent='时段已保存，允许通知后生效';$('rmBlocked').scrollIntoView({block:'center'})}
  }
  function addMealChoice(){
    const cfg=read().config;
    if(!cfg.slots?.some(s=>s.on))return;
    const now=new Date(),m=now.getHours()*60+now.getMinutes();
    const current=cfg.slots.findIndex((s,i)=>s.on&&i!==2&&s.start<=m&&m<s.end);
    const label=document.createElement('label');
    label.className='rmMeal';
    label.innerHTML=`餐次<select id="rmMeal"><option value="-1">不指定</option>${names.map((n,i)=>
      cfg.slots[i].on?`<option value="${i}" ${i===current?'selected':''}>${n} · 今天不再提醒</option>`:'').join('')}</select>`;
    $('log').parentElement.before(label);
  }
  function onLogged(){if($('rmMeal')&&+$('rmMeal').value>=0)call('skip',{slot:+$('rmMeal').value})}
  function open(slot){
    if(modal.open){toast(names[slot]+'时间到了，忙完手头的事再来吧。');return}
    if(slot===2){
      manualScan();
      if($('rmMeal'))$('rmMeal').value='2';
      return;
    }
    popup(names[slot],`<div class="grid2"><button type="button" class="soft" id="rmLog">记一餐</button>${btn('kitchenLink','去点菜','primary','data-id="orders"')}</div>`);
    $('rmLog').onclick=()=>{
      manualScan();
      if($('rmMeal'))$('rmMeal').value=String(slot);
    };
  }
  return {addEntry,addMealChoice,onLogged,open,permissionChanged,syncPermission};
})();
