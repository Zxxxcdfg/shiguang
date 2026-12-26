'use strict';
// An empty selection follows the device's local date, including at midnight.
let selectedDay='';
const journalDay=()=>selectedDay||today();
const entriesFor=(key,day)=>readLocal(key,[]).filter(row=>row.day===day);
function shiftDay(day,delta){
  const date=new Date(day+'T00:00:00Z');
  date.setUTCDate(date.getUTCDate()+delta);
  return date.toISOString().slice(0,10);
}
function validDay(day){
  return typeof day==='string'&&/^[1-9]\d{3}-\d\d-\d\d$/.test(day)&&day<=today()&&
    Number.isFinite(Date.parse(day))&&shiftDay(day,0)===day;
}
function dateField(day,id){
  return `<label class="entryDate">记录日期<input type="date" required id="${id}" value="${day}" min="1000-01-01" max="${today()}"></label>`;
}
function selectDay(day){
  if(!validDay(day))return toast('请选择今天或更早的日期');
  selectedDay=day===today()?'':day;
  diary();updateGoals();
}
async function saveEntry(key,id,entry){
  if(!validDay(entry.day))throw Error('请选择今天或更早的日期');
  // Retain the full list, including records added since the editor was opened.
  const list=readLocal(key,[]);
  if(id){
    const index=list.findIndex(row=>row.id===id);
    if(index<0)throw Error('这条记录已删除，请关闭后重试');
    list[index]={...entry,id};
  }else list.unshift({...entry,id:newId()});
  await savePersonal({[key]:list});
}
function savedEntry(day,message){
  closeModal();
  if(view!=='fitness')navigate('fitness');
  selectDay(day);
  toast(message);
}
function getEntry(key,id){
  const row=readLocal(key,[]).find(entry=>entry.id===id);
  if(!row)throw Error('记录已变更，请重新选择日期');
  return row;
}
function removeEntry(key,id){
  const row=getEntry(key,id);
  const name=key==='diary'?row.title:activities[row.index][1];
  popup('删除这条记录？',`<p>${esc(row.day)} · ${esc(name)}</p>
    <div class="grid2">${btn('close','取消','ghost')}<button id="confirmDelete" class="danger">确认删除</button></div>`);
  $('confirmDelete').onclick=async()=>{
    try{
      await savePersonal({[key]:readLocal(key,[]).filter(r=>r.id!==id)});
      closeModal();diary();updateGoals();toast('已删除这条记录');
    }catch(e){report(e)}
  };
}
function calendar(day,marked){
  const now=today(),end=shiftDay(day,Math.min(3,Math.round((Date.parse(now)-Date.parse(day))/86400000)));
  const dates=Array.from({length:7},(_,i)=>shiftDay(end<'1000-01-07'?'1000-01-07':end,i-6));
  return `<div class="journalDate">
    ${btn('prevDay',icon('arrow'),'dateArrow','aria-label="前一天" '+(day==='1000-01-01'?'disabled':''))}
    <input type="date" id="journalDay" aria-label="查看日期" value="${day}" min="1000-01-01" max="${now}">
    ${btn('nextDay',icon('arrow'),'dateArrow','aria-label="后一天" '+(day===now?'disabled':''))}
    ${btn('goToday','今天','todayBtn',day===now?'disabled':'')}
    </div><div class="journalWeek">${dates.map(d=>{
      const label=d===now?'今':'日一二三四五六'[new Date(d).getUTCDay()];
      return btn('viewDay',`<small>${label}</small><b>${+d.slice(-2)}</b>`,marked.has(d)?'marked':'',
        `data-id="${d}" aria-label="${d}${marked.has(d)?' 有记录':''}" aria-pressed="${d===day}"`);
    }).join('')}</div>`;
}
function diary(){
  const target=$('diary');
  if(!target)return;
  const day=journalDay(),isToday=day===today();
  target.parentElement.classList.toggle('pastDay',!isToday);
  const allMeals=readLocal('diary',[]),allWork=readLocal('work',[]);
  const logs=allMeals.filter(m=>m.day===day),work=allWork.filter(w=>w.day===day);
  const marked=new Set([...allMeals,...allWork].map(row=>row.day));
  const sums=mealTotals(logs),weight=readLocal('profile',null)?.weight;
  const minutes=work.reduce((sum,w)=>sum+w.mins,0);
  const net=work.reduce((sum,w)=>sum+burn(w.weight||weight,w.index,w.mins).net,0);
  const macros=values=>`蛋白质 ${values[1].toFixed(1)} g · 碳水 ${values[2].toFixed(1)} g · 脂肪 ${values[3].toFixed(1)} g`;
  const controls=(row,edit,remove)=>`<div class="journalTools">
    ${edit==='editMeal'?btn('repeatMeal','再记一餐','secondary',`data-id="${esc(row.id)}"`):''}
    ${btn(edit,'编辑','soft',`data-id="${esc(row.id)}"`)}
    ${btn(remove,'删除','danger',`data-id="${esc(row.id)}"`)}</div>`;
  target.innerHTML=calendar(day,marked)+`
    <div class="journalSummary"><div><small>${isToday?'今日':'当日'}摄入</small>
      <strong>${logs.length?Math.round(sums[0]):'—'} kcal</strong></div>
      <div><small>运动净消耗</small><strong>${Number.isFinite(net)&&work.length?Math.round(net):'—'} kcal</strong></div>
      ${logs.length?`<div class="journalMacros">${macros(sums)}</div>`:''}</div>
    <div class="between"><h3>饮食 · ${logs.length} 餐</h3>${btn(isToday?'scan':'addPastMeal',icon('plus')+(isToday?'记一餐':'补记饮食'),'soft')}</div>
    ${logs.map(m=>`<details class="journalRow"><summary>${esc(m.title)}${m.percent&&m.percent<100?' · '+esc(m.percent)+'%':''} · ${Math.round(m.per[0])} kcal</summary>
      <p class="journalMacros">${macros(m.per)}</p>
      <p class="sub">${m.items.map(i=>esc(foods[i.food][0])+' '+(+i.grams.toFixed(2))+' g').join('、')}</p>
      ${controls(m,'editMeal','unlog')}</details>`).join('')}
    <div class="between"><h3>运动 · ${minutes} 分钟</h3>${btn('workout',icon('plus')+(isToday?'记运动':'补记运动'),'soft')}</div>
    ${work.map(w=>`<details class="journalRow"><summary>${activities[w.index][1]} · ${w.mins} 分钟</summary>
      <p class="sub">${w.weight||weight?'按 '+(w.weight||weight)+' kg 估算，净消耗约 '+Math.round(burn(w.weight||weight,w.index,w.mins).net)+' kcal':'暂无体重数据'}</p>
      ${controls(w,'editWork','removeWork')}</details>`).join('')}
    ${!logs.length&&!work.length?'<p class="sub">这天还没有记录。日期下的小圆点表示已有记录。</p>':''}`;
  $('journalDay').onchange=e=>{if(validDay(e.target.value))selectDay(e.target.value);else e.target.value=day};
  $('goals').hidden=!isToday;
}
function journalAction(a,id){
  switch(a){
    case 'prevDay':return selectDay(shiftDay(journalDay(),-1));
    case 'nextDay':return selectDay(shiftDay(journalDay(),1));
    case 'goToday':return selectDay(today());
    case 'viewDay':return selectDay(id);
    case 'addPastMeal':return manualScan(journalDay());
    case 'repeatMeal':return manualScan(today(),{...getEntry('diary',id),id:''});
    case 'editMeal':return manualScan(journalDay(),getEntry('diary',id));
    case 'editWork':return workout(getEntry('work',id));
    case 'unlog':return removeEntry('diary',id);
    case 'removeWork':return removeEntry('work',id);
    case 'trends':return openTrends();
    case 'backup':if(!account)return backupPanel();
  }
}

