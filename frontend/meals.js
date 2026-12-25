'use strict';
// 手机未连接电脑时使用独立的本机数据。电脑与手机不在后台自动合并。
const standalone=location.hostname==='appassets.androidplatform.net';
const localKey=key=>'sg-'+(standalone?'local-':'')+key;
function readLocal(key,fallback){
  const raw=localStorage.getItem(localKey(key));
  return raw?JSON.parse(raw):fallback;
}
function remember(key,value){
  try{localStorage.setItem(localKey(key),JSON.stringify(value))}
  catch{throw Error('本机空间不足，请缩小封面或清理存储后重试。')}
}
const transitions=[standalone?'待制作':'等接单','正在做','开饭啦','已完成'];
const nextLabel=['我来做','做好了','吃完了'];
function offlineApi(path,options){
  const data=typeof options.body==='string'?JSON.parse(options.body):null;
  if(path==='status')return {voice:false,model:false};
  if(path==='book'){
    if(!data)return readLocal('book',{version:0,dishes:{},favorites:[],plans:[],history:[],checked:[],preference:''});
    for(const d of Object.values(data.dishes)){
      if(d.cover){d.image='data:image/jpeg;base64,'+d.cover;delete d.cover}
    }
    data.version++;remember('book',data);return data;
  }
  if(path.startsWith('tickets')){
    const list=readLocal('tickets',[]);
    if(!data)return list.filter(o=>o.status>=0&&o.status<3||o.created.startsWith(today()));
    if(options.method==='POST'){
      if(!list.some(o=>o.id===data.id))list.unshift({...data,status:0,created:today()+'T'+new Date().toTimeString().slice(0,8)});
    }else{
      const order=list.find(o=>o.id===path.split('/')[1]);
      if(!order||order.status!==data.before)throw Error('这份菜单的状态已经变了，请刷新。');
      order.status=data.after;
    }
    remember('tickets',list);return {};
  }
  throw Error('手机当前为独立模式。连接电脑后重新打开食光，即可使用本机 AI。');
}
let featured,picks=[],scanStream,scanJob;
let cart=readLocal('cart',{}),tickets=[],cartId,orderTab='点菜',selection='全部';
const newId=()=>crypto.randomUUID().replaceAll('-','');
function different(ids,last){
  const options=ids.filter(id=>id!==last);
  return options[Math.floor(Math.random()*options.length)]||ids[0];
}
function shufflePicks(){
  const pool=Object.keys(menu).filter(id=>id!==featured);
  const old=picks;
  picks=[];
  while(picks.length<4){
    const id=different(pool,old[picks.length]);
    picks.push(id);pool.splice(pool.indexOf(id),1);
  }
}
function spotlight(){
  featured=different(Object.keys(menu),localStorage.getItem('sg-featured'));
  localStorage.setItem('sg-featured',featured);
  const d=menu[featured],{per,missing}=estimate(d);
  $('feature').innerHTML=`<span class="orbit"></span><span class="orbit inner"></span>
    <button class="heroDish" data-open="${featured}" aria-label="查看${d.name}"><img src="${d.image}" alt="${d.name}"></button>
    <div class="fact">${icon('fire')} <b>${Math.round(per[0])}</b> kcal${missing.length?'*':''}</div>
    <div class="featuredName"><button data-open="${featured}">${d.name}</button>
      ${btn('spotlight',icon('rotate'),'spinDish','title="换一道" aria-label="换一道"')}</div>`;
  $('heroFoot').innerHTML=(standalone?'':btn('quickSample',icon('star')+' 用这道菜试试识别'))+btn('addHero',icon('plus')+' 点这道');
  shufflePicks();
}
function setupMeals(){
  Object.assign(paths,{
    rotate:'M21 11a9 9 0 0 0-15-6L3 8m0-5v5h5M3 13a9 9 0 0 0 15 6l3-3m0 5v-5h-5',
    scan:'M3 8V4h5m8 0h5v4M3 16v4h5m8 0h5v-4M3 12h18M8 9a5 5 0 0 1 8 0M8 15a5 5 0 0 0 8 0',
    order:'M2 18h20M4 15a8 8 0 0 1 16 0zM12 7V4m-2 0h4',
    bag:'M4 8h16l1 13H3zM8 10V6a4 4 0 0 1 8 0v4',minus:'M5 12h14'
  });
  $('modelsBtn').hidden=standalone;$('modelsBtn').disabled=true;updateProviderLabel();
  $('scan').innerHTML=icon('scan')+'拍照看营养';
  $('order').innerHTML=icon('order')+'家人点菜';
  $('assistant').innerHTML=icon('star')+' 小食';
  $('random').innerHTML=icon('rotate')+'换一批';
  $('ideas').innerHTML=icon('cook')+'今天想吃什么？';
  $('scanInput').onchange=e=>{
    const f=e.target.files[0];e.target.value='';
    if(!f||!$('lens')||$('reference'))return;
    if($('pantryReader'))return readPantry(f);
    scanFile(f).catch(report);
  };
  spotlight();
  window.addEventListener('storage',e=>{
    if(e.key===localKey('cart')){cart=readLocal('cart',{});syncCart()}
    if(['profile','work','diary'].some(key=>e.key===localKey(key)))refreshDay();
  });
  let lastDay=today();
  function refreshDay(){
    lastDay=today();
    if(view==='home')dailySummary();
    if(view==='fitness'){diary();updateGoals();drawTrends()}
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDay()});
  setInterval(()=>{if(!document.hidden&&lastDay!==today())refreshDay()},30000);
  if(standalone){
    $('daily').textContent='手机独立模式 · 先点菜，也能手动查营养。';
    $('scan').innerHTML=icon('fit')+'查营养';
    document.querySelector('.askLine').hidden=true;
    document.querySelectorAll('footer button').forEach(b=>b.hidden=true);
  }
  setInterval(()=>{if(view==='orders'&&!document.hidden&&!modal.open)loadTickets().catch(()=>{if($('syncNote'))$('syncNote').textContent='暂时连不上厨房，正在重试…'})},4000);
}
function stopScan(){
  if(scanStream)scanStream.getTracks().forEach(track=>track.stop());
  scanStream=null;
  if(scanJob)scanJob.abort();
  scanJob=null;
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&scanStream){stopScan();if($('lens'))$('lens').innerHTML=btn('camera','重新打开相机','secondary')}
});
addEventListener('pagehide',stopScan);
function scanStart(){
  clearScanPhoto();
  if(standalone)return manualScan();
  popup('看看这一餐',`${flowSteps(0)}<div id="lens" class="lens">
      ${icon('scan')}<strong>让整只餐盘入镜</strong><span>从上方拍，尽量避开阴影和反光</span>
      ${btn('camera',icon('camera')+'打开相机','primary')}</div>
    <div class="grid2">${btn('album','从相册选择','secondary')}${btn('manualScan','手动加食物','soft')}</div>
    <p class="sub">${routes.vision==='local'?'照片只在这台电脑上分析。':'照片将发往 '+esc(routes.vision)+'。'}单张照片看不出准确克数、油和盐，结果可以手动修正。</p>`);
}
async function camera(){
  const area=$('lens');
  if(!area)return;
  if($('pantryReader')){
    if(scanStream||scanJob)return;
    clearScanPhoto();$('pantryReview').replaceChildren();
    area.hidden=false;
  }
  const prompt=document.createElement('span');
  prompt.textContent='请允许相机访问…';
  area.replaceChildren(prompt);
  try{
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1600}},audio:false});
    if(!prompt.isConnected||document.hidden){stream.getTracks().forEach(t=>t.stop());return}
    scanStream=stream;
    area.innerHTML='<video autoplay muted playsinline></video>'+btn('shutter',icon('camera')+($('pantryReader')?'拍下食材':'拍下这一餐'),'primary');
    area.firstChild.srcObject=stream;
  }catch{if(prompt.isConnected)area.innerHTML='<b>相机未开启</b><span>可以选相册，或直接填写食物和克数。</span>'+btn('camera','重试','ghost')}
}
async function compressPhoto(f){
  if(f.size>25*1024*1024)throw Error('照片太大了，请裁剪到 25 MB 以内。');
  const image=await createImageBitmap(f).catch(()=>{throw Error('照片打不开，请用 JPG、PNG 或 WebP。')});
  try{return await capture(image,image.width,image.height)}finally{image.close()}
}
function capture(image,w,h){
  const scale=Math.min(1,1280/Math.max(w,h));
  const c=document.createElement('canvas');c.width=Math.round(w*scale);c.height=Math.round(h*scale);
  const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(image,0,0,c.width,c.height);
  return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(new File([b],'plate.jpg',{type:'image/jpeg'})):reject(Error('没拍清，再试一次。')),'image/jpeg',.86));
}
async function shutter(){
  const v=$('lens').querySelector('video');
  if(!v?.videoWidth)return toast('等取景画面出现再拍哦。');
  const photo=await capture(v,v.videoWidth,v.videoHeight);
  if(!v.isConnected)return;
  if($('reference'))return showReference(photo);
  if($('pantryReader'))return readPantry(photo);
  await scanFile(photo);
}
let scanPreview='',scanPhoto,scanTitle;
function clearScanPhoto(){
  if(scanPreview)URL.revokeObjectURL(scanPreview);
  scanPreview='';scanPhoto=null;
}
function setupReference(photo){
  const panel=$('reference'),area=$('lens');
  function clear(){
    stopScan();clearScanPhoto();
    area.hidden=true;area.replaceChildren();
    $('clearRef').hidden=true;
  }
  async function load(file){
    stopScan();
    const job=scanJob=new AbortController();
    try{
      const image=await compressPhoto(file);
      if(!job.signal.aborted&&panel.isConnected)showReference(image);
    }catch(err){if(!job.signal.aborted)report(err)}
    finally{if(scanJob===job)scanJob=null}
  }
  $('clearRef').onclick=clear;
  $('refAlbum').onclick=()=>$('refInput').click();
  $('refInput').onchange=e=>{
    const file=e.target.files[0];e.target.value='';
    if(file)load(file);
  };
  $('refCamera').onclick=()=>{
    if(scanStream)return;
    clear();area.hidden=false;
    camera();
  };
  panel.ontoggle=()=>{
    if(!panel.open&&!scanPreview)clear();
  };
  if(photo)showReference(photo);
}
function showReference(file){
  stopScan();clearScanPhoto();
  scanPreview=URL.createObjectURL(file);
  $('lens').innerHTML=`<img alt="对照照片" src="${scanPreview}">`;
  $('lens').hidden=false;$('clearRef').hidden=false;
  $('reference').open=true;
}

