'use strict';
const nuggets=[
  '蔬菜也想组个彩虹队。今天试着给餐盘多加一种颜色吧。',
  '酱油里也住着盐。放了酱油，先尝一口，再决定要不要加盐。',
  '油壶手一抖，照片可看不出来。5 克油就有约 45 千卡，记得补上这一笔。',
  '鸡胸肉今天想休假？鸡蛋、鱼虾和豆腐也能轮班补蛋白质。',
  '水果很会伪装，榨成果汁就悄悄丢掉了部分纤维。能嚼的时候不妨直接吃。',
  '碳水不是反派。训练日留点米饭或土豆，让肌肉有燃料开工。',
  '西兰花不是健身房门票。换成菠菜、青菜也能给餐盘添点绿。',
  '白水是饮料界的实力派，补水这件事，不加糖也能做得很好。',
  '生米和熟饭不是一个重量级。米饭吸了水，算热量时别选错选手。',
  '坚果个子小，能量可不小。倒进小碟再吃，比直接抱袋子更容易掌握份量。',
  '晚餐不是考试。偶尔多吃了一点，下一顿照常吃就好，不用罚自己跑圈。'
];
function dailyTip(){
  const tip=different(nuggets,localStorage.getItem('sg-tip'));
  localStorage.setItem('sg-tip',tip);
  $('tip').innerHTML=`<b>${icon('leaf')} 饭桌冷知识</b><span aria-live="polite">${tip}</span>${btn('tip',icon('rotate'),'','aria-label="换条知识" title="换一条"')}`;
}
// 2024 Adult Compendium，活动代码、说明、标准 MET。
const activities=[
  ['17170','散步 · 4 km/h',3],['17190','步行 · 4.5–5.5 km/h',3.8],['17200','快走 · 5.6–6.3 km/h',4.8],
  ['12020','慢跑 · 自选配速',7.5],['12030','跑步 · 8–8.4 km/h',8.5],['01010','休闲骑行 · 低于 16 km/h',4],
  ['01020','骑行 · 16–19 km/h',6.8],['02054','力量训练 · 每组 8–15 次',3.5],['02050','大强度力量训练',6],
  ['02056','自重训练 · 一般强度',3],['02101','轻松拉伸',2.3],['15030','休闲羽毛球',5.5],
  ['15040','篮球比赛',8],['18240','自由泳 · 慢速',5.8],['18265','蛙泳 · 休闲',5.3]
];
const activityFactors=[[1.2,'以坐着为主'],[1.35,'常站立走动'],[1.5,'经常走动或劳动'],[1.65,'日常重体力劳动']];
const goalNames=['维持','减脂','增肌'];
function burn(weight,index,mins){
  const met=activities[index][2],base=3.5*weight*mins/200;
  return {gross:base*met,net:base*(met-1)};
}
// 0.4.0 used the profile weight when rendering a workout.
function workWithWeight(weight){
  return readLocal('work',[]).map(w=>w.weight||!weight?w:{...w,weight});
}
function todayWork(){return entriesFor('work',today())}
function totals(profile,logs,work){
  const {age,sex,weight,height,factor,aim,train}=profile;
  const rest=10*weight+6.25*height-5*age+(sex==='m'?5:-161);
  const extra=work.reduce((s,w)=>s+burn(w.weight||weight,w.index,w.mins).net,0);
  const tdee=rest*factor+extra,bmi=weight/((height/100)**2);
  const ok=age>=19&&age<=59&&bmi>=18.5&&bmi<30&&!(aim===1&&bmi<20)&&!profile.special&&rest>0;
  const multiplier=[[.97,1.03],[.85,.9],[1.05,1.1]][aim];
  const [low,high]=multiplier.map(v=>Math.round(tdee*v));
  const [pLow,pHigh]=(train||aim===2?[1.4,1.8]:[.8,1.2]).map(v=>Math.round(weight*v));
  const [energy,protein]=mealTotals(logs),eaten=Math.round(energy);
  return {rest:Math.round(rest),extra:Math.round(extra),tdee:Math.round(tdee),ok:ok&&low>=(sex==='m'?1500:1200),low,high,pLow,pHigh,eaten,protein};
}
function personal(logs=todayMeals()){
  const p=readLocal('profile',null);
  return p&&totals(p,logs,todayWork());
}
function explain(){
  return `<details class="science"><summary>怎么算的？查看公式与依据</summary>
  <p>“基础代谢”这里用 Mifflin–St Jeor 公式估计静息能量（REE），不能代替实测。每日千卡 ≈ 10 × 体重 kg ＋ 6.25 × 身高 cm − 5 × 年龄，男性再加 5，女性再减 161。</p>
  <p>维持热量 ≈ 静息消耗 × 不含专项运动的日常系数 ＋ 已记录运动净消耗。净消耗 ≈ (MET − 1) × 3.5 × kg × 分钟 ÷ 200。运动总量含休息时也会消耗的部分，因此只加净值。不要重复记录已算入日常活动的通勤或劳动。</p>
  <p>维持上下浮动 3%，减脂比维持低 10–15%，增肌配合渐进力量训练时高 5–10%。普通饮食蛋白质 0.8–1.2 g/kg，经常训练或计划增肌时 1.4–1.8 g/kg。区间是本应用的保守起点，实际因人而异。观察两三周的体重趋势、饥饿和训练状态，再适度调整。</p>
  <p>只适合 19–59 岁一般健康成人。体重偏低、BMI ≥ 30、BMI 低于 20 想减脂、孕哺期、进食障碍、需要医疗饮食或热量过低时不显示目标。请向专业人员咨询。</p>
  <p><a href="https://pubmed.ncbi.nlm.nih.gov/2305711/" target="_blank" rel="noreferrer">静息代谢</a> · <a href="https://pacompendium.com/adult-compendium/" target="_blank" rel="noreferrer">2024 MET</a> · <a href="https://pubmed.ncbi.nlm.nih.gov/28642676/" target="_blank" rel="noreferrer">运动蛋白质</a> · <a href="https://pubmed.ncbi.nlm.nih.gov/28630601/" target="_blank" rel="noreferrer">体成分与饮食</a></p></details>`;
}
function profileForm(){
  const p=readLocal('profile',{aim:0,factor:1.2});
  popup('算算我的一天',`<form id="profileForm" class="stack">
    <p class="sub">只保存在本设备。适合 19–59 岁的健康成年人。未成年人请按生长需要进食。</p>
    <div class="grid2">
      <label>年龄（岁）<input name="age" type="number" required min="19" max="59" value="${p.age??''}"></label>
      <label>公式性别项<select name="sex" required><option value="">请选择</option><option value="f" ${p.sex==='f'?'selected':''}>女</option><option value="m" ${p.sex==='m'?'selected':''}>男</option></select></label>
      <label>身高（cm）<input name="height" type="number" step="0.1" required min="100" max="240" value="${p.height??''}"></label>
      <label>体重（kg）<input name="weight" type="number" step="0.1" required min="30" max="300" value="${p.weight??''}"></label>
    </div>
    <label>日常活动（不含额外训练）<select name="factor">${activityFactors.map(([n,t])=>`<option value="${n}" ${p.factor===n?'selected':''}>${t} × ${n}</option>`).join('')}</select></label>
    <label>我的目标<select name="aim">${goalNames.map((g,i)=>`<option value="${i}" ${p.aim===i?'selected':''}>${g}</option>`).join('')}</select></label>
    <label class="check"><input type="checkbox" name="train" ${p.train?'checked':''}>有规律的运动或力量训练</label>
    <label class="check"><input type="checkbox" name="special" ${p.special?'checked':''}>孕哺期、进食障碍或需要医疗饮食</label>
    ${explain()}
    <div class="actions">${p.age?btn('forget','清除资料与运动','ghost'):''}<button class="primary">查看计算结果</button></div>
  </form>`);
  $('profileForm').onsubmit=e=>{
    e.preventDefault();const vals=new FormData(e.target);
    const profile={sex:vals.get('sex'),train:vals.has('train'),special:vals.has('special')};
    for(const k of ['age','weight','height','factor','aim'])profile[k]=+vals.get(k);
    try{
      if(p.weight&&p.weight!==profile.weight&&readLocal('work',[]).some(w=>!w.weight))
        remember('work',workWithWeight(p.weight));
      remember('profile',profile);closeModal();diary();updateGoals();toast('已按今天的活动重新估算。');
    }catch(err){report(err)}
  };
}
function workout(entry=null){
  const weight=entry?.weight??readLocal('profile',null)?.weight;
  popup(entry?'编辑运动':'记录运动',`${dateField(entry?.day||journalDay(),'workDay')}
    <label>运动项目<select id="sport">${activities.map(([,n],i)=>`<option value="${i}" ${entry?.index===i?'selected':''}>${n}</option>`).join('')}</select></label>
    <div class="grid2"><label>时长（分钟）<input id="minutesActive" type="number" min="1" max="480" required value="${entry?.mins??30}"></label>
    <label>当时体重（kg）<input id="workWeight" type="number" min="30" max="300" step="0.1" required value="${weight??''}"></label></div>
    <div id="burn" class="hint" aria-live="polite"></div>
    <p class="sub">只记额外运动，不重复计入日常活动。</p>${explain()}
    ${btn('saveWork','保存','primary',`id="workSave" data-id="${esc(entry?.id||'')}"`)}`);
  const calc=()=>{
    const index=+$('sport').value,kg=+$('workWeight').value;
    const valid=$('minutesActive').validity.valid&&$('workWeight').validity.valid;
    $('workSave').disabled=!valid||!validDay($('workDay').value);
    $('workSave').textContent=entry?'保存修改':$('workDay').value===today()?'记入今天':'保存补录';
    if(!valid)return $('burn').textContent='请填写 1–480 分钟和 30–300 kg 以内的体重。';
    const {gross,net}=burn(kg,index,+$('minutesActive').value);
    $('burn').innerHTML=`<h3>额外约 ${Math.round(net)} kcal</h3>总消耗约 ${Math.round(gross)} kcal，扣除同期静息消耗。<br>${kg} kg · ${activities[index][2]} MET · 活动编号 ${activities[index][0]}`;
  };
  $('sport').onchange=$('workDay').onchange=$('workWeight').oninput=$('minutesActive').oninput=calc;calc();
}
function updateGoals(){
  if(view==='home')return dailySummary();
  if(!$('goals'))return;
  const p=readLocal('profile',null),t=personal();
  if(!t){
    $('goals').innerHTML=`<h3>一天吃多少合适？</h3><p>算算静息代谢和运动消耗，再看减脂、维持或增肌怎么安排。拍照记下的餐食也会一起算。</p>${btn('profile','设置我的目标','secondary')}${explain()}`;return;
  }
  const msg=[
    '每餐留出蔬菜、蛋白质和主食的位置，按饥饿感调整份量。',
    '先保证蛋白质和蔬菜，主食不用戒。少一点含糖饮料和额外烹调油，比跳过一餐更容易坚持。',
    '配合力量训练，分几餐吃够蛋白质。训练前后可以加些米饭、燕麦或水果，别只靠蛋白粉。'
  ][p.aim];
  const left=t.high-t.eaten;
  $('goals').innerHTML=`<div class="between"><h3>今天的能量</h3>${btn('profile','调整资料','soft')}</div>
    <div class="nutriLine">${[['静息估算',t.rest],['运动净增','+'+t.extra],['全天维持',t.tdee]].map(([n,v])=>`<div><small>${n}</small><br><b>${v}</b><br><small>kcal</small></div>`).join('')}</div>
    ${t.ok?`<div class="hint"><b>${goalNames[p.aim]}参考　${t.low}–${t.high} kcal / 天</b>
       <div class="track"><div style="width:${Math.min(100,100*t.eaten/t.high)}%"></div></div>
       已记 ${t.eaten} kcal · ${t.eaten<t.low?'距参考区间约 '+(t.low-t.eaten)+'–'+left+' kcal':left>=0?'已到参考范围':'今天略高于参考值，不必靠挨饿或加练补偿。'}<br>
       蛋白质 ${t.protein.toFixed(1)} g / ${t.pLow}–${t.pHigh} g</div>
       <p class="sub">${msg}</p>`:'<div class="warm">通用公式不适合直接给你定饮食目标。建议和医生或注册营养师一起确定合适的饮食量。</div>'}
    ${t.ok?btn('coach',icon('star')+'下一餐怎么吃','secondary'):''}
    ${explain()}`;
}
function coach(){
  const t=personal(),p=readLocal('profile',null);
  if(!t?.ok)return;
  const remain=Math.max(0,(t.low+t.high)/2-t.eaten);
  const need=Math.max(0,t.pLow-t.protein);
  popup('下一餐怎么吃',`<div class="hint">${goalNames[p.aim]}参考 · 今天已记 ${t.eaten} kcal，蛋白质 ${t.protein.toFixed(1)} g。只统计你记下的餐食。</div>
    <label>今天还有几餐（含下一餐）<select id="leftMeals">${[1,2,3,4].map(n=>`<option ${n===(remain>1300?3:remain>750?2:1)?'selected':''}>${n}</option>`).join('')}</select></label>
    <div id="choices" class="stack"></div><p class="sub">按已知营养筛选，示例菜一份可能只是这餐的一部分。请自行检查过敏原和忌口。</p>`);
  const render=()=>{
    const n=+$('leftMeals').value,amount=Math.round(remain/n),protein=Math.round(need/n);
    const candidates=Object.keys(dishes()).map(id=>{
      const d=find(id),{per,missing,ready}=estimate(d);
      if(!ready||missing.length)return null;
      const score=Math.abs(per[0]-amount)+Math.max(0,protein-per[1])*6;
      return {id,name:d.name,kcal:Math.round(per[0]),protein:+per[1].toFixed(1),score};
    }).filter(Boolean).sort((a,b)=>a.score-b.score).slice(0,3);
    $('choices').innerHTML=`<p>${amount>=300?'按剩余参考量均分，每餐约 '+amount+' kcal。'+(protein?'蛋白质可参考 '+protein+' g。':'蛋白质已达参考下限。'):'今天记录的能量已经接近或达到参考范围。饿了仍可以正常吃饭，不建议跳餐。'}</p>
      ${candidates.map(d=>`<div class="between line"><button data-open="${d.id}">${esc(d.name)} ${icon('arrow')}</button><small>${d.kcal} kcal · 蛋白质 ${d.protein} g</small></div>`).join('')}
      ${standalone?'':'<button id="askCoach" class="secondary">让小食帮我挑一挑</button><div role="status" id="advice"></div>'}`;
    if(!$('askCoach'))return;
    $('askCoach').onclick=async e=>{
      const out=$('advice');e.target.disabled=true;out.textContent='小食正在比较营养和家里的口味…';
      try{
        const result=await postJson('coach',{model:routes.text,goal:goalNames[p.aim],portion:amount>=300?amount:null,protein,preference:book.preference,
          candidates:candidates.map(({name,kcal,protein})=>({name,kcal,protein}))});
        const chosen=candidates[result.pick];
        out.innerHTML=`<div class="hint"><strong>${esc(chosen.name)}</strong><br>${esc(result.tip)}</div>`+btn('chooseCoach','查看这道菜','soft',`data-id="${chosen.id}"`);
      }catch(err){out.textContent=err.message+' 仍可按热量和蛋白质比较上面的菜。'}
      finally{e.target.disabled=false}
    };
  };
  $('leftMeals').onchange=render;render();
}
function wellnessAction(a,b,id){
  switch(a){
    case 'tip':return dailyTip();
    case 'profile':return profileForm();
    case 'workout':return workout();
    case 'forget':
      popup('清除资料与全部运动？',`<p>个人目标和所有日期的运动记录都会删除，饮食记录保留。</p>
        <div class="grid2">${btn('close','取消','ghost')}${btn('confirmForget','确认清除','danger')}</div>`);
      return;
    case 'confirmForget':
      localStorage.removeItem(localKey('profile'));localStorage.removeItem(localKey('work'));
      closeModal();diary();return updateGoals();
    case 'saveWork':{
      if($('workSave').disabled)return;
      const day=$('workDay').value;
      saveEntry('work',id,{day,mins:+$('minutesActive').value,index:+$('sport').value,weight:+$('workWeight').value});
      return savedEntry(day,id?'运动已更新':'已记录额外运动消耗');
    }
    case 'coach':return coach();
    case 'chooseCoach':return detail(find(id));
    default:return journalAction(a,id);
  }
}
