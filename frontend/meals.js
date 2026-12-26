'use strict';
// 手机未连接电脑时使用独立的本机数据。电脑与手机不在后台自动合并。
const standalone=location.hostname==='appassets.androidplatform.net';
const localKey=key=>'sg-'+(standalone?'local-':'')+key;
function readLocal(key,fallback){
  const personal=account?.data??window.DeviceJournal?.data;
  if(personal&&personalKeys.includes(key))return structuredClone(personal[key]??fallback);
  const raw=localStorage.getItem(localKey(key));
  return raw?JSON.parse(raw):fallback;
}
function remember(key,value){
  try{localStorage.setItem(localKey(key),JSON.stringify(value))}
  catch{throw Error('本机空间不足，请缩小封面或清理存储后重试。')}
}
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
  throw Error('手机当前为独立模式。连接电脑后重新打开食光，即可使用本机 AI。');
}
let featured,picks=[],scanStream,scanJob;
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
  featured=different(Object.keys(menu).filter(id=>menu[id].image),localStorage.getItem('sg-featured'));
  localStorage.setItem('sg-featured',featured);
  const d=menu[featured],{per,missing}=estimate(d);
  $('feature').innerHTML=`<button class="heroDish" data-open="${featured}" aria-label="查看${d.name}">
    <img src="${d.image}" alt=""><strong>${d.name}</strong>
    <span>${d.minutes} 分钟 · ${missing.length?'待补营养':Math.round(per[0])+' kcal / 份'}</span>
    </button>`;
  $('how').dataset.open=featured;
  $('heroFoot').innerHTML=standalone?'':btn('quickSample',icon('star')+' 用这道菜试试识别');
  shufflePicks();
}
function setupMeals(){
  Object.assign(paths,{
    photo:'M3 4h18v16H3zM3 16l5-5 5 5 3-3 5 5M15 8a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0',
    rotate:'M21 11a9 9 0 0 0-15-6L3 8m0-5v5h5M3 13a9 9 0 0 0 15 6l3-3m0 5v-5h-5',
    scan:'M3 8V4h5m8 0h5v4M3 16v4h5m8 0h5v-4M3 12h18M8 9a5 5 0 0 1 8 0M8 15a5 5 0 0 0 8 0',
  });
  $('modelsBtn').hidden=standalone;$('modelsBtn').disabled=true;updateProviderLabel();
  $('scan').innerHTML=standalone&&!window.FoodVision?icon('camera')+'拍照对照':icon('scan')+'拍照看营养';
  document.querySelector('.dayLink').innerHTML=icon('bowl')+'下一餐';
  document.querySelector('.spinDish').innerHTML=icon('rotate');
  $('how').innerHTML=icon('book')+'看做法';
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
    if(!account&&personalKeys.some(key=>e.key===localKey(key)))refreshDay();
  });
  let lastDay=today();
  function refreshDay(){
    lastDay=today();
    if(view==='home')dailySummary();
    if(view==='fitness'){diary();updateGoals();drawTrends()}
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDay()});
  // 软键盘弹出后，输入框和首个匹配项都要在保存栏上方。
  window.addEventListener('resize',keepMealInputVisible);
  setInterval(()=>{if(!document.hidden&&lastDay!==today())refreshDay()},30000);
  if(standalone){
    $('scan').dataset.action='referenceMeal';
    document.querySelector('.askLine').hidden=true;
    document.querySelectorAll('footer button').forEach(b=>b.hidden=true);
  }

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
  const image=await createImageBitmap(f).catch(()=>{throw Error('此设备无法解码这张照片，请导出为 JPG 后重试。')});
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
  window.FoodVision?.clear();
  if(scanPreview)URL.revokeObjectURL(scanPreview);
  scanPreview='';scanPhoto=null;
}
function setupReference(photo){
  const panel=$('reference'),area=$('lens');
  function clear(){
    stopListening();stopScan();clearScanPhoto();
    area.hidden=true;area.replaceChildren();
    $('clearRef').hidden=true;
    if(window.FoodVision){
      $('resetFocus').hidden=true;
      $('onlineScan').hidden=true;
      $('refAlbum').innerHTML=icon('photo')+'相册';
      $('refCamera').innerHTML=icon('camera')+'相机';
      $('refHint').textContent='AI 识别需确认发送，也可选本机识别。';
      panel.querySelector('summary > span').textContent='拍照识别';
    }
  }
  async function load(file){
    stopScan();
    const job=scanJob=new AbortController();
    try{
      // The offline classifier already crops and resizes the preview to its own input.
      const direct=window.FoodVision&&file.type==='image/jpeg'&&file.size<=25*1024*1024;
      const image=direct?file:await compressPhoto(file);
      if(!job.signal.aborted&&panel.isConnected)showReference(image);
    }catch(err){if(!job.signal.aborted)report(err)}
    finally{if(scanJob===job)scanJob=null}
  }
  $('clearRef').onclick=clear;
  if($('onlineScan'))$('onlineScan').onclick=()=>FoodVision.online();
  $('refAlbum').onclick=()=>{stopListening();$('refInput').click()};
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
    if(panel.open&&window.FoodVision)modal.scrollTop=0;
    if(!panel.open&&!scanPreview)clear();
  };
  if(photo)showReference(photo);
}
function showReference(file){
  stopScan();clearScanPhoto();
  scanPreview=URL.createObjectURL(file);
  if($('resetFocus'))$('resetFocus').hidden=true;
  const photo=`<img alt="本餐照片" src="${scanPreview}">`;
  $('lens').innerHTML=window.FoodVision?`<button type="button" id="photoTarget" aria-label="点按或拖动选区，也可使用方向键">${photo}<span id="foodFrame" hidden></span></button>`:photo;
  $('lens').hidden=false;$('clearRef').hidden=false;
  $('reference').open=true;
  if(window.FoodVision){
    $('refHint').textContent='拖动选区，本机识别';
    $('refAlbum').textContent='重选';
    $('refCamera').textContent='重拍';
    $('onlineScan').hidden=false;
    $('reference').querySelector('summary > span').textContent='从照片继续选';
    modal.scrollTop=0;
    FoodVision.recognize($('lens').querySelector('img'));
  }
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
// 旧记录只保存吃下的克数。
function plateWeight(item,percent=100){
  return item.whole??+(item.grams*100/percent).toPrecision(14);
}
function logDish(dish){
  clearScanPhoto();
  return scanResult(dish.name,dish.ingredients.map(i=>({...i,grams:i.grams?+(i.grams/dish.servings).toFixed(2):null})));
}
function manualScan(day=today(),entry=null,photo=null){
  clearScanPhoto();
  const rows=entry?entry.items.map(i=>({food:i.food,name:foods[i.food][0],grams:plateWeight(i,entry.percent)})):[{}];
  scanResult(entry?.title||'手动记一餐',rows,entry?.id?entry.day:day,entry,!entry);
  if(entry && entry.title===mealName(rows))$('mealTitle').value='';
  if(!entry){
    setupReference(photo);foodSearch();
    if($('mealMic')){
      $('mealMic').onclick=()=>{
        if(scanStream)return toast('请先拍照或收起相机。');
        microphone($('mealMic'),$('mealHeard'),'meal');
      };
      $('foodSearch').addEventListener('input',()=>{
        stopListening();$('mealHeard').replaceChildren();
      });
    }
  }
}
function mealName(items){return items.slice(0,3).map(i=>foods[i.food][0]).join('、')}
function scanResult(title,ingredients,day=today(),entry=null,reference=false){
  scanTitle=title;
  const vision=reference&&window.FoodVision;
  const overview=vision?`<div class="between"><div id="energy" aria-live="polite"></div><span id="portionGrams"></span></div>
      <div id="mealMacros" class="dayMacros"></div><div id="mealProjection" hidden></div>`:
    `${scanPhoto?`<img src="${scanPreview}" alt="这餐照片">`:icon('bowl')}
      <div><small>${scanPhoto?'图片估算 · 请核对':'本次摄入估算'}</small><div id="energy" aria-live="polite"></div><span id="portionGrams"></span></div>`;
  popup(entry?.id?'编辑饮食':entry?'再记一餐':vision?'记一餐':title,`${scanPhoto?flowSteps(1):''}<div class="scanTop">${overview}</div>
     ${reference?`<details id="reference">
       <summary>${icon('camera')} <span>${vision?'拍照识别':'拍照或选图对照'}</span></summary>
       ${vision?'<div class="focusHint"><span id="refHint">AI 识别需确认发送，也可选本机识别。</span><button type="button" id="resetFocus" hidden>重置</button></div>':'<p class="sub">照片仅供本次对照，不上传、不存入记录。请手动填写食物和克数。</p>'}
       <div id="lens" class="lens" hidden></div>
       <input id="refInput" type="file" accept="image/*" hidden>
       <div class="grid2 photoTools"><button type="button" class="soft" id="refCamera">${vision?icon('camera')+'相机':'打开相机'}</button>
         <button type="button" class="soft" id="refAlbum">${vision?icon('photo')+'相册':'从相册选择'}</button>
         ${vision?'<button type="button" class="soft" id="onlineScan" hidden>AI 识别</button>':''}
         <button type="button" id="clearRef" hidden>${vision?'移除':'移除照片'}</button></div>
       ${vision?'<div id="onlineResult" role="status"></div><div id="visionResult" role="status"></div>':''}
     </details>`:''}
     <div class="between"><h3>盘里的食物</h3>${btn('scanAdd',icon('plus')+'加一项')}</div>
     ${reference?`<div><div class="mealSearch"><input type="search" id="foodSearch" aria-label="搜索食物" placeholder="如米饭 200克" autocomplete="off">
       ${window.MealSpeech?`<button type="button" id="mealMic" class="soft" aria-label="语音输入食物和克数" aria-pressed="false">${icon('mic')}语音</button>`:''}</div>
       ${window.MealSpeech?'<div id="mealHeard" role="status"></div>':''}
       <div id="foodResults" class="foodChoices" aria-live="polite"></div></div>`:'<p class="sub">核对整盘克数，留意油、盐和酱料。</p>'}
     <div id="scanRows"></div>
     <div class="warm" id="overlap" hidden><p id="overlapText"></p>
       <label class="check"><input id="separate" type="checkbox">已核对，各项份量没有重复</label></div>
     ${dateField(day,'mealDay')}
     <div class="portionBox">
       <div class="between"><label for="portion">实际吃了多少？</label><output id="portionText" for="portion">100%</output></div>
       <input type="range" min="1" max="100" step="1" value="100" id="portion">
       <div class="fraction">${[.25,.5,.75,1].map((x,i)=>btn('fraction',['¼ 份','半份','¾ 份','全部'][i],'',`data-frac="${x}"`)).join('')}</div>
     </div>
     <div id="scanFacts"></div><div id="mealHint" class="mealHint"></div>
     <details class="science"><summary>不确定油盐和蔬果怎么搭配？</summary>
       <p>一般成年人全天参考：新鲜蔬菜至少 300 g，深色蔬菜约占一半，鲜果 200–350 g。食盐不超过 5 g，烹调油 25–30 g。酱油等调味品中的盐也要计入。</p>
       <p>照片看不清的配料，请按实际用量、包装标签或称重补录。不要把全天建议量填进这一餐。</p>
       <a href="http://dg.cnsoc.org/article/04/J4-AsD_DR3OLQMnHG0-jZA.html" target="_blank" rel="noreferrer">《中国居民膳食指南（2022）》平衡膳食八准则 ↗</a></details>
     ${scanPhoto?`<p class="sub" id="recipeNote">做法按整盘生成。${routes.text==='local'?'由本机整理。':'核对清单、菜名和口味将发往 '+esc(routes.text)+'。'}不会再次上传照片。</p>`:''}
     <label>餐食名称<input type="text" id="mealTitle" maxlength="80" placeholder="可选，默认按食物命名" value="${esc(title==='手动记一餐'?'':title)}"></label>
     <div class="actions mealActions"><output id="mealTotal"></output>${scanPhoto?btn('scanRecipe','这道怎么做','soft','id="makeRecipe"'):''}${btn('logMeal','保存','primary',`id="log" data-id="${esc(entry?.id||'')}"`)}</div>`);
  ingredients.forEach(addScanRow);
  $('portion').value=entry?.percent??100;
  if(entry?.id)$('separate').checked=true;
  else window.MealReminders?.addMealChoice();
  $('mealDay').onchange=updateScan;
  $('portion').oninput=updateScan;
  $('separate').onchange=updateScan;
  $('scanRows').oninput=$('scanRows').onchange=()=>{
    if($('mealHeard')){stopListening();$('mealHeard').replaceChildren()}
    $('separate').checked=false;updateScan();
  };
  updateScan();
}
function keepMealInputVisible(){
  const field=document.activeElement;
  if(!field.matches('.foodLine input,#mealTitle,#foodSearch'))return;
  const input=field.getBoundingClientRect();
  const actions=modal.querySelector('.mealActions');
  if(!actions)return;
  const footer=actions.getBoundingClientRect();
  const results=field.id==='foodSearch'?$('foodResults'):null;
  const extra=results?Math.min(results.offsetHeight,118):0;
  const covered=input.bottom+extra+12-footer.top;
  if(covered>0)modal.scrollTop+=Math.min(covered,Math.max(0,input.top-modal.getBoundingClientRect().top-14));
}
function addFood(food,weight,reveal=true){
  const rows=$('scanRows');
  const empty=[...rows.children].filter(el=>!el.dataset.photoName&&!el.querySelector('input').value);
  let row=weight&&empty.find(el=>el.querySelector('select').value===String(food));
  row ||= empty.find(el=>!el.querySelector('select').value);
  if(!row){
    if(rows.children.length>=60){toast('一餐最多填写 60 项。');return false}
    addScanRow();row=rows.lastElementChild;
  }
  row.querySelector('select').value=food;
  const grams=row.querySelector('input');
  if(weight)grams.value=weight;
  $('separate').checked=false;updateScan();
  if(!reveal)return row;
  if(!weight&&!window.MealSpeech)grams.focus();
  row.scrollIntoView({block:'nearest'});
  return row;
}
// USDA SR Legacy food_portion, edible grams. A cup is a measuring cup, not a rice bowl.
const mealMeasures=new Map([
  [173424,['个',50,'大号']],[173423,['个',46,'大号']],[172187,['个',61,'大号']],[171287,['个',50,'大号']],
  [173944,['根',118,'中等']],[171688,['个',182,'中等']],[169097,['个',131,'去皮']],[170457,['个',123,'中等']],
  [172688,['片',32,'普通切片']],[171265,['杯',244,'量杯']],[175215,['杯',243,'量杯']],
  [168878,['杯',158,'标准量杯']],[169704,['杯',202,'标准量杯']]
]);
function weightButtons(food){
  const id=foods[food][1];
  // Rice bowls vary. Keep the gram shortcuts unless a measuring cup was explicitly requested.
  const ref=id===168878||id===169704?null:mealMeasures.get(id);
  return ref?[.5,1,2,3].map(count=>
    `<button type="button" value="${count*ref[1]}">${count===.5?'半':count}${ref[0]}<small>≈${count*ref[1]} g</small></button>`).join('')+
    `<small>${ref[2]} · 参考份量，可改克数</small>`:
    [50,100,150,200].map(g=>`<button type="button" value="${g}">${g} g</button>`).join('');
}
function mealQuery(text){
  text=text.normalize('NFKC');
  const raw=window.MealSpeech?.normalize(text)||text;
  const weight=raw.match(/(\d+(?:\.\d+)?)\s*(?:克|g)?$/i);
  let name=raw.slice(0,weight?weight.index:raw.length).trim();
  if(!window.FoodVision)return {name,grams:weight?.[1]};
  const measure=raw.match(/^([半一二两三四五六七八九1-9])(个|枚|根|片|碗|杯|量杯|份)(.+)$/);
  if(measure&&!weight)name=measure[3];
  const match=FoodVision.lookup(name);
  if(match.parts)return match;
  if(match.cuts)return {...match,grams:weight?.[1]};
  name=match.name.replace(/^(?:煮鸡蛋|水煮鸡蛋|白煮蛋|白煮鸡蛋)$/,'水煮蛋')
    .replace(/^(?:煎鸡蛋|荷包蛋)$/,'煎蛋').replace(/^全麦吐司$/,'全麦面包');
  if(!measure||weight)return {name,grams:weight?.[1]};
  const count=Number(measure[1])||'零一二三四五六七八九'.indexOf(measure[1].replace('两','二'));
  return {name,unit:measure[2].replace('枚','个').replace('量杯','杯'),count:measure[1]==='半' ? .5 : count};
}
function foodSearch(){
  const field=$('foodSearch'),list=$('foodResults');
  field.addEventListener('focus',()=>field.classList.remove('searchReady'));
  function option(food,weight,caption='',part=false){
    const button=document.createElement('button');
    button.type='button';button.className='soft';
    const [name,,kcal,protein]=foods[food];
    const grams=weight?+weight:100;
    const title=document.createElement('span'),facts=document.createElement('small');
    title.textContent=name+(caption||(weight?' · '+(+grams.toFixed(2))+' g':''));
    facts.textContent=(weight?'整盘 ':'每 100 g · ')+Math.round(kcal*grams/100)+' kcal · 蛋白质 '+(protein*grams/100).toFixed(1)+' g';
    button.append(title,facts);
    button.onclick=()=>{
      if(addFood(food,weight)){
        if(part){
          field.blur();button.remove();
          if(list.querySelector('button'))return;
        }
        field.value='';list.replaceChildren();
        $('mealHeard')?.replaceChildren();
        if(weight&&$('mealMacros')&&!$('mealTotal').hidden){
          field.blur();modal.scrollTop=0;
        }
      }
    };
    list.append(button);
  }
  field.onfocus=field.oninput=()=>{
    list.replaceChildren();list.scrollTop=0;
    if(document.activeElement===field)requestAnimationFrame(keepMealInputVisible);
    const raw=field.value.trim();
    if(!raw){
      const used=new Set([...$('scanRows').querySelectorAll('select')].map(el=>el.value));
      const recent=readLocal('diary',[]).sort((a,b)=>b.day.localeCompare(a.day));
      let count=0;
      for(const meal of recent){
        for(const item of meal.items){
          if(used.has(String(item.food)))continue;
          if(!count)list.innerHTML='<small>最近吃过 · 整盘重量</small>';
          used.add(String(item.food));
          option(item.food,plateWeight(item,meal.percent));
          if(++count===4)return;
        }
      }
      return;
    }
    const {name,parts,cuts,grams,count,unit}=mealQuery(raw);
    if(grams&&(+grams<.1||+grams>10000)){
      list.textContent='重量范围为 0.1–10000 克';return;
    }
    if(cuts){
      list.innerHTML='<small>按去骨熟重估算 · 核对肉类和皮</small>';
      for(const food of cuts)option(food,grams);
      return;
    }
    if(parts){
      list.innerHTML='<small>按食材分别填克数，油盐另计</small>';
      for(const id of parts)option(foods.findIndex(row=>row[1]===id),null,'',true);
      return;
    }
    const query=pantryName(name);
    if(!query){list.textContent='请输入食物名';return}
    const egg=window.FoodVision&&name==='鸡蛋';
    const options=egg?[173424,173423,172187,171287].map(id=>foods.findIndex(row=>row[1]===id)):
      foods.flatMap(([title],i)=>title.includes(name)||pantryName(title).includes(query)?[i]:[]);
    if(name==='水煮蛋'&&/卤蛋|卤鸡蛋|茶叶蛋/.test(raw)){
      list.innerHTML='<small>按水煮蛋近似估算，卤汁另计</small>';
    }else if(unit&&options.length){
      const canEstimate=options.some(i=>mealMeasures.get(foods[i][1])?.[0]===unit);
      list.innerHTML=canEstimate?'<small>参考份量，选中后可改克数</small>':'<small>份量因人而异，选好食物后请填克数</small>';
    }
    for(const food of options){
      const ref=mealMeasures.get(foods[food][1]);
      if(unit&&ref?.[0]===unit){
        const value=count*ref[1];
        option(food,value,' · '+ref[2]+' × '+count+' ≈ '+value+' g');
      }else option(food,grams);
    }
    if(!list.childElementCount){
      const clear=document.createElement('button');
      clear.type='button';clear.className='soft';clear.textContent='重新搜索';
      clear.onclick=()=>{
        field.value='';field.focus();field.dispatchEvent(new Event('input',{bubbles:true}));
      };
      list.append('没找到，试试更短的食物名。',clear);
    }
  };
}
function addScanRow(i={}){
  const el=document.createElement('div');el.className='foodLine';
  el.innerHTML=`<div class="between"><b>${esc(i.name||'添加食物')}</b><small></small></div>
    <div class="foodChoices"></div><div class="row"><select aria-label="匹配食物"><option value="">选择食物 · 未计入</option>${foods.map(([n],x)=>`<option value="${x}" ${x===i.food?'selected':''}>${n}</option>`).join('')}</select>
    <label><input type="number" inputmode="decimal" aria-label="整盘克数" min="0.1" max="10000" step="any" placeholder="克" value="${i.grams??''}"> g</label>
    ${btn('scanRemove',icon('close'),'circle','aria-label="删除食物"')}</div>`;
  if(window.MealSpeech&&$('foodSearch')){
    const weights=document.createElement('div');
    weights.className='weightChoices';
    weights.onclick=e=>{
      const item=e.target.closest('button');
      if(!item)return;
      const input=el.querySelector('input');
      input.value=item.value;input.dispatchEvent(new Event('input',{bubbles:true}));
    };
    el.append(weights);
  }
  if(i.choices?.length){
    showFoodChoices(el,i.choices);
    if(!i.photoName&&(i.choices.includes(169)||i.choices.includes(168)||i.choices.length===1)){
      const note=document.createElement('small');
      note.className='portionHelp';
      note.textContent=i.choices.length===1?'近似条目，按实物核对':'按去骨熟重估算，请核对肉类与带皮情况';
      el.querySelector('.foodChoices').prepend(note);
    }
  }
  el.querySelector('select').onchange=e=>{
    el.querySelector('b').textContent=foods[e.target.value]?.[0]||'添加食物';
  };
  if(i.photoName)el.dataset.photoName=i.photoName;
  $('scanRows').append(el);
}
function mealHint(per,missing,ready){
  const projection=$('mealProjection');
  if(projection)projection.hidden=true;
  if(!ready||missing.length)return '选好每种食物，补上整盘克数，就可以保存了。';
  const day=$('mealDay').value,id=$('log').dataset.id;
  if(!validDay(day))return '请选择今天或更早的日期。';
  const logs=entriesFor('diary',day).filter(m=>m.id!==id);
  const after=Math.round(mealTotals(logs)[0]+per[0]);
  if(day!==today())return '保存后这天共约 '+after+' kcal。';
  const t=personal(logs);
  if(t?.ok){
    const protein=t.protein+per[1],gap=t.pLow-protein;
    if(projection){
      const lines=[['热量',after,t.low,t.high,'kcal'],['蛋白质',+protein.toFixed(1),t.pLow,t.pHigh,'g']];
      projection.innerHTML='<div class="between"><strong>记入后 · 今日累计</strong><span>参考区间</span></div>'+
        lines.map(([name,value,low,high,unit])=>
          `<div class="between"><span>${name} <b>${value}</b> ${unit}</span><span>${low}–${high} ${unit}</span></div>`).join('');
      projection.hidden=false;
    }
    const note=after>t.high?'已高于参考区间，下一餐按饥饿感正常吃就好。':
      gap>=1?'距蛋白质参考下限还差约 '+Math.round(gap)+' g，下一餐可搭配豆腐或鸡蛋。':
      gap<=0?'今天的蛋白质已到参考下限，别忘了搭配蔬菜。':'蛋白质已接近参考下限。';
    return projection?note:'记入后今天约 '+after+' kcal。'+note;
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
    if($('foodSearch'))label.textContent=food===null?(row.dataset.photoName||'添加食物'):foods[food][0];
    const name=label.textContent;
    const blank=$('foodSearch')&&!row.dataset.photoName&&food===null&&!input.value&&$('scanRows').childElementCount===1;
    label.parentElement.hidden=!!blank;
    const emptyHint=(scanPhoto||row.dataset.photoName)&&!row.querySelector('.foodChoices button')?'请改选或移除':'请选择食物';
    row.querySelector('small').textContent=grams&&food!==null?Math.round(foods[food][2]*grams/100)+' kcal':food===null?emptyHint:'请填写克数';
    row.classList.toggle('needsReview',!blank&&(!grams||food===null));
    row.querySelector('.foodChoices').hidden=food!==null;
    const weights=row.querySelector('.weightChoices');
    if(weights){
      weights.hidden=food===null||!!input.value;
      if(!weights.hidden&&weights.dataset.food!==sel.value){
        weights.dataset.food=sel.value;
        weights.innerHTML=weightButtons(food);
      }
    }
    return {name,food,grams,whole:input.valueAsNumber};
  });
  // 模型有时会同时返回整份炒饭和其中的配料。保留原行，由用户决定如何拆分。
  const ids=items.map(i=>i.food).filter(id=>id!==null);
  const repeated=ids.some((id,i)=>ids.indexOf(id)!==i);
  const whole=ids.includes(99)&&ids.length>1;
  const review=$('overlap'),confirm=$('separate');
  review.hidden=!whole&&!repeated;
  if(review.hidden)confirm.checked=false;
  $('overlapText').textContent=whole?'炒饭已含米饭和配料，请移除重复项。':'有多项匹配了同一种食物，请检查是否重复。';
  const pendingCheck=!review.hidden&&!confirm.checked;
  const {per,missing,ready}=estimate({ingredients:items,servings:1});
  const grams=items.reduce((sum,i)=>sum+(i.grams||0),0);
  $('portionGrams').textContent=pendingCheck?'请先确认是否重复':grams&&items.every(i=>i.grams)?'实际吃下约 '+(+grams.toFixed(1))+' g':'请补全整盘重量';
  const macros=$('mealMacros');
  if(macros){
    const complete=ready&&!missing.length&&!pendingCheck;
    macros.parentElement.hidden=!complete;
    macros.innerHTML=complete?['蛋白质','碳水','脂肪'].map((name,i)=>
      `<span><small>${name}</small><b>${per[i+1].toFixed(1)}</b> g</span>`).join(''):'';
  }
  $('mealHint').hidden=pendingCheck;
  $('scanFacts').hidden=pendingCheck||(!ready&&!!$('foodSearch')&&items.length<=1);
  if($('makeRecipe'))$('makeRecipe').disabled=pendingCheck||!ready||missing.length>0;
  $('mealTotal').hidden=pendingCheck||!ready||!!missing.length;
  $('mealTotal').innerHTML=$('mealTotal').hidden?'':`<b>${Math.round(per[0])} kcal</b><small>蛋白质 ${per[1].toFixed(1)} g</small>`;
  if(pendingCheck){
    if(macros)$('mealProjection').hidden=true;
    $('energy').textContent='待核对';$('log').disabled=true;
    return {items,per,ready:false};
  }
  $('mealHint').textContent=mealHint(per,missing,ready);
  $('energy').innerHTML=`<b>${ready?'约 '+Math.round(per[0]):'—'}</b> kcal ${ready&&missing.length?'<small>仅已知项</small>':''}`;
  const fat=per[3],denom=per[1]*4+per[2]*4+fat*9||1;
  const detail=macros&&!macros.parentElement.hidden?'':`<div class="macro">${[1,2,3].map(j=>`<span style="width:${100*per[j]*(j===3?9:4)/denom}%"></span>`).join('')}</div>
    <div class="nutriLine">${['蛋白质','碳水','脂肪'].map((v,j)=>`<div><small>${v}</small><br><b>${ready?per[j+1].toFixed(1):'—'}</b> g</div>`).join('')}</div>`;
  $('scanFacts').innerHTML=`${detail}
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
function todayMeals(){
  return entriesFor('diary',today());
}
function mealTotals(logs){
  return [0,1,2,3].map(j=>logs.reduce((sum,m)=>sum+m.per[j],0));
}
function dailySummary(){
  const logs=todayMeals(),t=personal(logs),p=readLocal('profile',null);
  const sums=mealTotals(logs),kcal=Math.round(sums[0]);
  const progress=t?.ok?Math.min(100,kcal/t.high*100):0;
  const hint=t?.ok?goalNames[p.aim]+'参考 '+t.low+'–'+t.high+' kcal'+(t.extra?' · 含运动':'')
    :logs.length?'':'记下今天的第一餐';
  const detail=document.querySelector('.dayDetail'),ring=$('macroView');
  const energy=[sums[1]*4,sums[2]*4,sums[3]*9],total=energy.reduce((a,b)=>a+b,0);
  const share=energy.map(k=>total?100*k/total:0);
  const labels=['蛋白质','碳水','脂肪'];
  detail.innerHTML=`
    ${total?'':'<span class="emptyDay">'+icon(logs.length?'fire':'bowl')+'</span>'}
    <span class="dayHead">今日摄入${account?' · 已登录':''}<span>${logs.length} 餐 ${icon('arrow')}</span></span>
    <span class="dayValues"><strong>${logs.length?kcal:'—'}</strong> kcal</span>
    ${hint?`<span class="dayNote">${hint}</span>`:''}
    ${t?.ok?`<span class="dayTrack" aria-hidden="true"><i style="width:${progress}%"></i></span>`:''}
    <span class="dayMacros"></span>`;
  ring.hidden=!total;
  ring.style.setProperty('--protein',share[0]+'%');
  ring.style.setProperty('--carbs',(share[0]+share[1])+'%');
  function display(percent){
    ring.setAttribute('aria-pressed',percent);
    ring.setAttribute('aria-label','显示三大营养素供能比');
    ring.innerHTML='<span>'+(percent?'看克数':'供能比')+'</span>';
    const values=labels.map((name,i)=>logs.length?(percent?share[i]:sums[i+1]).toFixed(1):'—');
    detail.querySelector('.dayMacros').innerHTML=labels.map((label,i)=>
      `<span><small>${label}</small><b>${values[i]}</b> ${percent?'%':'g'}</span>`).join('');
    detail.setAttribute('aria-label','今日摄入，'+(logs.length?kcal+' 千卡，'+labels.map((label,i)=>
      label+(percent?'供能占比':'')+values[i]+(percent?'%':'克')).join('，'):'暂无记录')+'。查看饮食和运动明细');
  }
  ring.onclick=()=>display(ring.getAttribute('aria-pressed')!=='true');
  display(!!total&&ring.getAttribute('aria-pressed')==='true');
}
function kitchenMenu(){
  popup('我的',`<div class="kitchenLinks">
    ${accountEntry()}
    <button data-action="appearance"><i class="paletteIcon" aria-hidden="true"></i><span>外观<small>配色、壁纸与玻璃质感</small></span>${icon('arrow')}</button>
    ${window.shiguangLink?`<a href="${esc(window.shiguangLink)}">${icon('bowl')}<span>微信点菜<small>打开食光小程序</small></span>${icon('arrow')}</a>`:''}
    ${[['plan','calendar','用餐计划','谁来做饭、采购清单和食光记忆'],['family','heart','家庭偏好','家人喜欢的味道和忌口']].map(([key,i,n,help])=>
      `<button data-action="${key==='family'?'family':'kitchenLink'}" data-id="${key}">${icon(i)}<span>${n}<small>${help}</small></span>${icon('arrow')}</button>`).join('')}
    ${account?'':`<button data-action="backup">${icon('book')}<span>数据备份<small>导出或恢复个人记录</small></span>${icon('arrow')}</button>`}
    </div>`);
  window.MealReminders?.addEntry(modal.querySelector('.kitchenLinks'));
}
function postJson(path,obj,method='POST'){
  return api(path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(obj)});
}
async function mealAction(a,b,id){
  switch(a){
    case 'appearance':return appearance.open();
    case 'account':return accountPanel();
    case 'models':return modelDialog();
    case 'saveModels':return saveModels(false);
    case 'localOnly':return saveModels(true);
    case 'spotlight':spotlight();refresh();return;
    case 'shuffle':shufflePicks();return refresh();
    case 'referenceMeal':manualScan();$('reference').open=true;return;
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
      const title=$('mealTitle').value.trim()||mealName(items);
      await saveEntry('diary',id,{title,day,items,per,percent:+$('portion').value});
      if(!id&&day===today())window.MealReminders?.onLogged();
      return savedEntry(day,id?'餐食已更新':day===today()?'已经记好了，今天也在认真照顾自己。':'已补记这一天的餐食');
    }
    case 'logDish':return logDish(id?find(id):current);
    case 'scanRecipe':return scanRecipe();
    default:return wellnessAction(a,b,id);
  }
}// 标签页重新打开后回到本机，选择文字服务不会自动上传照片。
let providers=[],routes={text:'local',vision:'local'};
function updateProviderLabel(){
  $('modelsBtn').innerHTML=icon('star')+(Object.values(routes).some(r=>r!=='local')?'云端已选':'模型');
  const note=$('scope');
  note.hidden=routes.text==='local'&&routes.vision==='local';
  const type=providers.find(m=>m.id===routes.vision)?.video===false?'仅单图':'看图与视频';
  note.textContent='文字 · '+(routes.text==='local'?'本机':routes.text)+'　'+type+' · '+(routes.vision==='local'?'本机':routes.vision);
}
function modelDialog(){
  const select=(key)=>`<select id="route-${key}"><option value="local">本机 Qwen · 不上传</option>${providers.filter(m=>key==='text'||m.vision).map(m=>`<option value="${m.id}" ${m.configured?'':'disabled'} ${routes[key]===m.id?'selected':''}>${m.provider} · ${m.id.split('/').pop()}${key==='vision'&&m.video===false?'（仅单图）':''}${m.configured?'':'（未配置）'}</option>`).join('')}</select>`;
  popup('选择小食使用的模型',`<label>文字菜谱和下一餐建议${select('text')}</label>
    <label>拍照分析、照片菜谱和短视频${select('vision')}</label>
    <div class="warm">切换后，文字请求会把输入与家庭口味发送给所选平台；搭配建议还包含候选菜和参考营养量。图像请求会发送压缩照片，视频请求会发送抽样画面和旁白转写。录音识别留在电脑上。</div>
    <p class="sub">仅对本次页面有效。云端需要账户和密钥，试用额度、限速和费用以对应平台及套餐为准。是否配置不代表授权测试通过。</p>
    <details><summary>如何连接云端？</summary><p class="sub">在电脑上停止服务，按《模型接入》说明用 run_cloud 启动。只填要使用的平台密钥，其他按回车跳过。重开页面后再选择模型。请勿在聊天或仓库里填写密钥。</p>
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
  if($('progress').querySelector('[data-action=models]'))$('progress').replaceChildren();
  updateProviderLabel();closeModal();toast($('scope').hidden?'当前使用本机模型。':'本页将按所选平台处理请求。');
}