async function scanFile(f){
  const retry=f===scanPhoto;
  clearScanPhoto();
  popup('正在看这一餐',`${flowSteps(0)}<div class="scanner" id="detect"><img alt="待分析的照片"></div>
    <div role="status" id="scanStatus">正在准备照片…</div>${btn('close','取消','ghost')}`);
  const job=scanJob=new AbortController();
  try{
    const photo=retry?f:await compressPhoto(f);
    if(job.signal.aborted)return;
    scanPhoto=photo;scanPreview=URL.createObjectURL(photo);
    $('detect').firstChild.src=scanPreview;
    $('scanStatus').textContent='小食正在认食物、估份量…';
    const data=new FormData();data.append('photo',photo);data.append('model',routes.vision);
    const result=await api('v1/scan',{method:'POST',body:data,signal:job.signal});
    if(job.signal.aborted)return;
    scanJob=null;
    scanResult(result.title,result.foods);
  }catch(e){
    if(job.signal.aborted)return;
    scanJob=null;
    popup('暂时没认出来',`${scanPhoto?`<img class="retryImage" src="${scanPreview}" alt="待核对的照片">`:''}
      <div class="warm">${esc(e.message==='Failed to fetch'?'连接中断了，请检查电脑服务。':e.message)}</div>
      ${scanPhoto?btn('retryPhoto','用原图重试','primary'):''}
      <div class="grid2">${btn('scan','重新拍照','secondary')}${btn('manualScan',scanPhoto?'对照填写':'手动加食物','soft')}</div>`);
  }
}
function flowSteps(active){
  return `<div class="flowSteps" aria-label="菜谱制作进度">${['看照片','核对份量','菜谱草稿'].map((s,i)=>
    `<span ${i===active?'aria-current="step"':''} class="${i<active?'done':''}"><b>${i<active?'✓':i+1}</b>${s}</span>`).join('')}</div>`;
}
function showFoodChoices(row,choices){
  const list=row.querySelector('.foodChoices');
  for(const id of choices){
    const b=document.createElement('button');
    b.type='button';b.className='soft';b.textContent=foods[id][0];
    b.onclick=()=>{
      const select=row.querySelector('select');
      select.value=String(id);
      select.dispatchEvent(new Event('change',{bubbles:true}));
    };
    list.append(b);
  }
}
function manualScan(day=today(),entry=null,photo=null){
  clearScanPhoto();
  // Stored grams are the amount eaten. Restore whole-plate weights for editing.
  const percent=entry?.percent??100;
  const rows=entry?entry.items.map(i=>({food:i.food,name:foods[i.food][0],
    grams:i.whole??+(i.grams*100/percent).toPrecision(14)})):[{}];
  scanResult(entry?.title||'手动记一餐',rows,entry?.day||day,entry,!entry);
  if(!entry){setupReference(photo);foodSearch()}
}
function scanResult(title,ingredients,day=today(),entry=null,reference=false){
  scanTitle=title;
  popup(entry?'编辑饮食':title,`${scanPhoto?flowSteps(1):''}<div class="scanTop">${scanPhoto?`<img src="${scanPreview}" alt="这餐照片">`:icon('bowl')}
     <div><small>${scanPhoto?'图片估算 · 请核对':'本次摄入估算'}</small><div id="energy" aria-live="polite"></div><span id="portionGrams"></span></div></div>
     ${reference?`<details id="reference">
       <summary>${icon('camera')} 拍照或选图对照</summary>
       <p class="sub">照片仅供本次对照，不上传、不存入记录。请手动填写食物和克数。</p>
       <div id="lens" class="lens" hidden></div>
       <input id="refInput" type="file" accept="image/*" hidden>
       <div class="grid2"><button type="button" class="soft" id="refCamera">打开相机</button>
         <button type="button" class="soft" id="refAlbum">从相册选择</button></div>
       <button type="button" id="clearRef" hidden>移除照片</button>
     </details>`:''}
     <div class="between"><h3>盘里的食物</h3>${btn('scanAdd',icon('plus')+'加一项')}</div>
     ${reference?`<div><input type="search" id="foodSearch" aria-label="搜索食物" placeholder="搜索食物，如米饭 200克" autocomplete="off">
       <div id="foodResults" class="foodChoices" aria-live="polite"></div></div>`:'<p class="sub">核对整盘克数，留意油、盐和酱料。</p>'}
     <div id="scanRows"></div>
     ${dateField(day,'mealDay')}
     <div class="portionBox">
       <div class="between"><label for="portion">实际吃了多少？</label><output id="portionText" for="portion">100%</output></div>
       <input type="range" min="1" max="100" step="1" value="100" id="portion">
       <div class="fraction">${[.25,.5,.75,1].map((x,i)=>btn('fraction',['¼ 份','半份','¾ 份','全部'][i],'',`data-frac="${x}"`)).join('')}</div>
     </div>
     <div class="warm" id="overlap" hidden><p id="overlapText"></p>
       <label class="check"><input id="separate" type="checkbox">已核对，各项份量没有重复</label></div>
     <div id="scanFacts"></div><div id="mealHint" class="mealHint"></div>
     <details class="science"><summary>不确定油盐和蔬果怎么搭配？</summary>
       <p>一般成年人全天参考：新鲜蔬菜至少 300 g，深色蔬菜约占一半，鲜果 200–350 g。食盐不超过 5 g，烹调油 25–30 g。酱油等调味品中的盐也要计入。</p>
       <p>照片看不清的配料，请按实际用量、包装标签或称重补录。不要把全天建议量填进这一餐。</p>
       <a href="http://dg.cnsoc.org/article/04/J4-AsD_DR3OLQMnHG0-jZA.html" target="_blank" rel="noreferrer">《中国居民膳食指南（2022）》平衡膳食八准则 ↗</a></details>
     ${scanPhoto?`<p class="sub" id="recipeNote">做法按整盘生成。${routes.text==='local'?'由本机整理。':'核对清单、菜名和口味将发往 '+esc(routes.text)+'。'}不会再次上传照片。</p>`:''}
     <label>餐食名称<input type="text" id="mealTitle" maxlength="80" placeholder="可选，默认按食物命名" value="${esc(title==='手动记一餐'?'':title)}"></label>
     <div class="actions mealActions">${scanPhoto?btn('scanRecipe','这道怎么做','soft','id="makeRecipe"'):''}${btn('logMeal','保存','primary',`id="log" data-id="${esc(entry?.id||'')}"`)}</div>`);
  ingredients.forEach(addScanRow);
  $('portion').value=entry?.percent??100;
  if(entry)$('separate').checked=true;
  else window.MealReminders?.addMealChoice();
  $('mealDay').onchange=updateScan;
  $('portion').oninput=updateScan;
  $('separate').onchange=updateScan;
  $('scanRows').oninput=$('scanRows').onchange=()=>{
    $('separate').checked=false;updateScan();
  };
  updateScan();
}
function foodSearch(){
  const field=$('foodSearch'),list=$('foodResults');
  field.oninput=()=>{
    list.replaceChildren();
    const raw=field.value.trim();
    if(!raw)return;
    const weight=raw.match(/(\d+(?:\.\d+)?)\s*(?:克|g)?$/i);
    const name=raw.slice(0,weight?weight.index:raw.length).trim();
    const query=pantryName(name);
    if(!query){list.textContent='请输入食物名';return}
    if(weight&&(+weight[1]<.1||+weight[1]>10000)){
      list.textContent='重量范围为 0.1–10000 克';return;
    }
    foods.forEach(([title],food)=>{
      if(!title.includes(name)&&!pantryName(title).includes(query))return;
      const button=document.createElement('button');
      button.type='button';button.className='soft';
      button.textContent=title+(weight?' · '+weight[1]+' g':'');
      button.onclick=()=>{
        const rows=$('scanRows');
        let row=[...rows.children].find(el=>!el.querySelector('select').value&&!el.querySelector('input').value);
        if(!row){
          if(rows.children.length>=60)return toast('一餐最多填写 60 项。');
          addScanRow();row=rows.lastElementChild;
        }
        row.querySelector('select').value=food;
        const grams=row.querySelector('input');
        if(weight)grams.value=weight[1];
        field.value='';list.replaceChildren();
        $('separate').checked=false;updateScan();
        if(!weight)grams.focus();
        row.scrollIntoView({block:'nearest'});
      };
      list.append(button);
    });
    if(!list.childElementCount)list.textContent='未找到匹配项，试试更短的食物名';
  };
}
function addScanRow(i={}){
  const el=document.createElement('div');el.className='foodLine';
  el.innerHTML=`<div class="between"><b>${esc(i.name||'添加食物')}</b><small></small></div>
    <div class="foodChoices"></div><div class="row"><select aria-label="匹配食物"><option value="">选择食物 · 未计入</option>${foods.map(([n],x)=>`<option value="${x}" ${x===i.food?'selected':''}>${n}</option>`).join('')}</select>
    <label><input type="number" inputmode="decimal" aria-label="整盘克数" min="0.1" max="10000" step="any" placeholder="克" value="${i.grams??''}"> g</label>
    ${btn('scanRemove',icon('close'),'circle','aria-label="删除食物"')}</div>`;
  if(i.choices?.length)showFoodChoices(el,i.choices);
  $('scanRows').append(el);
}
function mealHint(per,missing,ready){
  if(!ready||missing.length)return '选好每种食物，补上整盘克数，就可以保存了。';
  const day=$('mealDay').value,id=$('log').dataset.id;
  if(!validDay(day))return '请选择今天或更早的日期。';
  const logs=entriesFor('diary',day).filter(m=>m.id!==id);
  const after=Math.round(mealTotals(logs)[0]+per[0]);
  if(day!==today())return '保存后这天共约 '+after+' kcal。';
  const t=personal(logs);
  if(t?.ok){
    const gap=t.pLow-t.protein-per[1];
    const note=after>t.high?'已高于参考区间，下一餐按饥饿感正常吃就好。':
      gap>=1?'距蛋白质参考下限还差约 '+Math.round(gap)+' g，下一餐可搭配豆腐或鸡蛋。':
      gap<=0?'今天的蛋白质已到参考下限，别忘了搭配蔬菜。':'蛋白质已接近参考下限。';
    return '记入后今天约 '+after+' kcal。'+note;
  }
  const note=scanPhoto?'别忘了核对油和酱汁。整盘多 5 g 油，就多约 45 kcal。':'按整盘填重量，再选实际吃下的比例。';
  return '记入后今天约 '+after+' kcal。'+note;
}
function updateScan(){
  const day=$('mealDay').value;
  $('log').textContent=$('log').dataset.id?'保存修改':day===today()?'记入今天':'保存补录';
  if($('rmMeal'))$('rmMeal').closest('label').hidden=day!==today();
  const percent=+$('portion').value,fraction=percent/100;
  $('portion').setAttribute('aria-valuetext',percent+'%');
  $('portionText').textContent=percent+'%';
  $('portion').style.setProperty('--pct',percent+'%');
  modal.querySelectorAll('[data-frac]').forEach(b=>{
    const chosen=+b.dataset.frac===fraction;
    b.classList.toggle('active',chosen);b.setAttribute('aria-pressed',chosen);
  });
  const items=[...$('scanRows').children].map(row=>{
    const [sel,input]=row.querySelectorAll('select,input');
    const food=sel.value===''?null:+sel.value,grams=input.validity.valid&&input.valueAsNumber>0?input.valueAsNumber*fraction:null;
    const label=row.querySelector('b');
    if($('foodSearch'))label.textContent=food===null?'添加食物':foods[food][0];
    const name=label.textContent;
    row.querySelector('small').textContent=grams&&food!==null?Math.round(foods[food][2]*grams/100)+' kcal':food===null?'请选择食物':'请填写克数';
    row.classList.toggle('needsReview',!grams||food===null);
    row.querySelector('.foodChoices').hidden=food!==null;
    return {name,food,grams,whole:input.valueAsNumber};
  });
  // 模型有时会同时返回整份炒饭和其中的配料。保留原行，由用户决定如何拆分。
  const ids=items.map(i=>i.food).filter(id=>id!==null);
  const repeated=ids.some((id,i)=>ids.indexOf(id)!==i);
  const whole=ids.includes(99)&&ids.length>1;
  const review=$('overlap'),confirm=$('separate');
  review.hidden=!whole&&!repeated;
  if(review.hidden)confirm.checked=false;
  $('overlapText').textContent=whole?'炒饭的参考值已包含米饭和配料。请删掉重复项，只保留单独加的配菜。':'有多项匹配了同一种食物，请检查是否重复。';
  const pendingCheck=!review.hidden&&!confirm.checked;
  const {per,missing,ready}=estimate({ingredients:items,servings:1});
  const grams=items.reduce((sum,i)=>sum+(i.grams||0),0);
  $('portionGrams').textContent=pendingCheck?'请先确认是否重复':grams&&items.every(i=>i.grams)?'实际吃下约 '+(+grams.toFixed(1))+' g':'请补全整盘重量';
  $('mealHint').hidden=pendingCheck;
  $('scanFacts').hidden=pendingCheck;
  if($('makeRecipe'))$('makeRecipe').disabled=pendingCheck||!ready||missing.length>0;
  if(pendingCheck){
    $('energy').textContent='待核对';$('log').disabled=true;
    return {items,per,ready:false};
  }
  $('mealHint').textContent=mealHint(per,missing,ready);
  $('energy').innerHTML=`<b>${ready?'约 '+Math.round(per[0]):'—'}</b> kcal ${missing.length?'<small>仅已知项</small>':''}`;
  const fat=per[3],denom=per[1]*4+per[2]*4+fat*9||1;
  $('scanFacts').innerHTML=`<div class="macro">${[1,2,3].map(j=>`<span style="width:${100*per[j]*(j===3?9:4)/denom}%"></span>`).join('')}</div>
    <div class="nutriLine">${['蛋白质','碳水','脂肪'].map((v,j)=>`<div><small>${v}</small><br><b>${ready?per[j+1].toFixed(1):'—'}</b> g</div>`).join('')}</div>
    <div class="sub">膳食纤维 ${ready?per[4].toFixed(1):'—'} g　·　钠 ${ready?Math.round(per[5]):'—'} mg</div>
    ${missing.length?`<div class="warm between">还有 ${missing.length} 项待核对 ${btn('reviewFood','去核对 '+icon('arrow'))}</div>`:''}`;
  $('log').disabled=!ready||missing.length>0||!validDay(day);
  return {items,per,ready:ready&&!missing.length};
}
async function scanRecipe(){
  if(scanJob||!updateScan().ready)return;
  const rows=[...$('scanRows').children].map(row=>({
    food:+row.querySelector('select').value,grams:row.querySelector('input').valueAsNumber
  }));
  const percent=+$('portion').value,separate=$('separate').checked;
  const day=$('mealDay').value,title=$('mealTitle').value;
  const job=scanJob=new AbortController();
  const controls=modal.querySelectorAll('button:not([data-action="close"]),input,select');
  controls.forEach(el=>el.disabled=true);
  $('makeRecipe').textContent='整理做法中…';
  try{
    const data=await api('v1/meal',{method:'POST',signal:job.signal,headers:{'Content-Type':'application/json'},
      body:JSON.stringify({items:rows,percent,separate,recipe:true,title:scanTitle,preference:book.preference,model:routes.text})});
    if(job.signal.aborted)return;
    scanJob=null;
    const back=()=>{
      scanResult(scanTitle,rows.map(row=>({...row,name:foods[row.food][0]})),day);
      $('mealTitle').value=title;
      $('portion').value=percent;$('separate').checked=separate;updateScan();
    };
    const note=`按整盘整理了做法。你选的 ${percent}% 约 ${Math.round(data.nutrition.kcal)} kcal，尚未记账。草稿中的原料和份数可调整。`;
    edit(data.dish,checkDraft(data.dish,note),scanPhoto,[],back);
  }catch(err){
    if(job.signal.aborted)return;
    scanJob=null;
    controls.forEach(el=>el.disabled=false);
    $('makeRecipe').textContent='重试生成';
    updateScan();report(err);
  }
}
function workflowDemo(){
  popup('工作流 API',`<div class="apiBox">
    <strong>用半份米饭试一次</strong>
    <p class="sub">只调用营养计算，不使用模型，不写入记录。</p>
    <label for="apiBody">POST /api/v1/meal</label>
    <textarea id="apiBody" rows="6" spellcheck="false">{
  "items": [
    {"food": 1, "grams": 200}
  ],
  "percent": 50
}</textarea>
    <div class="grid2">${btn('copyApi','复制请求体','soft')}${btn('runApi','运行示例','primary')}</div>
    <output id="apiStatus" role="status">可以改克数和比例，再运行看看。</output>
    <pre hidden id="apiResult"></pre>
    <details><summary>接入其他应用</summary><p class="sub">先用 GET /api/v1/foods 查编号，或向 POST /api/v1/scan 上传 photo。核对后调用上方接口，传入 recipe 为 true 可生成整盘菜谱。冰箱照片使用 POST /api/v1/pantry，核对后用 /api/v1/chat 选菜。独立服务需要 Bearer 令牌。</p></details>
    <div class="between"><a href="/api/v1/foods" target="_blank" rel="noopener">查看食物编号 ↗</a><a href="/api/v1/openapi.json" download="shiguang-openapi.json">下载 OpenAPI ↓</a></div>
    </div>`);
  const field=$('apiBody'),status=$('apiStatus'),result=$('apiResult');
  field.oninput=()=>{result.hidden=true;status.textContent='内容已改动，请重新运行。'};
  modal.querySelector('[data-action="copyApi"]').onclick=async()=>{
    try{await navigator.clipboard.writeText(field.value);toast('请求体已复制')}
    catch{field.select();toast('已选中，请手动复制')}
  };
  modal.querySelector('[data-action="runApi"]').onclick=async e=>{
    const run=e.currentTarget;
    run.disabled=field.disabled=true;
    result.hidden=true;
    try{
      const data=JSON.parse(field.value);
      if(!data||data.recipe||data.model)throw Error('这里只试算营养，请去拍照入口生成做法。');
      status.textContent='正在计算…';
      const res=await fetch('/api/v1/meal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      const value=await res.json();
      if(!res.ok){
        status.textContent=res.status+' · '+(typeof value.detail==='string'?value.detail:'请核对食物编号、克数和比例。');
        result.textContent=JSON.stringify(value,null,2);result.hidden=false;return;
      }
      status.textContent=`吃下 ${value.consumed_g} g · 约 ${Math.round(value.nutrition.kcal)} kcal`;
      result.textContent=JSON.stringify(value,null,2);result.hidden=false;
    }catch(err){status.textContent=err instanceof SyntaxError?'请检查 JSON 格式。':err.message}
    finally{run.disabled=field.disabled=false}
  };
}
function todayMeals(){
  return entriesFor('diary',today());
}
function mealTotals(logs){
  return [0,1,2,3].map(j=>logs.reduce((sum,m)=>sum+m.per[j],0));
}
function dailySummary(){
  const logs=todayMeals(),t=personal(logs),p=readLocal('profile',null);
  const [energy,protein]=mealTotals(logs),kcal=Math.round(energy);
  const percent=t?.ok?Math.min(100,kcal/t.high*100):0;
  const hint=t?.ok?goalNames[p.aim]+'参考 '+t.low+'–'+t.high+' kcal'+(t.extra?' · 已计入运动':'')
    :logs.length?'今天记了 '+logs.length+' 餐，点开可查看明细。':'从第一餐开始，慢慢了解自己。';
  $('dayCard').innerHTML=`<div class="dayRing" style="--pct:${percent}%" aria-hidden="true">${icon(logs.length?'fire':'bowl')}</div>
    <div class="dayBody">
      <div class="dayHead"><b>今日摄入</b><span>${logs.length} 餐</span></div>
      <div class="dayValues"><strong>${kcal}</strong> kcal <span>蛋白质 ${protein.toFixed(1)} g</span></div>
      <div class="dayNote">${hint}</div>
    </div>
    <button class="dayDetail" data-page="fitness" aria-label="查看今日饮食和运动明细">${icon('arrow')}</button>
    ${btn('coach','下一餐','dayLink')}`;
}
function kitchenMenu(){
  popup('我的厨房',`<div class="kitchenLinks">
    ${[['library','book','菜谱本','收藏、搜索和编辑菜谱'],['plan','calendar','用餐计划','谁来做饭、采购清单和食光记忆'],['family','heart','家庭偏好','家人喜欢的味道和忌口']].map(([key,i,n,help])=>
      `<button data-action="${key==='family'?'family':'kitchenLink'}" data-id="${key}">${icon(i)}<span>${n}<small>${help}</small></span>${icon('arrow')}</button>`).join('')}
    <button data-action="backup">${icon('book')}<span>数据备份<small>导出或恢复个人记录</small></span>${icon('arrow')}</button>
    </div>`);
  window.MealReminders?.addEntry(modal.querySelector('.kitchenLinks'));
}
function adjust(id,delta){
  const quantity=(cart[id]||0)+delta;
  if(quantity>30)return toast('每道菜一次最多点 30 份。');
  if(quantity<=0)delete cart[id];else cart[id]=quantity;
  cartId=null;remember('cart',cart);syncCart();
}
function quantity(id){
  const n=cart[id]||0;
  return `<span class="quantity" data-qty="${id}">${n?btn('subtract',icon('minus'),'dec',`data-id="${id}" aria-label="减少一份${esc(find(id).name)}"`)+`<b>${n}</b>`:''}${btn('addDish',icon('plus'),'inc',`data-id="${id}" aria-label="点一份${esc(find(id).name)}"`)}</span>`;
}
function cartLines(){
  return Object.entries(cart).filter(([id])=>dishes()[id]).map(([id,count])=>({dish:id,name:find(id).name,count}));
}
function syncCart(){
  document.querySelectorAll('[data-qty]').forEach(el=>el.outerHTML=quantity(el.dataset.qty));
  const items=cartLines(),n=items.reduce((v,i)=>v+i.count,0);
  const bar=$('basket');
  bar.hidden=!n||view==='orders'&&orderTab==='厨房';
  document.body.classList.toggle('basketOpen',!bar.hidden);
  bar.innerHTML=icon('bag')+`已选 ${items.length} 道 · ${n} 份<span>确认点菜 ${icon('arrow')}</span>`;
  if($('review'))renderReview();
}
function checkout(){
  if(!cartLines().length)return toast('先选一道想吃的菜吧。');
  popup(standalone?'确认本机菜单':'给厨房捎个话',`<div id="review"></div>${standalone?'<p class="hint">仅保存在这台手机，保存后可分享给家人。</p>':''}<label>谁想吃？<input id="guest" value="${esc(readLocal('guest','我'))}" maxlength="24" placeholder="家里人怎么叫你？"></label>
    <label>口味备注<textarea id="requestNote" maxlength="160" rows="2" placeholder="比如少放辣，给妈妈留一份"></textarea></label>
    <div class="actions">${btn('close','再选几道','soft')}${btn('submitOrder',(standalone?'保存菜单 ':'送到厨房 ')+icon('arrow'),'primary','id="place"')}</div>`);
  renderReview();
}
function renderReview(){
  const items=cartLines();let kcal=0,partial=false;
  $('review').innerHTML=items.map(({dish:id,name,count})=>{
    const d=find(id),{per,missing,ready}=estimate(d);
    if(ready)kcal+=per[0]*count;
    if(!ready||missing.length)partial=true;
    return `<div class="between line"><div>${esc(name)}<br><small>${ready?'约 '+Math.round(per[0])+' kcal / 份':'用量待核对'}</small></div>${quantity(id)}</div>`
  }).join('')+`<p class="sub">${items.length?(kcal?'已选菜品约 '+Math.round(kcal)+' kcal'+(partial?'（仅已知项）':''):'暂无可计算的营养数据'):'菜单空了，再选一道吧。'}</p>`;
  $('place').disabled=!items.length;
}
async function sendTicket(){
  const guest=$('guest').value.trim(),items=cartLines();
  if(!guest||!items.length)return toast('留下称呼和想吃的菜吧。');
  cartId??=newId();
  const payload={guest,items,note:$('requestNote').value.trim(),id:cartId};
  const b=$('place');b.disabled=true;
  try{
    await postJson('tickets',payload);
    remember('guest',guest);cart={};cartId=null;remember('cart',cart);
    closeModal();orderTab='厨房';navigate('orders');
    toast(standalone?'菜单已保存在本机，尚未发送。':guest==='我'?'厨房收到啦，等会儿见！':guest+'，厨房收到你的菜单啦！');
  }finally{b.disabled=false}
}
function shareTicket(id){
  const ticket=tickets.find(row=>row.id===id);
  if(!standalone||!ticket||ticket.status===-1)return;
  const lines=['食光 · '+ticket.guest+' 的菜单',...ticket.items.map(i=>i.name+' × '+i.count+' 份')];
  if(ticket.note)lines.push('备注：'+ticket.note);
  popup('分享菜单',`<label>发送内容<textarea id="shareText" rows="6" maxlength="5000">${esc(lines.join('\n'))}</textarea></label>
    <small>确认称呼和备注后再分享。菜单状态只在本机更新。</small>
    <button id="shareNow" class="primary">选择分享方式</button><p role="status" id="shareStatus" class="sub"></p>`);
  $('shareNow').onclick=()=>{
    const field=$('shareText'),text=field.value.trim();
    if(!text)return toast('请填写要分享的内容');
    if(text.length>5000)return toast('菜单太长，请精简后再分享');
    const opened=window.shiGuangAndroid&&prompt('shiguang:share',text)==='opened';
    if(!opened){field.select();$('shareStatus').textContent='无法打开系统分享，请长按选中的文字复制。'}
  };
}
function postJson(path,obj,method='POST'){
  return api(path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(obj)});
}
function kitchenStep(ticket){
  const step=ticket.status,who=ticket.cook||'掌勺人';
  const title=['谁来掌勺？','做好了吗？','给'+who+'留句话'][step];
  const action=['确认接单','喊家人开饭','完成用餐'][step];
  const dishes=ticket.items.map(i=>i.name+' × '+i.count).join('、');
  popup(title,`<form id="ticketStep" class="stack">
    <div class="ticketSummary"><strong>${esc(ticket.guest)}的菜单</strong><p>${esc(dishes)}</p>
      ${ticket.note?`<p>${esc(ticket.note)}</p>`:''}</div>
    ${step===0?`<label>你的称呼<input id="cookName" required maxlength="24" placeholder="家人怎么称呼你？" value="${esc(sessionStorage.getItem('sg-cook')||'')}"></label>`:
      step===1?`<p class="sub">确认后，共用厨房会显示「开饭啦」。</p>`:
      `<label>留言（可选）<textarea id="thankYou" maxlength="100" rows="2" placeholder="哪一口最好吃？"></textarea></label>
       <div class="thanksIdeas">${['辛苦啦，我来洗碗！','今天这顿真香！','下次换我来做。'].map(s=>`<button type="button">${s}</button>`).join('')}</div>`}
    ${step!==1?'<p class="sub">共用这间厨房的家人都能看到。</p>':''}
    <div class="actions">${btn('close','返回','ghost')}<button type="submit" class="primary">${action}</button></div>
  </form>`);
  const form=$('ticketStep');
  for(const b of form.querySelectorAll('.thanksIdeas button'))b.onclick=()=>{$('thankYou').value=b.textContent};
  form.onsubmit=async e=>{
    e.preventDefault();
    const submit=form.querySelector('[type="submit"]');
    if(submit.disabled)return;
    const data={before:step,after:step+1};
    if(step===0){
      data.cook=$('cookName').value.trim();
      if(!data.cook)return toast('请填写称呼');
    }
    if(step===2)data.thanks=$('thankYou').value.trim();
    submit.disabled=true;
    try{
      await postJson('tickets/'+ticket.id,data,'PATCH');
      if(form.isConnected)closeModal();
      if(data.cook)sessionStorage.setItem('sg-cook',data.cook);
      toast(['接单成功，开火吧！','开饭啦！',data.thanks?'留言已送到厨房。':'用餐已完成。'][step]);
    }catch(err){
      if(err.status!==409){submit.disabled=false;report(err);return}
      if(form.isConnected)closeModal();
      toast('家人刚更新了这份菜单，请看最新进度。');
    }
    loadTickets().catch(report);
  };
}
function showOrders(){
  const kitchen=orderTab==='厨房';
  page.innerHTML=`<div class="between sectionHead"><h2>家人点菜</h2><div class="tabs">${['点菜','厨房'].map(t=>btn('switchTab',t,t===orderTab?'active':'')).join('')}</div></div>
    <div class="stack">
      <div class="between"><small id="syncNote"></small>${kitchen?btn('reload','刷新进度 '+icon('rotate')):btn('random',icon('dice')+'帮我选')}</div>
      <div id="kitchenList" ${kitchen?'':'hidden'}></div>
      ${kitchen?'':`<div class="tabs">${['全部','我收藏的',...new Set(Object.values(dishes()).map(d=>d.category))].map(t=>btn('selectMenu',esc(t),t===selection?'active':'')).join('')}</div>
      <div class="cards" id="orderMenu"></div>`}
    </div>`;
  if(!kitchen){
    $('orderMenu').innerHTML=cards(Object.keys(dishes()).filter(id=>selection==='全部'||selection===find(id).category||selection==='我收藏的'&&book.favorites.includes(id)))+footnote;
  }
  syncCart();paintTickets();loadTickets().catch(report);
}
function paintTickets(){
  if(!$('kitchenList'))return;
  const available=tickets.filter(t=>t.status>=0&&t.status<3);
  $('syncNote').textContent=standalone?'仅保存在本机，分享后进度不会同步。':(available.length?'厨房有 '+available.length+' 份菜单待处理':'点喜欢的菜，口味也可以特别交代。');
  if(orderTab!=='厨房')return;
  $('kitchenList').innerHTML=tickets.map(t=>{
    const done=t.status===-1||t.status===3;
    return `<article class="panel stack ticket ${done?'closed':''}"><div class="between"><h3>${esc(t.guest)}的菜单</h3><b>${transitions[t.status]||(standalone?'已取消':'已撤回')}</b></div>
      ${t.cook?`<p class="ticketCook">${icon('cook')}${esc(t.cook)}掌勺</p>`:''}
      <small>${esc(t.created.replace('T',' ').slice(0,16))}</small>
      <div>${t.items.map(i=>`<div class="between line">${dishes()[i.dish]?`<button data-open="${i.dish}">${esc(i.name)} ${icon('arrow')}</button>`:esc(i.name)}<b>${i.count} 份</b></div>`).join('')}</div>
      ${t.note?`<p class="warm">${esc(t.note)}</p>`:''}
      ${t.thanks?`<p class="ticketThanks">${icon('heart')}${esc(t.thanks)}</p>`:''}
      ${standalone&&t.status>=0?btn('shareTicket','分享菜单','soft',`data-id="${esc(t.id)}"`):''}
      ${done?'':`<div class="row">${t.status===0?btn('cancelOrder',standalone?'取消':'撤回','ghost',`data-id="${t.id}"`):''}
      ${btn('advance',nextLabel[t.status],'primary wide',`data-id="${t.id}" data-before="${t.status}"`)}</div>`}</article>`
  }).join('')||'<div class="panel empty">还没人点菜，来当第一个吧。<br>'+btn('switchTab','点菜','soft')+'</div>';
}
let ticketSeq=0;
async function loadTickets(){
  const seq=++ticketSeq;
  const result=await api('tickets');
  if(ticketSeq!==seq||!$('kitchenList'))return;
  const prev=tickets;
  tickets=result;paintTickets();
  if(result.some(t=>t.status===2&&prev.some(o=>o.id===t.id&&o.status===1)))toast('菜做好啦，趁热吃！');
  else if(result.some(t=>t.thanks&&prev.some(o=>o.id===t.id&&!o.thanks)))toast('厨房收到了一句感谢。');
}
async function mealAction(a,b,id){
  switch(a){
    case 'models':return modelDialog();
    case 'saveModels':return saveModels(false);
    case 'localOnly':return saveModels(true);
    case 'spotlight':spotlight();refresh();return;
    case 'shuffle':shufflePicks();return refresh();
    case 'scan':return scanStart();
    case 'camera':return camera();
    case 'shutter':return shutter();
    case 'album':return $('scanInput').click();
    case 'retryPhoto':return scanFile(scanPhoto);
    case 'manualScan':return manualScan(today(),null,scanPhoto);
    case 'quickSample':{
      const r=await fetch(menu[featured].image);
      if(!r.ok)throw Error('示例照片未加载，请重新选择。');
      return scanFile(await r.blob());
    }
    case 'fraction':
      $('portion').value=+b.dataset.frac*100;return updateScan();
    case 'reviewFood':{
      const row=$('scanRows').querySelector('.needsReview');
      if(!row)return;
      const entry=row.querySelector('select');
      const target=entry.value?row.querySelector('input'):row.querySelector('.foodChoices button')||entry;
      target.focus({preventScroll:true});row.scrollIntoView({block:'center'});return;
    }
    case 'scanAdd':if($('scanRows').children.length>=60)return toast('一餐最多填写 60 项。');$('separate').checked=false;addScanRow();updateScan();$('scanRows').lastChild.querySelector('select').focus();return;
    case 'scanRemove':$('separate').checked=false;b.closest('.foodLine').remove();return updateScan();
    case 'logMeal':{
      const {items,per,ready}=updateScan();
      if(!ready)return;
      const day=$('mealDay').value;
      const title=$('mealTitle').value.trim()||items.slice(0,3).map(i=>foods[i.food][0]).join('、');
      saveEntry('diary',id,{title,day,items,per,percent:+$('portion').value});
      if(!id&&day===today())window.MealReminders?.onLogged();
      return savedEntry(day,id?'餐食已更新':day===today()?'已经记好了，今天也在认真照顾自己。':'已补记这一天的餐食');
    }
    case 'logDish':{
      clearScanPhoto();
      return scanResult(current.name,current.ingredients.map(i=>({...i,grams:i.grams?+(i.grams/current.servings).toFixed(2):null})));
    }
    case 'scanRecipe':return scanRecipe();
    case 'workflowApi':return workflowDemo();
    case 'switchTab':orderTab=b.textContent;return showOrders();
    case 'selectMenu':selection=b.textContent;return showOrders();
    case 'addHero':return adjust(featured,1);
    case 'addCurrent':adjust(current.id,1);closeModal();return toast('已加一份，和家人一起吃吧。');
    case 'addDish':case 'subtract':return adjust(id,a==='addDish'?1:-1);
    case 'checkout':return checkout();
    case 'shareTicket':return shareTicket(id);
    case 'submitOrder':return sendTicket();
    case 'reload':await loadTickets();return toast('厨房进度已更新');
    case 'advance':case 'cancelOrder':{
      const t=tickets.find(o=>o.id===id);
      if(!t||t.status!==(a==='advance'?+b.dataset.before:0))return loadTickets();
      if(!standalone&&a==='advance')return kitchenStep(t);
      b.disabled=true;
      const after=a==='advance'?t.status+1:-1;
      try{
        await postJson('tickets/'+id,{before:t.status,after},'PATCH');
        toast(after===-1?(standalone?'本机菜单已取消。':'已撤回菜单。'):['','开火啦，先洗手准备食材。','开饭啦！','谢谢掌勺的人，今天辛苦了。'][after]);
      }finally{b.disabled=false;await loadTickets()}
      return;
    }
    default:return wellnessAction(a,b,id);
  }
}// 标签页重新打开后回到本机，选择文字服务不会自动上传照片。
let providers=[],routes={text:'local',vision:'local'};
function updateProviderLabel(){
  $('modelsBtn').innerHTML=icon('star')+(Object.values(routes).some(r=>r!=='local')?'云端已选':'模型');
  const note=$('scope');
  note.hidden=routes.text==='local'&&routes.vision==='local';
  note.textContent='文字 · '+(routes.text==='local'?'本机':routes.text)+'　看图与视频 · '+(routes.vision==='local'?'本机':routes.vision);
}
function modelDialog(){
  const select=(key)=>`<select id="route-${key}"><option value="local">本机 Qwen · 不上传</option>${providers.filter(m=>key==='text'||m.vision).map(m=>`<option value="${m.id}" ${m.configured?'':'disabled'} ${routes[key]===m.id?'selected':''}>${m.provider} · ${m.id.split('/').pop()}${m.configured?'':'（未配置）'}</option>`).join('')}</select>`;
  popup('选择小食使用的模型',`<label>文字菜谱和下一餐建议${select('text')}</label>
    <label>拍照分析、照片菜谱和短视频${select('vision')}</label>
    <div class="warm">切换后，文字请求会把输入与家庭口味发送给所选平台；搭配建议还包含候选菜和参考营养量。图像请求会发送压缩照片，视频请求会发送抽样画面和旁白转写。录音识别留在电脑上。</div>
    <p class="sub">仅对本次页面有效。云端需要账户和密钥，试用额度、限速和费用以对应平台及套餐为准。是否配置不代表授权测试通过。</p>
    <details><summary>如何连接云端？</summary><p class="sub">在电脑上停止服务，运行 .venv\\Scripts\\python.exe run_cloud.py，输入要使用的平台密钥，其他按回车跳过。重开页面后再选择模型。请勿在聊天或仓库里填写密钥。</p>
    <div class="row wrapline"><a target="_blank" rel="noreferrer" href="https://docs.bigmodel.cn/cn/guide/start/pricing">智谱定价 ↗</a><a target="_blank" rel="noreferrer" href="https://www.agnes-ai.cn/zh-Hans/docs/pricing">Agnes 定价 ↗</a><a target="_blank" rel="noreferrer" href="https://modelscope.cn/docs/model-service/API-Inference/limits">魔搭额度 ↗</a></div></details>
    <label class="check" hidden id="acceptLabel"><input type="checkbox" id="acceptCloud">确认将上述请求发送到所选平台，已核对套餐</label>
    <div class="actions">${btn('localOnly','全部用本机','soft')}${btn('saveModels','使用所选模型','primary','id="saveRoutes"')}</div>`);
  const confirm=()=>{
    const cloud=['text','vision'].some(k=>$('route-'+k).value!=='local');
    $('acceptLabel').hidden=!cloud;
    $('saveRoutes').disabled=cloud&&!$('acceptCloud').checked;
  };
  for(const k of ['text','vision'])$('route-'+k).onchange=()=>{$('acceptCloud').checked=false;confirm()};
  $('acceptCloud').onchange=confirm;confirm();
}
function saveModels(reset){
  for(const k of ['text','vision'])routes[k]=reset?'local':$('route-'+k).value;
  updateProviderLabel();closeModal();toast($('scope').hidden?'当前使用本机模型。':'本页将按所选平台处理请求。');
}
