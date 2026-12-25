'use strict';
// Compare ingredient names only. A name match says nothing about quantity or allergens.
const pantryAliases=new Map([['西红柿','番茄'],['白米饭','米饭'],['熟米饭','米饭'],['鸡胸','鸡胸肉'],
  ['烤鸡胸肉','鸡胸肉'],['熟鸡胸肉','鸡胸肉'],['全麦吐司','吐司'],['原味酸奶','酸奶']]);
function pantryName(name){
  const text=name.trim().replace(/[（(].*?[)）]/g,'').split(' · ')[0].trim();
  return pantryAliases.get(text)||text;
}
function pantryItems(text){
  return [...new Set(text.split(/[、,，;；\s]+/).map(pantryName).filter(Boolean))];
}
function recentFoods(){
  const days=new Map(),end=today(),start=shiftDay(end,-6);
  for(const row of readLocal('diary',[])){
    if(row.day<start||row.day>end)continue;
    for(const item of row.items){
      const name=pantryName(foods[item.food][0]);
      if(!days.has(name))days.set(name,new Set());
      days.get(name).add(row.day);
    }
  }
  return days;
}
function nextMealOptions(pantry,recent,portion,protein){
  const choices=[];
  const hour=new Date().getHours(),breakfast=hour>=5&&hour<10;
  for(const [id,dish] of Object.entries(dishes())){
    const {per,missing,ready}=estimate(dish);
    if(!ready||missing.length)continue;
    const names=[...new Set(dish.ingredients.map(i=>pantryName(i.name)))];
    const matched=names.filter(name=>pantry.includes(name));
    if(pantry.length&&!matched.length)continue;
    const needed=dish.ingredients.filter(i=>!pantry.includes(pantryName(i.name))).map(i=>i.name);
    // Compare the heaviest ingredient with the last seven dates, including today.
    const main=dish.ingredients.reduce((a,b)=>a.grams>=b.grams?a:b);
    const key=pantryName(foods[main.food][0]);
    const times=recent.get(key)?.size||0;
    const energyGap=portion===null?0:Math.abs(per[0]-portion)/portion;
    const proteinGap=protein?Math.max(0,protein-per[1])/protein:0;
    const mealTime=!pantry.length&&((dish.category==='早餐')!==breakfast) ? .5 : 0;
    const score=energyGap+proteinGap+times/7+mealTime;
    choices.push({id,dish,per,matched,needed,key,times,score});
  }
  return choices.sort((a,b)=>b.matched.length-a.matched.length||a.score-b.score||a.dish.minutes-b.dish.minutes);
}
async function readPantry(file){
  const panel=$('pantryReader'),area=$('lens'),review=$('pantryReview');
  if(!panel?.open)return;
  stopScan();clearScanPhoto();
  const job=scanJob=new AbortController();
  const buttons=panel.querySelectorAll('.grid2 button');
  buttons.forEach(b=>b.disabled=true);
  area.hidden=true;area.replaceChildren();
  review.textContent='正在核对食材…';
  try{
    const photo=await compressPhoto(file);
    if(job.signal.aborted)return;
    scanPreview=URL.createObjectURL(photo);
    area.innerHTML=`<img src="${scanPreview}" alt="待核对的食材">`;
    area.hidden=false;
    const data=new FormData();data.append('photo',photo);data.append('model',routes.vision);
    const result=await api('v1/pantry',{method:'POST',body:data,signal:job.signal});
    if(job.signal.aborted)return;
    const group=(title,items,chosen)=>items.length?`<strong>${title}</strong>
      <div class="pantryChips">${items.map(name=>`<button aria-pressed="${chosen}">${esc(name)}</button>`).join('')}</div>`:'';
    review.innerHTML=group('请核对',result.items,true)+group('不确定，点选后加入',result.uncertain,false)+
      '<button id="usePantry" class="primary">确认加入</button>';
    const chips=[...review.querySelectorAll('.pantryChips button')];
    const selected=()=>chips.filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.textContent);
    const apply=$('usePantry');
    apply.disabled=!selected().length;
    for(const b of chips)b.onclick=()=>{
      b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true');
      apply.disabled=!selected().length;
    };
    apply.onclick=()=>{
      const input=$('pantry'),next=pantryItems([input.value,...selected()].join('、')).join('、');
      if(next.length>input.maxLength)return toast('食材太多，请减少几项再加入。');
      input.value=next;panel.open=false;
      input.dispatchEvent(new Event('input'));
      input.scrollIntoView({block:'nearest'});
    };
    review.scrollIntoView({block:'nearest'});
  }catch(err){
    if(job.signal.aborted)return;
    review.textContent=err.message==='Failed to fetch'?'连接中断，请重试或手动填写。':err.message;
    if(scanPreview){
      const retry=document.createElement('button');
      retry.className='soft';retry.textContent='重试';
      retry.onclick=()=>readPantry(file);
      review.append(retry);
    }
  }finally{
    if(scanJob===job)scanJob=null;
    buttons.forEach(b=>b.disabled=false);
  }
}
function coach(initial=''){
  const t=personal(),p=readLocal('profile',null),personalized=!!t?.ok;
  const remain=personalized?Math.max(0,(t.low+t.high)/2-t.eaten):0;
  const meals=remain>1300?3:remain>750?2:1;
  const recent=recentFoods();
  popup('下一餐怎么吃',`<section id="coachPanel">
    <div class="between"><label for="pantry">手边食材</label><button id="clearPantry">清空</button></div>
    <input id="pantry" maxlength="120" value="${esc(initial)}" placeholder="可不填，多种食材用空格分开" autocomplete="off">
    <div class="pantryChips">${['鸡蛋','米饭','番茄','鸡胸肉','西兰花'].map(name=>
      `<button aria-pressed="false">${name}</button>`).join('')}</div>
    ${standalone?'':`<details id="pantryReader">
      <summary>${icon('camera')} 拍照识别食材</summary>
      <p class="coachCaution">照片发给${routes.vision==='local'?'连接的电脑':esc(routes.vision)}，只核对食材，不记入摄入。</p>
      <div id="lens" class="lens" hidden></div>
      <div class="grid2">${btn('camera','打开相机','soft')}${btn('album','从相册选择','soft')}</div>
      <div id="pantryReview" role="status"></div>
    </details>`}
    ${personalized?`<div class="coachGoal"><label for="leftMeals">${goalNames[p.aim]} · 今天还吃</label>
      <select id="leftMeals">${[1,2,3,4].map(n=>`<option value="${n}" ${n===meals?'selected':''}>${n} 餐</option>`).join('')}</select>
      <span id="coachBudget"></span></div>`:!p?'<button id="coachProfile">设置个人目标 '+icon('arrow')+'</button>':
      '<p class="sub">仅供选菜参考，特殊饮食请遵循专业意见。</p>'}
    <div id="choices" aria-live="polite"></div>
    <p class="coachCaution">营养为估算，请核对份量、忌口和过敏原。</p>
  </section>`);
  const input=$('pantry'),chips=modal.querySelectorAll('.pantryChips button');
  function render(){
    const items=pantryItems(input.value);
    for(const chip of chips)chip.setAttribute('aria-pressed',items.includes(chip.textContent));
    $('clearPantry').disabled=!input.value;
    const n=personalized?+$('leftMeals').value:1;
    const portion=personalized&&remain/n>=300?Math.round(remain/n):null;
    const protein=portion===null?null:Math.round(Math.max(0,t.pLow-t.protein)/n);
    if(personalized)$('coachBudget').textContent=portion===null?'按饥饿感正常吃，不必跳餐。':
      '按已记摄入估算，每餐约 '+portion+' kcal'+(protein?' · 蛋白质 '+protein+' g':'');
    const choices=nextMealOptions(items,recent,portion,protein);
    const box=$('choices');
    if(!choices.length){
      box.innerHTML='<p class="hint">暂时没找到匹配且营养信息完整的菜谱。换种食材，或清空后看看其他菜。</p>';
      return;
    }
    let index=0;
    function show(tip=''){
      const {id,dish,per,matched,needed,key,times}=choices[index];
      const note=times?'近 7 天有 '+times+' 天记过'+key+'。':
        recent.size?'近 7 天没记过'+key+'，换个口味。':
        protein&&per[1]<protein?'这一份蛋白质略少，可以搭配豆腐或一杯牛奶。':
        matched.length?'用得上手边的 '+matched.length+' 种食材。':
        dish.minutes<=15?'一刻钟内可以上桌。':'按自己的胃口调整份量。';
      const canAsk=!standalone&&(!p||personalized);
      box.innerHTML=`<article class="coachCard">
        <div class="coachDish">${dish.image?`<img src="${esc(dish.image)}" alt="">`:plate(dish)}
          <div><small>${dish.minutes} 分钟 · 每份</small><h3>${esc(dish.name)}</h3>
          <p>${Math.round(per[0])} kcal · 蛋白质 ${per[1].toFixed(1)} g</p></div>
        </div>
        ${matched.length?`<p class="coachItems"><b>可用</b>${esc(matched.join('、'))}<br><b>核对</b>${needed.length?esc(needed.join('、')):'食材名称都匹配，请确认份量'}</p>`:''}
        <p class="coachReason">${icon('leaf')}${esc(note)}</p>
        <div class="coachButtons"><button class="secondary" data-open="${esc(id)}">看做法 ${icon('arrow')}</button>
          ${choices.length>1?'<button id="swapCoach" class="ghost">'+icon('rotate')+' 换一道</button>':''}</div>
      </article>
      ${tip?`<div class="hint" id="advice">${esc(tip)}</div>`:canAsk?`<button id="askCoach">${icon('star')} 让小食帮我挑</button>
        <small class="coachPrivacy">点击后，候选菜、营养参考和家庭口味将发给${routes.text==='local'?'本机模型':esc(routes.text)}。</small>
        <div role="status" id="advice"></div>`:''}`;
      if($('swapCoach'))$('swapCoach').onclick=()=>{index=(index+1)%choices.length;show()};
      if(!$('askCoach'))return;
      $('askCoach').onclick=async e=>{
        const button=e.currentTarget,out=$('advice');
        button.disabled=true;out.textContent='小食正在比较这几道菜…';
        const candidates=choices.slice(0,3).map(({dish,per,matched})=>({
          name:dish.name.slice(0,60),kcal:Math.round(per[0]),protein:+per[1].toFixed(1),matched:matched.length
        }));
        try{
          const result=await postJson('coach',{model:routes.text,goal:personalized?goalNames[p.aim]:null,
            portion,protein,preference:book.preference,candidates});
          if(!button.isConnected)return;
          index=result.pick;show(result.tip);
        }catch{
          out.textContent='小食暂时不可用，仍可查看本机推荐。';button.disabled=false;
        }
      };
    }
    show();
  }
  const reader=$('pantryReader');
  if(reader)reader.ontoggle=()=>{
    if(reader.open||!reader.isConnected)return;
    stopScan();clearScanPhoto();
    $('lens').hidden=true;$('lens').replaceChildren();
    $('pantryReview').replaceChildren();
  };
  if($('coachProfile'))$('coachProfile').onclick=()=>profileForm(()=>coach(input.value));
  if($('leftMeals'))$('leftMeals').onchange=render;
  $('clearPantry').onclick=()=>{input.value='';render()};
  for(const chip of chips)chip.onclick=()=>{
    const items=new Set(pantryItems(input.value)),name=chip.textContent;
    if(items.has(name))items.delete(name);else items.add(name);
    input.value=[...items].join('、');render();
  };
  input.oninput=render;render();
}
