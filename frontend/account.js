'use strict';
// 仅连接版启用。会话与个人记录只保存在当前页面内存，不写入访客存储。
let account=null;
const personalKeys=['diary','work','profile'];

function accountEntry(){
  if(standalone)return '';
  const name=account?esc(account.name):'登录或注册';
  return `<button data-action="account">${icon('person')}<span>${name}<small>${account?'刷新记录或退出登录':'在同一台电脑上同步个人记录'}</small></span>${icon('arrow')}</button>`;
}
function unpackJournal(journal){
  const diary=journal.diary.map(row=>({...row,items:row.items.map(i=>({
    ...i,grams:i.whole*row.percent/100
  }))}));
  return validateBackup({...journal,diary,app:'shiguang',version:1});
}
function packJournal(data){
  return {version:account.version,profile:data.profile,work:data.work,
    diary:data.diary.map(({id,title,day,percent,items})=>({id,title,day,percent,
      items:items.map(({food,whole})=>({food,whole}))}))};
}
async function accountRequest(path,method='GET',data){
  const headers={'Content-Type':'application/json'};
  if(account)headers.Authorization='Bearer '+account.token;
  return api('account/'+path,{method,headers,body:JSON.stringify(data),cache:'no-store',signal:AbortSignal.timeout(12000)});
}
function resetAccount(next,message){
  account=next;
  closeModal();selectedDay='';navigate('home');
  toast(message);
}
async function pendingAccount(task){
  if(modal.inert)throw Error('请等当前操作完成。');
  modal.inert=true;
  try{return await task()}
  catch(e){
    if(e.status===401&&account)resetAccount(null,'登录过期，已回到访客模式。');
    if(e.name==='TimeoutError')throw Error('等待超时，请重新登录核对记录。');
    throw e;
  }finally{modal.inert=false}
}
async function savePersonal(changes){
  if(window.DeviceJournal)return pendingAccount(()=>DeviceJournal.save(changes));
  if(!account){
    for(const [key,value] of Object.entries(changes)){
      if(value===undefined)localStorage.removeItem(localKey(key));else remember(key,value);
    }
    return;
  }
  const next={...account.data,...changes};
  const saved=await pendingAccount(()=>accountRequest('journal','PUT',packJournal(next)));
  account.data=next;account.version=saved.version;
}
function accountPanel(register=false){
  if(standalone)return;
  if(account){
    popup(account.name,`<p class="sub">饮食、运动和目标已保存在所连接的电脑上。菜谱与计划仍由这台电脑共用。</p>
      <button id="refreshAccount" class="primary">刷新记录</button>
      <button id="signOut" class="ghost">退出登录</button>`);
    $('refreshAccount').onclick=()=>pendingAccount(async()=>{
      const journal=await accountRequest('journal');
      resetAccount({...account,version:journal.version,data:unpackJournal(journal)},'个人记录已刷新');
    }).catch(report);
    $('signOut').onclick=()=>pendingAccount(async()=>{
      let message='已退出，回到访客模式。';
      try{await accountRequest('session','DELETE')}
      catch{message='本机已退出，电脑上的会话将在到期后失效。'}
      resetAccount(null,message);
    }).catch(report);
    return;
  }
  popup(register?'注册账号':'登录食光',`<form class="stack" id="credentials">
    <label>账号<input name="name" required minlength="2" maxlength="24" autocomplete="username" placeholder="汉字、字母、数字或下划线"></label>
    <label>密码<input name="password" type="password" required minlength="10" maxlength="128" placeholder="至少 10 位" autocomplete="${register?'new':'current'}-password"></label>
    <p class="sub">账号仅在所连接的电脑上有效。登录后新增的饮食、运动和目标会保存到这台电脑，访客记录留在原处。菜谱和计划仍然共用。</p>
    <button type="submit" class="primary">${register?'注册并登录':'登录'}</button>
    <button type="button" class="ghost" id="switchAccount">${register?'已有账号，去登录':'创建账号'}</button></form>`);
  $('switchAccount').onclick=()=>accountPanel(!register);
  $('credentials').onsubmit=e=>{
    e.preventDefault();
    const credentials=Object.fromEntries(new FormData(e.target));
    pendingAccount(async()=>{
      const {name,token,journal}=await accountRequest(register?'register':'login','POST',credentials);
      resetAccount({name,token,data:unpackJournal(journal),version:journal.version},'已登录 · '+name);
    }).catch(report);
  };
}
