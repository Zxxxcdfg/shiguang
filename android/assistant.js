'use strict';
// Android only. Conversation and drafts live in this page, never in diary or account storage.
window.LittleShi=(()=>{
  let serial=0,pending,reading;
  const turns=[];
  // A sprouting rice ball tucked into the orange bowl from the app mark.
  const mark=`<svg class="shiMark" viewBox="0 0 64 64" aria-hidden="true">
    <path fill="#c3ec83" stroke="#245245" stroke-width="2.4" d="M31 18Q16 20 15 6Q28 4 32 14Q36 1 51 3Q50 18 31 18Z"/>
    <path fill="#fffcf0" stroke="#235546" stroke-width="2.6" d="M5 40C5 30 17 13 32 13S59 30 59 40Q59 53 32 53T5 40Z"/>
    <path fill="none" stroke="#183d34" stroke-linecap="round" stroke-width="4.3" d="M21 29v3m22-3v3m-16 2q5 6 10 0"/>
    <path stroke="#ff9b74" stroke-linecap="round" stroke-width="4" d="M13 36h4m30 0h4"/>
    <path fill="#ff8549" stroke="#235546" stroke-width="2.5" stroke-linejoin="round" d="M4 42Q32 47 60 42Q58 57 35 58L23 62V57Q7 54 4 42Z"/>
    <path fill="none" stroke="#fff2cf" stroke-linecap="round" stroke-width="3" d="M14 48l6 3"/>
  </svg>`;
  const strings=(values,max)=>Array.isArray(values)?values.flatMap(s=>typeof s==='string'?
    s.split(/\r?\n/).map(v=>v.trim().replace(/^(?:\d+[.、．]|[-*])\s*/,'')).filter(Boolean):[]).slice(0,max):[];
  function recipe(value){
    if(!value||typeof value.name!=='string'||!value.name.trim()||value.name.length>60||
      !Array.isArray(value.ingredients)||!value.ingredients.length||value.ingredients.length>20)return null;
    const steps=strings(value.steps,41);
    if(!steps.length||steps.length>40||steps.some(s=>s.length>500))return null;
    const {minutes,servings,category}=value;
    if(!Number.isInteger(minutes)||minutes<1||minutes>1440||!Number.isInteger(servings)||servings<1||servings>30)return null;
    const ingredients=[];
    for(const part of value.ingredients){
      if(typeof part?.name!=='string'||!part.name.trim()||part.name.length>50)return null;
      const grams=Number.isFinite(part.grams)&&part.grams>0&&part.grams<=50000?part.grams:null;
      ingredients.push({name:part.name.trim(),grams});
    }
    return {name:value.name.trim(),ingredients,steps,minutes,servings,category:
      ['家常菜','轻食','主食','早餐','汤羹','甜点'].includes(category)?category:'家常菜'};
  }

  function stop(){
    if(!reading)return;
    prompt('shiguang:read','');
    readDone(reading.id,true);
  }
  function readDone(id,ok){
    if(!reading||reading.id!==id)return;
    const {button,html}=reading;
    reading=null;
    button.innerHTML=html;
    button.setAttribute('aria-pressed','false');
    if(!ok)toast('朗读不可用，请检查系统离线中文语音包。');
  }
  function reader(text,label='朗读'){
    const button=document.createElement('button');
    button.type='button';button.className='readVoice';
    button.setAttribute('aria-pressed','false');
    button.innerHTML=icon('speaker')+label;
    button.onclick=()=>{
      if(reading?.button===button)return stop();
      stopListening();stop();
      const id=String(++serial);
      reading={button,id,html:button.innerHTML};
      button.innerHTML=icon('stop')+'停止';
      button.setAttribute('aria-pressed','true');
      if(text.length>3900){
        readDone(id,true);
        toast('内容较长，请在烹饪页逐步朗读。');
      }else if(prompt('shiguang:read',id+':'+text)!=='ok')readDone(id,false);
    };
    return button;
  }
  function draft(dish){
    edit(dish);
    const note=document.createElement('div');
    note.className='warm';
    $('title').textContent='导入菜谱';
    note.textContent='请核对用量、过敏原和火候。';
    $('editor').prepend(note);
    const back=document.createElement('button');
    back.type='button';back.className='soft';back.textContent='返回对话';
    back.onclick=()=>open();
    $('save').before(back);
  }
  function render(turn){
    const section=document.createElement('section');
    section.className='aiTurn';
    const reply=document.createElement('div');
    reply.className='aiAnswer';
    const {question,answer,tips,recipes}=turn;
    section.innerHTML='<div class="aiQuestion">'+esc(question)+'</div>';
    reply.innerHTML='<p>'+esc(answer)+'</p>'+(tips.length?'<ul>'+tips.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>':'');
    if(answer||tips.length)reply.append(reader([answer,...tips].join('。'),'朗读回答'));
    section.append(reply);
    recipes.forEach((dish,i)=>{
      const card=document.createElement('details');
      card.className='aiDish';card.open=recipes.length===1;
      card.innerHTML='<summary><b>'+esc(dish.name)+'</b><small>做法 '+(i+1)+' · '+dish.minutes+' 分钟 · '+dish.servings+' 人份</small></summary>'+
        '<p>'+dish.ingredients.map(p=>esc(p.name)+(p.grams?' '+p.grams+' 克':'（待核对）')).join('、')+'</p>'+
        '<ol>'+dish.steps.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ol>';
      const actions=document.createElement('div');
      actions.className='between';
      const save=document.createElement('button');
      save.type='button';save.className='primary';save.textContent='导入菜谱本';
      save.onclick=()=>draft(dish);
      actions.append(reader(dish.name+'。'+dish.steps.join('。'),'读做法'),save);
      card.ontoggle=()=>{if(card.open&&card.isConnected&&recipes.length>1)$('aiThread').scrollTop=card.offsetTop-4};
      card.append(actions);
      section.append(card);
    });
    $('aiThread').append(section);
    return section;
  }
  function complete(turn){
    turns.push(turn);
    if(turns.length>8){turns.shift();$('aiThread').firstElementChild?.remove()}
    $('aiWelcome')?.remove();
    const row=render(turn);
    $('aiInput').value='';
    $('aiInput').style.height='';
    $('aiCarry').parentElement.hidden=false;
    $('aiCarry').checked=true;
    $('aiReset').hidden=false;
    $('aiThread').scrollTop=row.offsetTop;
  }
  function onlineResult(id,data,message){
    if(!pending||id!==pending.id)return;
    const {question,field}=pending;
    pending=null;
    if(!field.isConnected)return;
    field.readOnly=false;
    $('aiSend').disabled=$('aiMic').disabled=false;
    $('aiReset').disabled=false;
    $('aiState').textContent=message||'';
    if(!data)return;
    const answer=typeof data.answer==='string'?data.answer.trim().slice(0,700):'';
    const tips=strings(data.tips,3).map(t=>t.slice(0,200));
    const recipes=Array.isArray(data.recipes)?data.recipes.slice(0,3).map(recipe).filter(Boolean):[];
    if(recipes.length)tips.splice(1);
    if(!answer&&!tips.length&&!recipes.length){
      $('aiState').textContent='未收到完整回答，可以换个问法。';return;
    }
    if(data.recipes?.length&&!recipes.length)$('aiState').textContent='菜谱不完整，暂不能导入。';
    complete({question,answer,tips,recipes});
  }
  function ask(){
    const field=$('aiInput'),question=field.value.trim();
    if(!question)return toast('请输入问题');
    if(pending)return toast('上个问题还在处理中');
    stopListening();stop();field.blur();
    $('aiState').textContent='';
    if(/突然胸痛|胸痛.{0,10}(喘不上气|呼吸困难)|喉头水肿|严重过敏.{0,8}呼吸困难|突然.{0,6}口角歪斜/.test(question)){
      complete({question,answer:'这些表现可能需要急救。请立即联系当地急救服务，在中国大陆拨打 120，不要等在线回复。',tips:[],recipes:[]});
      $('aiCarry').checked=false;return;
    }
    const last=turns.at(-1);
    let context='';
    if(last&&$('aiCarry').checked){
      const previous=[last.answer,...last.tips,...last.recipes.map(d=>d.name+'：'+d.steps.join(' '))].join('\n');
      context='上轮问题：'+last.question+'\n上轮回答：'+previous.slice(0,1500)+'\n本次问题：';
    }
    const id=String(++serial);
    const state=prompt('shiguang:chat',id+':'+context+question);
    if(state!=='ok')return toast(state==='busy'?'上一项还在处理中':'当前无法连接小食');
    pending={id,question,field};
    field.readOnly=true;
    $('aiSend').disabled=$('aiMic').disabled=true;
    $('aiReset').disabled=true;
    $('aiState').textContent='小食正在整理…';
  }
  function open(prefill=''){
    if(pending)return toast('上一项还在处理中');
    popup('小食 AI',`<div id="aiChat">
      <div id="aiThread" role="log" aria-label="本次对话"></div>
      <div class="aiComposer">
        <div class="between aiOptions"><label class="check" ${turns.length?'':'hidden'}><input type="checkbox" id="aiCarry" ${turns.length&&!prefill?'checked':''}>带上轮对话</label>
          <small>健康科普仅供参考</small></div>
        <div id="aiState" role="status"></div>
        <form id="aiForm">
          <button id="aiMic" type="button" aria-label="语音提问" aria-pressed="false">${icon('mic')}</button>
          <textarea id="aiInput" rows="1" maxlength="600" placeholder="问做法、营养或健康" aria-label="向小食提问"></textarea>
          <button id="aiSend" class="primary" aria-label="发送问题">${icon('arrow')}</button>
        </form>
      </div>
    </div>`);
    const reset=document.createElement('button');
    reset.type='button';reset.id='aiReset';reset.textContent='清空对话';reset.hidden=!turns.length;
    reset.onclick=()=>{turns.length=0;pending=null;open()};
    const settings=document.createElement('button');
    settings.type='button';settings.id='aiSettings';settings.textContent='AI 设置';
    settings.onclick=()=>{if(prompt('shiguang:aiSettings','')!=='ok')toast('请等小食处理完再设置')};
    $('title').after(settings,reset);
    const field=$('aiInput');
    field.value=prefill;
    if(prefill)field.style.height=Math.min(100,field.scrollHeight)+'px';
    const thread=$('aiThread');
    if(turns.length){
      turns.forEach(render);
      thread.scrollTop=thread.lastElementChild.offsetTop;
    }else{
      thread.innerHTML=`<div id="aiWelcome">
        <div class="aiOrb">${mark}</div><h3>今天想聊点什么？</h3>
        <div class="aiPrompts"></div><small>学校智能体 · 仅用公开样例</small>
      </div>`;
      for(const [symbol,title,q] of [
        ['cook','番茄炒蛋，换两种做法','番茄炒蛋怎么做？给我两种家常做法。'],
        ['leaf','晚餐怎么搭配更均衡？','晚餐怎么搭配更均衡？'],
        ['fit','运动后如何补充蛋白质？','运动后如何补充蛋白质？']
      ]){
        const button=document.createElement('button');
        button.type='button';button.innerHTML=icon(symbol)+'<span>'+title+'</span>'+icon('arrow');
        button.onclick=()=>{if(pending)return;stopListening();field.value=q;field.dispatchEvent(new Event('input'))};
        thread.querySelector('.aiPrompts').append(button);
      }
    }
    $('aiForm').onsubmit=e=>{e.preventDefault();ask()};
    field.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();ask()}};
    field.oninput=()=>{stopListening();field.style.height='auto';field.style.height=Math.min(100,field.scrollHeight)+'px'};
    $('aiMic').onclick=()=>{stop();microphone($('aiMic'),$('aiState'),'assistant')};
  }
  function setup(){
    paths.speaker='M3 9h4l5-4v14l-5-4H3z M16 9q3 3 0 6 M19 5q7 7 0 14';
    const button=document.createElement('button');
    button.type='button';button.id='aiEntry';button.innerHTML=mark+'小食 AI';
    button.onclick=()=>open();
    $('new').setAttribute('aria-label','录入菜谱');
    $('new').before(button);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  }
  function leave(){
    stop();
    pending=null;
  }
  return {mark,setup,open,reader,readDone,stop,leave,onlineResult};
})();
