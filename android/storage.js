// The WebView can exit before a localStorage write reaches disk. Wait for a
// durable transaction before reporting success or acknowledging a reminder.
window.DeviceJournal=(()=>{
  let db,data,appearance;
  const ready=new Promise((resolve,reject)=>{
    const request=indexedDB.open('shiguang',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('journal');
    request.onerror=()=>reject(Error('无法打开本机记录，请检查存储空间并重启食光。'));
    request.onsuccess=()=>{
      db=request.result;
      const store=db.transaction('journal').objectStore('journal');
      const theme=store.get('appearance');
      theme.onsuccess=()=>{appearance=theme.result};
      const read=store.get('personal');
      read.onerror=()=>reject(Error('无法读取本机记录，请重启食光。'));
      read.onsuccess=()=>{
        // Old versions used three keys. Keep them intact until the first successful commit.
        try{
          data=read.result??Object.fromEntries(personalKeys.map(key=>[key,readLocal(key)]));
          resolve();
        }catch{reject(Error('旧版记录读取失败，已保留原数据。'))}
      };
    };
  });
  async function write(key,value){
    await ready;
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('journal','readwrite',{durability:'strict'});
      tx.onabort=()=>reject(Error('未能保存，请检查本机空间后重试。'));
      tx.oncomplete=resolve;
      tx.objectStore('journal').put(value,key);
    });
  }
  async function saveAppearance(value){
    await write('appearance',value);
    appearance=value;
  }
  async function save(changes){
    await ready;
    const next={...data,...changes};
    await write('personal',next);
    data=next;
    for(const key of personalKeys)localStorage.removeItem(localKey(key));
  }
  return {ready,save,saveAppearance,get data(){return data},get appearance(){return appearance}};
})();
