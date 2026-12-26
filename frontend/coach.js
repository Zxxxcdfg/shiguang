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
// Group only for the seven-day comparison. Nutrition still uses the original food IDs.
const condiments=new Set(['橄榄油','食盐','白砂糖','酱油','芝麻油','花生油','大豆油','菜籽油','黄油',
  '大蒜','生姜','柠檬汁','蜂蜜','芝麻','罗勒青酱','小葱','大葱','香菜','迷迭香',
  '黑胡椒粉','白胡椒粉','辣椒粉','白醋','玉米淀粉','蚝油','味噌','芝麻酱','肉桂粉']);
function habitName(food){
  const name=pantryName(foods[food][0]);
  if(condiments.has(name))return '';
  if(['水煮蛋','煎蛋','炒鸡蛋'].includes(name))return '鸡蛋';
  return name==='烤红薯'?'红薯':name;
}
function recentFoods(){
  const end=today(),dates=Array.from({length:7},(_,i)=>shiftDay(end,i-6));
  const logged=new Set(),byFood=new Map();
  for(const row of readLocal('diary',[])){
    if(row.day<dates[0]||row.day>end)continue;
    logged.add(row.day);
    for(const item of row.items){
      const name=habitName(item.food);
      if(!name)continue;
      if(!byFood.has(name))byFood.set(name,new Set());
      byFood.get(name).add(row.day);
    }
  }
  return {dates,logged,byFood};
}
function habitPanel({dates,logged,byFood}){
  if(!byFood.size)return '';
  const frequent=[...byFood].sort((a,b)=>b[1].size-a[1].size).slice(0,3);
  const summary=frequent.slice(0,2).map(([name,days])=>esc(name)+(logged.size>1?' '+days.size+' 天':'')).join(' · ');
  return `<div class="habitPanel">
    <div class="between">
      <button id="habitSummary" aria-expanded="false" aria-controls="habitWeek">
        <small>近 7 天 · 已记 ${logged.size} 天 ${icon('arrow')}</small><strong>${summary}</strong>
      </button>
      <button id="varyCoach" aria-pressed="false">少重复</button>
    </div>
    <div id="habitWeek" hidden>
      <div class="habitGrid"><span>出现日期</span>${dates.map((d,i)=>`<span>${i===6?'今':+d.slice(-2)}</span>`).join('')}
        ${frequent.map(([name,days])=>`<b>${esc(name)}</b>${dates.map(d=>{
          const hit=days.has(d);
          return `<span aria-label="${d} ${hit?'记过'+esc(name):logged.has(d)?'未记该食物':'无记录'}">${logged.has(d)?`<i class="${hit?'hit':''}"></i>`:'–'}</span>`;
        }).join('')}`).join('')}
      </div>
      <small>亮点代表记过，灰点代表当天没记这项，短线代表当天没记餐。油盐等调味品不计。</small>
    </div>
  </div>`;
}
function nextMealOptions(pantry,recent,portion,protein,vary){
  const choices=[];
  const hour=new Date().getHours(),breakfast=hour>=5&&hour<10;
  for(const [id,dish] of Object.entries(dishes())){
    const {per,missing,ready}=estimate(dish);
    if(!ready||missing.length)continue;
    const names=[...new Set(dish.ingredients.map(i=>pantryName(i.name)))];
    const matched=names.filter(name=>pantry.includes(name));
    if(pantry.length&&!matched.length)continue;
    const needed=dish.ingredients.filter(i=>!pantry.includes(pantryName(i.name))).map(i=>i.name);
    // Compare all non-condiment ingredients by weight, counting each food once per date.
    const weights=new Map();
    for(const {food,grams} of dish.ingredients){
      const name=habitName(food);
      if(name)weights.set(name,(weights.get(name)||0)+grams);
    }
    const ranked=[...weights].sort((a,b)=>b[1]-a[1]);
    const key=ranked[0]?.[0],times=recent.get(key)?.size||0;
    const total=ranked.reduce((sum,[,g])=>sum+g,0);
    const repeat=total?ranked.reduce((sum,[name,g])=>sum+g*(recent.get(name)?.size||0),0)/total:0;
    const fresh=ranked.find(([name])=>!recent.has(name))?.[0];
    const energyGap=portion===null?0:Math.abs(per[0]-portion)/portion;
    const proteinGap=protein?Math.max(0,protein-per[1])/protein:0;
    const mealTime=!pantry.length&&((dish.category==='早餐')!==breakfast) ? .5 : 0;
    const score=energyGap+proteinGap+repeat/7+mealTime;
    choices.push({id,dish,per,matched,needed,key,times,repeat,fresh,score});
  }
  return choices.sort((a,b)=>b.matched.length-a.matched.length||
    (vary?a.repeat-b.repeat:0)||a.score-b.score||a.dish.minutes-b.dish.minutes);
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
  const logs=todayMeals(),t=personal(logs),p=readLocal('profile',null),personalized=!!t?.ok;
  const remain=personalized?Math.max(0,(t.low+t.high)/2-t.eaten):0;
  const meals=remain>1300?3:remain>750?2:1;
  const recent=recentFoods();
  const [energy,loggedProtein]=mealTotals(logs);
  popup('下一餐怎么吃',`<section id="coachPanel">
    ${habitPanel(recent)}
    <div class="pantryField">
      <input id="pantry" aria-label="手边食材" maxlength="120" value="${esc(initial)}" placeholder="手边食材，用空格分开" autocomplete="off">
      <button id="clearPantry" aria-label="清空手边食材">清空</button>
    </div>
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
    $('clearPantry').hidden=!input.value;
    const n=personalized?+$('leftMeals').value:1;
    const portion=personalized&&remain/n>=300?Math.round(remain/n):null;
    const protein=portion===null?null:Math.round(Math.max(0,t.pLow-t.protein)/n);
    if(personalized)$('coachBudget').textContent=portion===null?'按饥饿感正常吃，不必跳餐。':
      '按已记摄入估算，每餐约 '+portion+' kcal'+(protein?' · 蛋白质 '+protein+' g':'');
    const vary=$('varyCoach')?.getAttribute('aria-pressed')==='true';
    const choices=nextMealOptions(items,recent.byFood,portion,protein,vary);
    if($('varyCoach'))$('varyCoach').disabled=choices.length<2&&!vary;
    const box=$('choices');
    if(!choices.length){
      box.innerHTML='<p class="hint">暂时没找到匹配且营养信息完整的菜谱。换种食材，或清空后看看其他菜。</p>';
      return;
    }
    let index=0;
    function show(tip=''){
      const {id,dish,per,matched,needed,key,times,fresh}=choices[index];
      const note=vary&&fresh?'换个搭配，近 7 天没记过'+fresh+'。':
        times?'近 7 天有 '+times+' 天记过'+key+'。':
        key&&recent.byFood.size?'近 7 天的记录里没出现过'+key+'。':
        protein&&per[1]<protein?'这一份蛋白质略少，可以搭配豆腐或一杯牛奶。':
        matched.length?'用得上手边的 '+matched.length+' 种食材。':
        dish.minutes<=15?'一刻钟内可以上桌。':'按自己的胃口调整份量。';
      const canAsk=!standalone&&(!p||personalized);
      box.innerHTML=`<article class="coachCard">
        <div class="coachDish">${dish.image?`<img src="${esc(dish.image)}" alt="">`:plate(dish)}
          <div><small>${dish.minutes} 分钟 · 每份</small><h3>${esc(dish.name)}</h3>
          <p>${Math.round(per[0])} kcal · 蛋白质 ${per[1].toFixed(1)} g</p></div>
        </div>
        ${personalized&&logs.length?`<p class="coachAfter"><span>记入后今天约 ${Math.round(energy+per[0])} kcal</span><span>蛋白质 ${(loggedProtein+per[1]).toFixed(1)} g</span></p>`:''}
        ${matched.length?`<p class="coachItems"><b>可用</b>${esc(matched.join('、'))}<br><b>核对</b>${needed.length?esc(needed.join('、')):'食材名称都匹配，请确认份量'}</p>`:''}
        <p class="coachReason">${icon('leaf')}${esc(note)}</p>
        <div class="coachButtons"><button class="secondary" data-open="${esc(id)}">看做法</button>
          ${btn('logDish','记一份','soft',`data-id="${esc(id)}"`)}
          ${choices.length>1?'<button id="swapCoach" class="ghost">换一道</button>':''}</div>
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
  if($('habitSummary')){
    $('habitSummary').onclick=()=>{
      const week=$('habitWeek');
      week.hidden=!week.hidden;
      $('habitSummary').setAttribute('aria-expanded',!week.hidden);
    };
    $('varyCoach').onclick=e=>{
      const button=e.currentTarget;
      button.setAttribute('aria-pressed',button.getAttribute('aria-pressed')!=='true');
      render();
    };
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