// Backups include personal records only. Never copy the full site storage.
const backupLimit=8*1024*1024;
function backupPanel(){
  const meals=readLocal('diary',[]).length,work=readLocal('work',[]).length;
  popup('数据备份',`<div class="journalSummary"><div><small>饮食记录</small><strong>${meals} 餐</strong></div>
    <div><small>运动记录</small><strong>${work} 次</strong></div></div>
    <p class="sub">仅备份当前模式的个人记录。JSON 文件未加密，可能含体重，请保存在安全位置。</p>
    ${readLocal('profile',null)?'<label class="check"><input id="includeProfile" type="checkbox">同时备份个人资料与目标</label>':''}
    <button class="primary" id="exportJournal">导出备份</button>
    <button class="ghost" id="openBackup">从文件恢复</button>
    <input id="backupFile" type="file" accept="application/json,.json" hidden>
    <p id="backupStatus" role="status" class="sub"></p>
    <div id="restorePreview" class="stack" hidden></div>`);
  const status=$('backupStatus'),preview=$('restorePreview'),file=$('backupFile');
  $('exportJournal').onclick=()=>{
    try{
      const profile=readLocal('profile',null);
      const backup={app:'shiguang',version:1,diary:readLocal('diary',[]),work:workWithWeight(profile?.weight)};
      if($('includeProfile')?.checked&&profile)backup.profile=profile;
      // Export only fields supported by our importer, including for older records.
      const text=JSON.stringify({app:backup.app,version:backup.version,...validateBackup(backup)});
      const blob=new Blob([text],{type:'application/json'});
      if(blob.size>backupLimit)throw Error('文件超过 8 MB，未导出，请保留本机数据。');
      if(window.shiGuangAndroid){
        const result=prompt('shiguang:backup',text);
        status.textContent=result==='saving'?'请选择保存位置。':'无法打开文件选择器，请重试。';
        return;
      }
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);a.download='ShiGuang-'+today()+'.json';
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      status.textContent='已请求下载，请检查下载目录。';
    }catch(e){report(e)}
  };
  $('openBackup').onclick=()=>file.click();
  file.onchange=async()=>{
    const input=file.files[0];file.value='';
    if(!input)return;
    preview.hidden=true;preview.replaceChildren();
    status.textContent='正在检查备份…';
    $('openBackup').disabled=true;
    try{
      if(input.size>backupLimit)throw Error('文件超过 8 MB。');
      const data=validateBackup(JSON.parse(await input.text()));
      if(!preview.isConnected)return;
      const counts=['diary','work'].map(key=>missingRecords(readLocal(key,[]),data[key]).length);
      const addProfile=data.profile&&!readLocal('profile',null);
      status.textContent='可新增 '+counts[0]+' 餐、'+counts[1]+' 次运动。同一编号保留本机记录。';
      if(!counts.some(Boolean)&&!addProfile){status.textContent='没有可新增的记录。';return}
      preview.innerHTML=(addProfile?'<label class="check"><input id="restoreProfile" type="checkbox">恢复个人资料与目标</label>':'')+
        '<button class="primary" id="confirmRestore">确认恢复</button>';
      preview.hidden=false;
      const confirm=$('confirmRestore');
      if(!counts.some(Boolean)){
        confirm.disabled=true;
        $('restoreProfile').onchange=e=>confirm.disabled=!e.target.checked;
      }
      confirm.onclick=async()=>{
        try{
          const count=await mergeBackup(data,$('restoreProfile')?.checked);
          closeModal();selectDay(today());
          toast(count?'已恢复 '+count+' 条数据':'没有可新增的记录');
        }catch(e){report(e)}
      };
      preview.scrollIntoView({block:'nearest'});
    }catch(e){status.textContent=(e instanceof SyntaxError?'无法读取 JSON 文件。':e.message)+' 本机记录未更改。'}
    finally{if(file.isConnected)$('openBackup').disabled=false}
  };
}
function validateBackup(data){
  const requireValid=ok=>{if(!ok)throw Error('备份内容不完整或格式有误。')};
  const between=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
  if(data?.app!=='shiguang'||data.version!==1)throw Error('请使用受支持的食光备份文件。');
  const result={diary:[],work:[]};
  for(const key of ['diary','work']){
    const ids=new Set();
    requireValid(Array.isArray(data[key]));
    for(const record of data[key]){
      requireValid(record&&typeof record.id==='string'&&/^[a-f0-9]{32}$/.test(record.id)&&!ids.has(record.id)&&validDay(record.day));
      const {id,day}=record;
      ids.add(id);
      if(key==='work'){
        const {index,mins,weight}=record;
        requireValid(Number.isInteger(index)&&activities[index]&&Number.isInteger(mins)&&between(mins,1,480));
        requireValid(weight===undefined||between(weight,30,300));
        result.work.push({id,day,index,mins,weight});
      }else{
        const {title,percent=100}=record;
        requireValid(typeof title==='string'&&title.trim()&&title.length<=100&&Number.isInteger(percent)&&between(percent,1,100));
        requireValid(Array.isArray(record.items)&&between(record.items.length,1,60));
        const items=record.items.map(i=>{
          requireValid(i&&Number.isInteger(i.food)&&foods[i.food]&&between(i.grams,0.001,10000));
          const whole=i.whole??+(i.grams*100/percent).toPrecision(14);
          requireValid(between(whole,0.1,10000)&&Math.abs(whole*percent/100-i.grams)<1e-7);
          return {food:i.food,name:foods[i.food][0],grams:i.grams,whole};
        });
        // Recalculate from food IDs and actual quantities, never trust imported totals.
        const {per}=estimate({ingredients:items,servings:1});
        result.diary.push({id,day,title,items,percent,per});
      }
    }
  }
  if(data.profile!==undefined){
    requireValid(data.profile);
    const {age,sex,height,weight,factor,aim,train,special}=data.profile;
    requireValid(Number.isInteger(age)&&between(age,19,59)&&['m','f'].includes(sex)&&between(height,100,240)&&between(weight,30,300));
    requireValid(activityFactors.some(([v])=>v===factor)&&Number.isInteger(aim)&&goalNames[aim]&&
      typeof train==='boolean'&&typeof special==='boolean');
    result.profile={age,sex,height,weight,factor,aim,train,special};
  }
  return result;
}
function missingRecords(current,restored){
  const existing=new Set(current.map(row=>row.id));
  return restored.filter(row=>!existing.has(row.id));
}
async function mergeBackup(data,withProfile){
  const changes={},previous={};
  let count=0;
  for(const key of ['diary','work']){
    const list=readLocal(key,[]),added=missingRecords(list,data[key]);
    if(added.length)changes[key]=[...list,...added];
    count+=added.length;
  }
  if(withProfile&&data.profile&&!readLocal('profile',null)){
    changes.profile=data.profile;count++;
  }
  if(window.DeviceJournal){
    await savePersonal(changes);
    return count;
  }
  // Revert earlier writes if the next key cannot fit in local storage.
  try{
    for(const [key,value] of Object.entries(changes)){
      const old=localStorage.getItem(localKey(key));
      remember(key,value);
      previous[key]=old;
    }
  }catch(e){
    for(const [key,old] of Object.entries(previous)){
      if(old===null)localStorage.removeItem(localKey(key));else localStorage.setItem(localKey(key),old);
    }
    throw Error('恢复失败，已保留原记录。请检查本机空间。');
  }
  return count;
}
