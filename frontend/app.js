'use strict';
const $=id=>document.getElementById('modal')?.querySelector('#'+id)||document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const paths={
 person:'M4 21v-2a8 6 0 0 1 16 0v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',home:'M3 10 12 3l9 7v10H3z M9 20v-7h6v7',book:'M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15',
 calendar:'M4 5h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1M7 3v4m10-4v4M3 10h18m-13 5 3 3 5-5',
 fit:'M5 20v-6m7 6V4m7 16V9',plus:'M12 5v14M5 12h14',close:'M6 6l12 12M6 18 18 6',
 camera:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 mic:'M9 5a3 3 0 1 1 6 0v7a3 3 0 0 1-6 0z M5 10v2a7 7 0 0 0 14 0v-2M12 19v3',
 video:'M3 5h13v14H3zM16 10l6-4v12l-6-4',heart:'M20 5C17 2 13 4 12 7 10 3 6 3 4 5 0 9 3 15 12 21 21 15 24 9 20 5z',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 6v6l4 2',fire:'M11 2q10 8 8 14a7.5 7.5 0 0 1-14 0q-1-4 2-8l2 4q4-4 2-10z M12 15q-4 5 0 6 4-1 0-6',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
 star:'M10 4Q11 13 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 4ZM19 2v7M15.5 5.5h7',
 leaf:'M4 20 15 9M6 18Q-2 4 21 3Q22 24 6 18Z',arrow:'M4 12h16m-6-6 6 6-6 6',
 dice:'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M8 8h.1M12 12h.1M16 16h.1',
 cook:'M6 16A5 5 0 1 1 8 6a4.4 4.4 0 0 1 8 0 5 5 0 1 1 2 10v5H6zM6 17h12',
 stop:'M6 6h12v12H6z',bowl:'M2 11h20q-1 9-10 9T2 11M9 21h6M8 7Q6 6 8 3m5 4q-2-1 0-4m5 4q-2-1 0-4'
};
function icon(n){return `<svg class="i" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[n]}"/></svg>`}
function btn(action,txt,cls='',extra=''){return `<button type="button" data-action="${action}" class="${cls}" ${extra}>${txt}</button>`}
const modal=$('modal'),page=$('page'),tabs={home:['home','首页'],library:['book','菜谱本'],fitness:['fit','记录'],plan:['calendar','用餐计划']};
let book,view='home',filter='全部',current,attachment,previewURL,toastHandle,busy=false;
const dishes=()=>({...book.dishes,...menu});
const find=id=>({...(menu[id]||book.dishes[id]),id});
const today=()=>{const d=new Date();return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
async function api(path,options={}){
  if(standalone)return offlineApi(path,options);
  const res=await fetch('/api/'+path,options);
  const obj=await res.json();
  if(!res.ok){
    const err=Error(typeof obj.detail==='string'?obj.detail:'请核对填写的名称、步骤、用量和链接。');
    err.status=res.status;throw err;
  }
  return obj;
}
function toast(msg){
  const t=$('toast');(modal.open?modal:document.body).append(t);
  t.textContent=msg;t.hidden=false;clearTimeout(toastHandle);
  toastHandle=setTimeout(()=>t.hidden=true,3500);
}
function report(err){toast(err.message==='Failed to fetch'?'连不上本机服务，请检查食光是否在运行。':err.message)}
async function change(update){
  if(busy)throw Error('正在保存，请稍候。');
  const next=structuredClone(book);update(next);
  busy=true;
  try{book=await api('book',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(next)})}
  finally{busy=false}
}
function popup(title,body){
  window.LittleShi?.leave();stopListening();stopTimer();stopScan();document.body.append($('toast'));$('toast').hidden=true;
  modal.innerHTML=`<div class="between modalhead"><h2 id="title">${esc(title)}</h2>${btn('close',icon('close'),'circle','aria-label="关闭"')}</div><div class="stack">${body}</div>`;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
function closeModal(){window.LittleShi?.leave();stopListening();stopTimer();stopScan();clearScanPhoto();document.body.append($('toast'));modal.close();modal.innerHTML=''}
modal.oncancel=e=>{e.preventDefault();if(!modal.inert)closeModal()};
function estimate(d){
  const sums=[0,0,0,0,0,0],missing=[],refs=new Set();
  let count=0;
  for(const i of d.ingredients){
    const data=foods[i.food];
    if(!data||!i.grams){missing.push(i.name||'未填食材');continue}
    count++;refs.add(i.food);
    sums.forEach((_,j)=>sums[j]+=data[j+2]*i.grams/100);
  }
  return {per:sums.map(x=>x/d.servings),missing,refs,ready:!!count&&d.servings>=1&&d.servings<=30&&Number.isInteger(d.servings)};
}
function nutrition(d,goal=0){
  const {per,missing,refs,ready}=estimate(d);
  const units=['kcal','g','g','g','g','mg'];
  return `<div class="stack"><div class="between"><h3>每份营养</h3><small>${ready?('共 '+d.servings+' 份 · '+(missing.length?'仅已知项':'估算值')):'请补全重量和份数'}</small></div>
  <div class="metrics">${['热量','蛋白质','碳水化合物','脂肪','膳食纤维','钠'].map((k,j)=>`<div><small>${k}</small><b>${ready?per[j].toFixed(j===0||j===5?0:1):'—'} <span>${units[j]}</span></b></div>`).join('')}</div>
  ${missing.length?`<div class="warm">未计入 ${esc(missing.join('、'))}。请核对生熟、克数和额外调料。</div>`:''}
  ${goal>0&&ready?`<div class="hint">每份蛋白质${per[1]<goal?'距目标还差 '+(goal-per[1]).toFixed(1)+' g':'已达到目标'}${missing.length?'（仅已知项）':''}</div>`:''}
  <details><summary>数据来源与计算方法</summary><p class="sub">按 USDA 每 100 克可食重量乘以克数 / 100，合计后均分。未自动计入损耗和额外调料。以下依次为 kcal、蛋白质、碳水、脂肪、纤维（g）及钠（mg）。</p>${[...refs].map(i=>`<p class="sub"><a target="_blank" rel="noopener noreferrer" href="https://fdc.nal.usda.gov/food-details/${foods[i][1]}/nutrients">${foods[i][0]} · ${foods[i][1]}</a>　${foods[i].slice(2).join(' / ')}</p>`).join('')}</details></div>`;
}
// 用菜谱中的主要食材组合示意图，不把配图当成识别依据。
function plate(d){
  const names=d.ingredients.map(i=>i.name).join(' ');
  const tomato=/番茄|西红柿/.test(names),egg=/蛋/.test(names),meat=/鸡胸|猪肉|牛肉|排骨|三文鱼/.test(names);
  const veg=/绿|椒|西兰花|菜|豆|葱|瓜|菠菜/.test(names);
  let pieces='';
  for(let j=0;j<10;j++){
    const angle=j*137,rad=12+j*3.7;
    const x=110+Math.cos(angle*Math.PI/180)*rad,y=77+Math.sin(angle*Math.PI/180)*rad*.8;
    const red=tomato&&j%3===0;
    const color=red?'#ea5436':veg&&j%3===1?'#67a048':egg?'#f4bd42':meat?'#d78b55':'#f0ad51';
    pieces+=`<g transform="translate(${x} ${y}) rotate(${angle})"><rect x="-17" y="-12" width="36" height="26" rx="${red?13:8}" fill="${color}" stroke="#fff6" stroke-width="2"/><path d="M-10-5h14" stroke="#fff9" stroke-width="3" stroke-linecap="round"/></g>`;
  }
  return `<svg class="plate" viewBox="0 0 220 150" aria-label="食材配色示意图" role="img"><ellipse cx="110" cy="81" rx="78" ry="62" fill="#946d462b"/><ellipse cx="110" cy="74" rx="77" ry="62" fill="#fffdf6"/><ellipse cx="110" cy="75" rx="66" ry="51" fill="#fcf0d9" stroke="#c8d7b4" stroke-width="2"/>${pieces}<path d="M192 34l16 91M197 31l17 94" stroke="#93634b" stroke-width="4" stroke-linecap="round"/></svg>`;
}
function recipeImage(d){
  if(d.image)return `<img class="pic" loading="lazy" src="${esc(d.image)}" alt="">`;
  if(!d.region)return `<span class="pic emptyPic">${plate(d)}</span>`;
  const area=d.region.split(' · ')[0];
  return `<span class="pic regionArt" style="--hue:${area.charCodeAt(0)*137%360}">${esc(area)}</span>`;
}
function cards(ids){
  return ids.map(id=>{
    const d=find(id),{per,ready,missing}=estimate(d),liked=book.favorites.includes(id);
    return `<article class="card"><button class="cardMain" data-open="${id}">
    ${recipeImage(d)}
    <span class="info"><b>${esc(d.name)}</b><small>${icon('clock')}${d.minutes} 分钟 ${icon('fire')}${ready&&!missing.length?Math.round(per[0])+' kcal':'待补营养'}</small></span></button>
    ${btn('like',icon('heart'),'like '+(liked?'liked':''),`data-id="${id}" aria-label="${liked?'取消收藏':'收藏'}${esc(d.name)}" aria-pressed="${liked}"`)}</article>`
  }).join('')||'<p class="empty">这里还没有菜谱。试试换个关键词，或录入一道拿手菜。</p>';
}
const footnote='<small>热量按每份估算，点开可查看食材与计算依据。</small>';
function refresh(){
  if(view==='home')$('picks').innerHTML=cards(picks)+footnote;
  if(view==='library'){
    const query=$('search').value.trim(),region=$('region').value;
    const ids=Object.keys(dishes()).filter(id=>{
      const d=find(id);
      return (filter==='全部'||(filter==='我收藏的'&&book.favorites.includes(id))||(filter==='我录入的'&&book.dishes[id])||filter===d.category)
        &&(!region||d.region===region)
        &&[d.name,d.region||'',...d.ingredients.map(i=>i.name)].some(n=>n.includes(query));
    });
    $('dishCount').textContent=ids.length+' 道';
    $('list').innerHTML=cards(ids)+(ids.length?footnote:'');
  }
  if(view==='plan')plans();
}
function navigate(key){
  const previous=view;
  stopListening();view=key;page.innerHTML='';page.hidden=key==='home';$('home').hidden=!page.hidden;
  const links=Object.entries(tabs).map(([k,[i,n]])=>`<button data-page="${k}" class="${k===key?'active':''}" ${k===key?'aria-current="page"':''}>${icon(i)}${n}</button>`);
  links.splice(2,0,btn('scan',icon(standalone?'plus':'camera')+(standalone?'记一餐':'拍照'),'navScan'));
  links.push(btn('myKitchen',icon('person')+'我的','navMine'+(key==='plan'?' active':'')));
  $('nav').innerHTML=links.join('');
  if(key==='home')dailySummary();
  if(key==='library'){
    const cats=['全部','我收藏的','我录入的',...new Set(Object.values(dishes()).map(d=>d.category))];
    if(!cats.includes(filter))filter='全部';
    const areas=[...new Set(Object.values(menu).map(d=>d.region).filter(Boolean))];
    page.innerHTML=`<div class="sectionHead between"><h2>菜谱本</h2><small id="dishCount" aria-live="polite"></small>${window.LittleShi?btn('aiRecipe',LittleShi.mark+'找做法','soft'):''}</div>
    <div class="stack"><div class="librarySearch">
      <input id="search" type="search" placeholder="菜名、食材或地区" aria-label="搜索菜谱">
      <select id="region" aria-label="按菜系和地区筛选"><option value="">全部地区</option>
        ${areas.map(area=>`<option>${esc(area)}</option>`).join('')}</select>
    </div><div class="tabs">${cats.map(c=>btn('filter',esc(c),filter===c?'active':'')).join('')}</div><div class="cards" id="list"></div></div>`;
    $('region').onchange=refresh;
    $('search').oninput=refresh;
  }
  if(key==='fitness'){selectedDay='';fitness()}
  refresh();window.scrollTo(0,0);
  if(previous!==key&&matchMedia('(max-width:700px) and (prefers-reduced-motion:no-preference)').matches){
    const order=Object.keys(tabs),offset=order.indexOf(key)>order.indexOf(previous)?12:-12;
    const content=key==='home'?$('home'):page;
    content.animate([{opacity:.65,transform:`translateX(${offset}px)`},{opacity:1,transform:'none'}],
      {duration:220,easing:'cubic-bezier(.2,.75,.25,1)'});
  }
}
function detail(d){
  current=d;
  const liked=book.favorites.includes(d.id);
  popup(d.name,`${d.image?`<img class="cover" alt="${esc(d.name)}" src="${esc(d.image)}">`:''}
    <div class="between"><span>${esc(d.region||d.category)} · ${d.minutes} 分钟 · ${d.servings} 人份</span>${btn('like',icon('heart'),liked?'liked circle':'circle',`data-id="${d.id}" aria-label="收藏" aria-pressed="${liked}"`)}</div>
    ${window.LittleShi?'<div class="recipeOptions" id="aiDishTools"></div>':''}
    ${d.note?`<div class="warm">${icon('heart')}　${esc(d.note)}</div>`:''}
    ${nutrition(d)}
    <div class="grid2">${btn('analyze','调整用量','ghost')}${btn('logDish',icon('plus')+'记一份','soft')}</div>
    <details><summary>食材清单 · ${d.ingredients.length} 项</summary>${ingredientList(d)}</details>
    <h3>烹饪步骤</h3><ol>${d.steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol>
    <div class="row wrapline ${window.LittleShi?'recipeOptions':''}">${d.link?`<a href="${esc(d.link)}" target="_blank" rel="noopener noreferrer">原视频 ↗</a>`:''}
      <a href="https://www.douyin.com/search/${encodeURIComponent(d.name+' 做法')}" target="_blank" rel="noopener noreferrer">去抖音找做法 ↗</a>
      ${standalone?'':btn('variation','换个做法','soft')}${book.dishes[d.id]?btn('delete','删除','danger'):''}</div>
    <div class="actions">${btn('modify',menu[d.id]?'另存':'编辑','ghost')}${btn('schedule','计划','soft')}${btn('cook',icon('cook')+'开始烹饪','primary')}</div>`);
  if(window.LittleShi){
    const tools=$('aiDishTools');
    const ask=document.createElement('button');
    ask.className='askDish';ask.innerHTML=LittleShi.mark+'换个做法';
    ask.onclick=()=>LittleShi.open('给我两种不同的「'+d.name+'」做法。');
    tools.append(ask,LittleShi.reader(d.name+'。'+d.steps.join('。'),'读做法'));
  }
}
function ingredientList(d){
  return d.ingredients.map(i=>`<div class="between line"><span>${esc(i.name)}</span><b>${i.grams?i.grams+' g':'待确认'}</b></div>`).join('');
}
function matchFood(name){
  const normalized=name.trim();
  const exact=foods.findIndex(f=>f[0]===normalized);
  if(exact>=0)return exact;
  const aliases={'米饭':1,'熟米饭':1,'白米饭':1,'西兰花':2,'番茄':4,'西红柿':4,'鸡蛋':5,'蛋清':6,'烤三文鱼':7,'生红薯':11,'红薯':11,'菠菜':12,'胡萝卜':13,'红甜椒':14,'菜花':15,'熟鹰嘴豆':16,'香蕉':17,'苹果':18,'牛油果':19,'熟鸡胸肉':0};
  if(normalized==='盐')return 20;
  if(normalized==='糖')return 21;
  return Object.hasOwn(aliases,normalized)?aliases[normalized]:null;
}
function appendRow(i={}){
  const row=document.createElement('div');row.className='ingredient';
  const food=i.food??matchFood(i.name||'');
  row.innerHTML=`<input aria-label="食材名称" placeholder="食材名称" list="foodlist" maxlength="50" required value="${esc(i.name)}">
    <input aria-label="整道菜克数" type="number" min="0.01" max="50000" step="any" placeholder="克数" value="${i.grams??''}">
    <select aria-label="匹配营养条目"><option value="">未匹配 · 不计入</option>${foods.map(([n],j)=>`<option value="${j}" ${j===food?'selected':''}>${n}</option>`).join('')}</select>
    ${btn('remove',icon('close'),'circle','aria-label="移除食材"')}`;
  const [name,,pick]=row.children;
  name.oninput=()=>pick.value=matchFood(name.value)??'';
  pick.onchange=()=>{if(pick.value!==''&&!name.value.trim())name.value=foods[pick.value][0]};
  $('rows').append(row);
}
function entries(){
  return [...$('rows').children].map(row=>{
    const [name,g,pick]=row.children;
    return {name:name.value.trim(),grams:g.validity.valid&&g.valueAsNumber>0?g.valueAsNumber:null,food:pick.value===''?null:+pick.value};
  });
}
function calculate(){
  const ingredients=entries(),servings=$('servings').valueAsNumber;
  $('calc').innerHTML=nutrition({ingredients,servings},Number($('goal')?.value||0));
  return {ingredients,servings};
}
function rows(){
  return `<div><div class="between"><h3>食材与用量</h3>${btn('add',icon('plus')+'加食材')}</div>
  <p class="sub">整道菜用量（克），请核对生熟状态</p><div id="rows"></div></div>`;
}
function bindRows(d){
  d.ingredients.forEach(appendRow);
  $('rows').oninput=calculate;$('rows').onchange=calculate;$('servings').oninput=calculate;
  calculate();
}
function fitness(){
  page.innerHTML=`<div class="sectionHead between"><h2>饮食与运动</h2><div class="journalActions">
    ${btn('trends',icon('fit')+'趋势','soft')}${btn('coach',icon('star')+'下一餐','soft')}</div></div>
    <section class="split health"><div id="diary" class="panel stack"></div><div id="goals" class="panel stack"></div></section>`;
  diary();updateGoals();
}
function adjustDish(d){
  popup('调整用量',`<div class="between"><h3>${esc(d.name)}</h3>
    <label>份数<input type="number" id="servings" min="1" max="30" value="${d.servings}"></label></div>
    ${rows()}<div id="calc"></div>
    ${standalone?'':`<details><summary>按食材选菜</summary>
      <label>每份蛋白质目标（g）<input type="number" id="goal" min="0" placeholder="可选"></label>
      <label class="check"><input type="checkbox" id="buy">允许补买食材</label>
      ${btn('use','用这些食材选菜','soft')}</details>`}
    <div class="actions">${btn('detail','返回菜谱','ghost')}${btn('logAdjusted','按一份记餐','primary')}</div>`);
  bindRows(d);
  if($('goal'))$('goal').oninput=calculate;
}
function edit(d={},advice='',photo=null,previews=[],back=null){
  const cats=['家常菜','轻食','主食','早餐','汤羹','甜点'];
  popup(advice?'小食的菜谱草稿':d.id?'编辑菜谱':'录入菜谱',`<form id="editor" class="stack">${back?flowSteps(2):''}
    ${advice?`<div class="summary">${photo&&(back?scanPreview:previewURL)?`<img src="${back?scanPreview:previewURL}" alt="原图">`:plate(d)}<div><h3>${esc(d.name)}</h3><small>${d.minutes} 分钟 · ${d.servings} 人份 · ${d.steps.length} 步</small><p>${esc(d.note)}</p></div></div>
    ${previews.length?`<div class="film">${previews.map((v,j)=>`<img src="data:image/jpeg;base64,${v}" alt="采样画面 ${j+1}">`).join('')}</div>`:'' }
    <div class="warm">${esc(advice)}<br>请核对食材、过敏原、用量与火候。模型可能看错或漏掉细节。</div>`:''}
    <label>菜名<input id="dishName" required maxlength="60" placeholder="给这道菜起个名字" value="${esc(d.name)}"></label>
    <div class="grid3"><label>分类<select id="category">${cats.map(c=>`<option ${c===d.category?'selected':''}>${c}</option>`).join('')}</select></label>
    <label>用时（分）<input id="minutes" type="number" min="1" max="1440" value="${d.minutes||15}" required></label>
    <label>份数<input id="servings" type="number" min="1" max="30" value="${d.servings||2}" required></label></div>
    <label>配图（可选，最多 5 MB）<input id="cover" type="file" accept="image/jpeg,image/png,image/webp"></label>
    ${photo||d.image?`<label class="check"><input id="retain" type="checkbox" ${d.image?'checked':''}>保留原图作为封面</label>`:''}
    ${rows()}<div id="calc"></div>
    <label>烹饪步骤 · 每行一步<textarea id="steps" rows="6" required placeholder="番茄切小块，鸡蛋打散。&#10;锅内热油，倒入蛋液…">${esc(d.steps?.join('\n'))}</textarea></label>
    <label>视频来源（可粘贴抖音分享文案）<input id="source" maxlength="2000" placeholder="收藏链接，供以后跳转查看" value="${esc(d.link)}"></label>
    <label>给家人的一句话<textarea rows="2" id="note" maxlength="300" placeholder="今天的最后一口，留给最喜欢的人。">${esc(d.note)}</textarea></label>
    <div class="actions">${back?btn('backToMeal','返回核对','soft'):advice?btn('retry','换个做法','soft'):''}<button class="primary" id="save">${menu[d.id]?'另存为我的菜谱':'保存菜谱'}</button></div>
  </form>`);
  bindRows(d.ingredients?d:{ingredients:[{}]});
  if(back)modal.querySelector('[data-action="backToMeal"]').onclick=back;
  $('editor').onsubmit=async e=>{
    e.preventDefault();
    const ingredients=entries(),steps=$('steps').value.split('\n').map(s=>s.trim()).filter(Boolean);
    const source=$('source').value.trim(),link=source.match(/https?:\/\/[^\s，。！；、<>"]+/i)?.[0]||null;
    if(source&&!link)return toast('请粘贴含 http 或 https 地址的分享文案。');
    if(!ingredients.length||ingredients.some(i=>!i.name))return toast('至少需要一种食材，请填好名称。');
    if(!steps.length||steps.length>40||steps.some(s=>s.length>500))return toast('请填写 1 到 40 步，每步不超过 500 字。');
    const id=book.dishes[d.id]?d.id:crypto.randomUUID().replaceAll('-','');
    const dish={name:$('dishName').value.trim(),category:$('category').value,minutes:+$('minutes').value,servings:+$('servings').value,ingredients,steps,link,note:$('note').value,image:$('retain')?.checked?d.image||'':''};
    const pic=$('cover').files[0]||($('retain')?.checked?photo:null);
    if(pic?.size>5242880)return toast('请选择 5 MB 以内的照片。');
    const save=$('save');save.disabled=true;
    try{
      if(pic)dish.cover=await new Promise((resolve,reject)=>{
        const f=new FileReader();f.onload=()=>resolve(f.result.split(',')[1]);f.onerror=()=>reject(Error('无法读取封面'));f.readAsDataURL(pic)
      });
      await change(b=>{b.dishes={ [id]:dish,...Object.fromEntries(Object.entries(b.dishes).filter(([k])=>k!==id))};b.checked=[]});
      if(advice&&!back){attach(null);draft=null;$('progress').textContent=''}
      refresh();detail(find(id));toast('已存进我的菜谱');
    }catch(err){report(err)}finally{save.disabled=false}
  }
}
function schedule(){
  popup('安排一餐',`<h3>${esc(current.name)} · ${current.servings} 人份</h3>
    <div class="grid2"><label>日期<input type="date" id="day" value="${today()}" min="${today()}"></label>
    <label>餐次<select id="meal"><option>早餐</option><option>午餐</option><option selected>晚餐</option><option>加餐</option></select></label></div>
    <label>谁来做饭<input id="chef" maxlength="30" placeholder="比如我和爸爸一起"></label>
    ${btn('addPlan','加入计划并更新采购清单','primary')}`);
}
function plans(){
  const sums=new Map();
  const items=book.plans.map((p,index)=>({...p,index})).sort((a,b)=>a.day.localeCompare(b.day)||['早餐','午餐','晚餐','加餐'].indexOf(a.meal)-['早餐','午餐','晚餐','加餐'].indexOf(b.meal));
  const planRows=items.map(p=>{
    const d=find(p.dish);
    if(p.day>=today())d.ingredients.forEach(i=>{
      const v=sums.get(i.name)||{g:0,unknown:false};v.g+=i.grams||0;v.unknown||=!i.grams;sums.set(i.name,v);
    });
    return `<div class="between line"><div><small>${p.day} · ${p.meal} · ${esc(p.chef||'待认领')}</small><br>
    <button data-open="${p.dish}">${esc(d.name)} ${icon('arrow')}</button></div>${btn('removePlan',icon('close'),'circle',`data-index="${p.index}" aria-label="移除计划"`)}</div>`;
  }).join('');
  const shopping=[...sums].map(([name,{g,unknown}])=>`<label class="check line"><input type="checkbox" data-check="${esc(name)}" ${book.checked.includes(name)?'checked':''}>${esc(name)}　${g?+g.toFixed(2)+' g':''}${unknown?' 另有用量待确认':''}</label>`).join('');
  page.innerHTML=`<div class="sectionHead between"><h2>用餐计划</h2><button class="soft" data-page="library">去选菜 ${icon('arrow')}</button></div>
    <div class="split"><div class="panel stack"><h3>约好一起吃</h3><div>${planRows||'<p class="empty">在菜谱里点「加入计划」，约定下一餐吧。</p>'}</div></div>
    <div class="panel stack"><h3>采购清单</h3><small>合并今天及之后计划中的同名食材。</small><div>${shopping||'<p class="sub">还没有需要采购的食材。</p>'}</div></div></div>
    <h2 class="sectionHead">食光记忆</h2><div class="panel">${book.history.map(h=>`<div class="line"><small>${h.day}　</small>${dishes()[h.dish]?`<button data-open="${h.dish}">${esc(h.name)}</button>`:esc(h.name)}<p>${esc(h.note)}</p></div>`).join('')||'<p class="empty">完成第一次烹饪，就能在这里留下回忆。</p>'}</div>`;
}
let step=0,timer,remaining=0,until=0;
function stopTimer(){clearInterval(timer);timer=null;until=0}
function showTime(){
  if(!$('time'))return;
  $('time').textContent=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');
  $('pause').textContent=timer?'暂停':'继续';
  $('pause').disabled=!remaining||(!timer&&!until);
}
function drawStep(){
  stopTimer();
  const text=current.steps[step],match=text.match(/(\d+)\s*(分钟|秒)/);
  remaining=match?Math.min(86400,+match[1]*(match[2]==='秒'?1:60)):60;
  $('length').value=remaining;
  $('part').innerHTML=`<div class="between"><b>第 ${step+1} 步 / 共 ${current.steps.length} 步</b><small>${step===0?'一起开始吧。':step===current.steps.length-1?'快好啦，准备开饭！':'慢慢来，不着急。'}</small></div>
  <div class="track"><div style="width:${(step+1)*100/current.steps.length}%"></div></div><p>${esc(text)}</p>`;
  if(window.LittleShi){
    LittleShi.stop();
    $('part').append(LittleShi.reader('第'+(step+1)+'步。'+text,'读这一步'));
  }
  $('prev').disabled=!step;$('next').textContent=step===current.steps.length-1?'完成烹饪 ✓':'下一步 →';
  $('timeMsg').textContent='切换步骤将重置计时。';showTime();
}
function cookAction(a){
  if(a==='prev'||a==='next'){
    if(a==='prev'&&!step)return toast('已经是第一步啦。');
    if(a==='next'&&step===current.steps.length-1){
      popup('开饭啦！',`<div class="warm">今天亲手做了「${esc(current.name)}」，记下这一餐吧。</div>
      <label>这顿饭有什么值得记住的？<textarea id="memory" maxlength="300" placeholder="家人喜欢的口味、下次的改进…"></textarea></label>
      ${btn('finish','存入食光记忆','primary')}${btn('backCook','回到最后一步','soft')}`);return;
    }
    step+=a==='next'?1:-1;drawStep();return;
  }
  if(a==='pause'||a==='resume'){
    if(!until)return toast('请先开始计时。');
    if(a==='pause'){
      clearInterval(timer);timer=null;showTime();$('timeMsg').textContent='已暂停';return;
    }
    if(timer)return;
  }else{
    if(!$('length').reportValidity())return;
    remaining=+$('length').value;
  }
  stopTimer();until=Date.now()+remaining*1000;
  $('timeMsg').textContent='计时中 · 切换步骤会重置';
  timer=setInterval(()=>{
    remaining=Math.max(0,Math.ceil((until-Date.now())/1000));
    if(!remaining){stopTimer();$('timeMsg').textContent='时间到！请查看火候。';toast('时间到，记得看一下锅里！')}
    showTime();
  },200);showTime();
}
function cook(index=0){
  step=index;
  popup(current.name,`<div class="stack step" aria-live="polite" id="part"></div>
    <div class="grid2">${btn('prev','← 上一步','ghost','id="prev"')}${btn('next','下一步','primary','id="next"')}</div>
    <div class="hint stack"><div class="between">${btn('voiceCook',icon('mic')+'语音控制','secondary','aria-pressed="false"')}<small>${standalone?'本机识别':'也可以用键盘 ← →'}</small></div>
    <div>说「下一步」「上一步」或「开始计时」<br>也可说「暂停」「继续」「关闭麦克风」<div id="heard" role="status"></div></div></div>
    <div class="between"><b id="time"></b><small id="timeMsg" role="status"></small></div>
    <div class="row"><input type="number" id="length" aria-label="计时秒数" required min="1" max="86400" style="max-width:110px">秒 ${btn('startTime','开始计时','soft')}${btn('pause','暂停','ghost','id="pause"')}</div>
    <details><summary>查看本次食材</summary>${ingredientList(current)}</details>`);
  drawStep();
}
document.addEventListener('keydown',e=>{
  if(modal.open&&$('part')&&!e.repeat&&e.target.tagName!=='INPUT'&&['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();cookAction(e.key==='ArrowLeft'?'prev':'next');
  }
});
function attach(f){
  if(previewURL)URL.revokeObjectURL(previewURL);
  draft=null;$('progress').textContent='';attachment=f;previewURL=null;$('attached').hidden=!f;$('attached').innerHTML='';
  if(f){
    const photo=f.type.startsWith('image/');
    if(photo)previewURL=URL.createObjectURL(f);
    $('attached').innerHTML=(photo?`<img src="${previewURL}" alt="照片预览">`:icon('video'))+`<span>${esc(f.name)}</span>`+btn('detach',icon('close'),'circle','aria-label="移除附件"');
  }
}
function promptFor(msg){
  if(pending)return toast("上一份菜谱还在生成中。");
  if(modal.open)closeModal();
  navigate('home');$('prompt').value=msg.slice(0,1600);$('prompt').focus();
}
let pending=false,draft=null;
function showDraft(){
  const {dish,advice,photo,previews}=draft;
  edit(dish,advice,photo,previews);
}
function checkDraft(dish,advice){
  for(const i of dish.ingredients){
    if(/^鸡蛋/.test(i.name)&&i.grams&&i.grams<10){i.grams=null;advice+=' 鸡蛋请按去壳重量填写。'}
    if(/^(食用|细|海|食)?盐$/.test(i.name)&&i.grams>dish.servings){
      i.grams=null;advice+=' 模型建议的盐量偏高，已留空，请自行确认。';
    }
  }
  if(dish.steps.slice(0,-1).some(s=>/即可食用|完成装盘|即可享用|即可上桌/.test(s)))advice+=' 装盘后仍有步骤，请特别检查顺序。';
  return advice;
}
async function suggest(extra=''){
  if(pending)return;
  stopListening();
  const raw=$('prompt').value.trim();
  if(!raw&&!attachment)return toast('先告诉小食你有什么食材吧。');
  if(/https?:\/\//i.test(raw)&&!attachment)return toast('链接可在「录入菜谱」里收藏。分析内容请上传有权使用的视频。');
  const data=new FormData(),file=attachment;
  data.append('model',file?routes.vision:routes.text);
  data.append('request',[raw,book.preference&&'家庭口味：'+book.preference,extra].filter(Boolean).join('\n'));
  if(file)data.append('media',file);
  const video=file&&!file.type.startsWith('image/');
  if(video&&providers.find(m=>m.id===routes.vision)?.video===false){
    $('progress').innerHTML='所选模型仅支持单张照片。'+btn('models','切换模型','soft');
    return;
  }
  pending=true;
  $('ask').querySelectorAll('button,textarea').forEach(el=>el.disabled=true);
  $('send').disabled=true;$('send').textContent='整理中…';
  $('progress').textContent=video?'正在本机提取画面和旁白，请稍候…':file?'小食正在看图、整理做法…':'小食正在搭配食材、整理步骤…';
  try{
    const {dish,seen,frames,transcript,previews}=await api('suggest',{method:'POST',body:data});
    let advice=(video?`分析了 ${frames} 帧。旁白：${transcript||'未识别到，以下仅按画面推测'}。`:'')+(seen||'根据你的要求整理，可修改后保存。');
    advice=checkDraft(dish,advice);
    draft={dish,advice,previews,photo:video?null:file};
    $('progress').innerHTML=btn('draft','已生成「'+esc(dish.name)+'」，查看草稿 →');
    if(view==='home'&&!modal.open&&!document.hidden)showDraft();else toast('菜谱已生成，回首页查看。');
  }catch(err){$('progress').textContent=err.message==='Failed to fetch'?'连接中断，请检查本机服务。':err.message}
  finally{pending=false;$('ask').querySelectorAll('button,textarea').forEach(el=>el.disabled=false);$('send').innerHTML=icon('star')+'生成菜谱'}
}


async function action(b){
  const {id,index,page:target,open,action:a}=b.dataset;
  if(target)return navigate(target);
  if(open)return detail(find(open));
  switch(a){
    case 'close':return closeModal();
    case 'edit':return edit();
    case 'modify':return edit(current);
    case 'delete':return popup('删除这道菜？',`<p>「${esc(current.name)}」和关联计划将一并移除。过去的食光记忆会保留。</p>${btn('confirmDelete','确认删除','danger')}${btn('detail','保留菜谱','soft')}`);
    case 'confirmDelete':
      await change(k=>{delete k.dishes[current.id];k.favorites=k.favorites.filter(x=>x!==current.id);k.plans=k.plans.filter(x=>x.dish!==current.id);k.checked=[]});
      closeModal();refresh();return toast('已删除菜谱');
    case 'detail':return detail(current);
    case 'like':{
      const liked=book.favorites.includes(id);
      await change(k=>k.favorites=liked?k.favorites.filter(x=>x!==id):[id,...k.favorites]);
      refresh();if(modal.open){b.classList.toggle('liked',!liked);b.setAttribute('aria-pressed',!liked)}
      return toast(liked?'已取消收藏':'已收藏，在「菜谱本」里等你。');
    }
    case 'filter':filter=b.textContent;document.querySelectorAll('.tabs button').forEach(x=>x.classList.toggle('active',x===b));return refresh();
    case 'random':{
      const ids=Object.keys(dishes()).filter(x=>x!==current?.id);
      return detail(find(ids[Math.floor(Math.random()*ids.length)]));
    }
    case 'add':appendRow();return calculate();
    case 'remove':b.parentElement.remove();return calculate();
    case 'analyze':return adjustDish(current);
    case 'logAdjusted':{
      const d=calculate(),result=estimate(d);
      if(!result.ready||result.missing.length)return toast('请核对份数、食材和重量。');
      return logDish({...d,name:current.name});
    }
    case 'use':{
      const {ingredients,servings}=calculate();
      if(!Number.isInteger(servings)||servings<1||servings>30||!ingredients.some(i=>i.name))return toast('请先填好食材和份数。');
      return promptFor(`${servings}人份，有${ingredients.filter(i=>i.name).map(i=>i.name+(i.grams?i.grams+'克':'')).join('、')}。${$('buy').checked?'可少量补买。':'不要补买。'}${+$('goal').value>0?'每份蛋白质目标'+$('goal').value+'克。':''}`);
    }
    case 'myKitchen':return kitchenMenu();
    case 'kitchenLink':
      closeModal();
      return navigate(id);
    case 'family':
      return popup('我家的口味',`<label>家人喜欢的味道与忌口<textarea id="preference" rows="4" maxlength="300" placeholder="比如少油、清淡、不吃香菜">${esc(book.preference)}</textarea></label>
        <p class="sub">保存后会随每次生成请求交给本机模型。模型可能遗漏限制，食物过敏需自己复核。随机选菜不筛除忌口。</p>${btn('prefs','记住这些偏好','primary')}`);
    case 'prefs':await change(k=>k.preference=$('preference').value.trim());closeModal();return toast('记住了，下次生成时会参考。');
    case 'schedule':return schedule();
    case 'addPlan':
      if(!$('day').value||!$('day').reportValidity())return toast('请选择今天或以后的日期。');
      await change(k=>{k.plans.push({dish:current.id,day:$('day').value,meal:$('meal').value,chef:$('chef').value.trim()});k.checked=[]});
      closeModal();navigate('plan');return toast('这一餐安排好啦。');
    case 'removePlan':await change(k=>{k.plans.splice(+index,1);k.checked=[]});return refresh();
    case 'cook':return cook();
    case 'backCook':return cook(current.steps.length-1);
    case 'prev':case 'next':case 'startTime':return cookAction(a);
    case 'pause':return cookAction(timer?'pause':'resume');
    case 'finish':
      await change(k=>{
        k.history.unshift({dish:current.id,name:current.name,day:today(),note:$('memory').value.trim()});
        const pos=k.plans.findIndex(p=>p.dish===current.id&&p.day===today());
        if(pos>=0){k.plans.splice(pos,1);k.checked=[]}
      });
      closeModal();navigate('plan');return toast('这一餐已记下，辛苦啦！');
    case 'photo':case 'clip':return $(a).click();
    case 'detach':return attach(null);
    case 'mic':return microphone(b,$('progress'),'text');
    case 'voiceCook':if(standalone&&!window.MealSpeech)return toast('语音控制需要连接电脑。');return microphone(b,$('heard'),'cook');
    case 'draft':return showDraft();
    case 'retry':closeModal();return suggest('请换一个做法，不要重复'+draft.dish.name);
    case 'aiRecipe':{
      const dish=$('search').value.trim().slice(0,60);
      return LittleShi.open(dish?'给我两种不同的「'+dish+'」做法。':'用家常食材，推荐两道 20 分钟内能做好的菜。');
    }
    case 'variation':if(standalone)return toast('连接电脑后可以使用 AI 换做法。');return promptFor('我想做'+current.name+'，请用不同于以下步骤的做法：'+current.steps.join(' '));
    case 'example':return promptFor(b.dataset.text);
    default:return mealAction(a,b,id);
  }
}
async function status(){
  if(standalone){$('model').textContent='手机独立模式 · 联网前确认';return}
  const s=await api('status');providers=s.providers||[];voiceReady=s.voice;$('modelsBtn').disabled=false;
  $('model').classList.toggle('on',s.model);
  $('model').textContent=(s.model?'本机 Qwen 在线':'本机模型未就绪')+(s.voice?' · 中文语音可用':' · 未装语音模型');
  if(!s.model)setTimeout(()=>status().catch(report),12000);
}
async function init(){
  $('new').innerHTML=icon('plus')+'录入菜谱';
  const hour=new Date().getHours();
  $('hello').innerHTML=icon('sun')+(hour<6?'夜深了':hour<11?'早上好':hour<14?'中午好':hour<18?'下午好':'晚上好')+'，记得好好吃饭';
  if(window.DeviceJournal)await DeviceJournal.ready;
  appearance.restore();setupMeals();window.LittleShi?.setup();dailyTip();
  $('inputs').innerHTML=[['mic','语音'],['photo','拍照'],['clip','视频']].map(([a,t])=>btn(a,icon(a==='photo'?'camera':a==='clip'?'video':a)+'<span>'+t+'</span>','',`aria-label="${t}" title="${a==='clip'?'上传有权使用的 MP4 / MOV，2 分钟内、最多 50 MB':a==='photo'?'拍照或上传照片，最多 5 MB':'语音输入'}"`)).join('');
  $('send').innerHTML=icon('star')+'生成菜谱';
  $('suggestions').innerHTML='<span>试试</span>'+[['clock','快手晚餐','两个人的家常晚餐，15 分钟内做好。'],['leaf','减脂轻食','来一份少油的减脂轻食，蔬菜多一些。'],['fire','高蛋白','想用鸡胸肉、米饭和蔬菜做一份高蛋白训练餐。']].map(([i,t,msg])=>btn('example',icon(i)+t,'',`data-text="${msg}"`)).join('');
  $('foodlist').innerHTML=foods.map(([n])=>`<option value="${n}"></option>`).join('');
  $('ask').onsubmit=e=>{e.preventDefault();suggest()};
  $('prompt').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();suggest()}};
  for(const id of ['photo','clip'])$(id).onchange=e=>{
    const file=e.target.files[0];e.target.value='';
    if(!file)return;
    if(file.size>(id==='photo'?5:50)*1048576)return toast(id==='photo'?'照片请控制在 5 MB 内。':'请使用 50 MB、2 分钟以内的视频。');
    attach(file);
  };
  book=await api('book');navigate('home');
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');if(b)action(b).catch(report);
  });
  document.addEventListener('change',async e=>{
    const name=e.target.dataset.check;if(!name)return;
    try{await change(k=>k.checked=e.target.checked?[...k.checked,name]:k.checked.filter(n=>n!==name))}
    catch(err){e.target.checked=!e.target.checked;report(err)}
  });
  await status();
}
init().catch(report);

