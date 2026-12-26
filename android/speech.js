// Only the packaged Android page can send short PCM clips to the local recognizer.
window.MealSpeech=(()=>{
  let serial=0,pending;
  function receive(id,text){
    if(!pending||pending.id!==id)return;
    const job=pending;
    pending=null;clearTimeout(job.timer);
    if(text===null)job.reject(Error('语音识别暂不可用，请手动输入。'));
    else job.resolve(text);
  }
  function cancel(){
    if(pending)receive(pending.id,'');
  }
  function transcribe(audio){
    cancel();
    return new Promise((resolve,reject)=>{
      const id=String(++serial);
      pending={id,resolve,reject,timer:setTimeout(()=>receive(id,null),12000)};
      const reader=new FileReader();
      reader.onerror=()=>receive(id,null);
      reader.onload=()=>{
        if(pending?.id!==id)return;
        const data=id+':'+reader.result.split(',')[1];
        if(prompt('shiguang:listen',data)!=='ok')receive(id,null);
      };
      reader.readAsDataURL(audio);
    });
  }

  // Convert explicit grams here. Household measures need a matching food before estimation.
  function normalize(text){
    const clean=text.replace(/[，。！？、\s]/g,'')
      .replace(/^(?:帮我记(?:一下|下)?|(?:我)?(?:今天|刚刚|刚|早餐|午餐|晚餐|早上|中午|晚上)?(?:吃|喝)了|记录一下)/,'');
    // Move a single leading measure after the food name so it uses the same search.
    const raw=clean.replace(/^([零〇一二两三四五六七八九十百千\d]+克)([^克]+)$/,'$2$1');
    const match=raw.match(/([零〇一二两三四五六七八九十百千]+)克$/);
    if(!match)return raw;
    let total=0,digit=0,previous=10000,zero=false;
    for(const char of match[1].replaceAll('两','二').replaceAll('〇','零')){
      const unit={十:10,百:100,千:1000}[char];
      if(unit){
        if(unit>=previous||(!digit&&(unit!==10||total)))return raw;
        total+=(digit||1)*unit;
        previous=unit;digit=0;zero=false;
      }else if(char==='零'){
        if(!total||digit||zero)return raw;
        zero=true;
      }else{
        if(digit)return raw;
        digit='零一二三四五六七八九'.indexOf(char);
      }
    }
    if((total&&previous>=100&&digit&&!zero)||(zero&&!digit))return raw;
    return raw.slice(0,match.index)+(total+digit)+'克';
  }

  function selected(){
    return [...$('scanRows').children].filter(row=>row.querySelector('select').value!=='');
  }
  function suggest(text){
    const field=$('foodSearch'),heard=$('mealHeard');
    const query=normalize(text);
    const correction=query.match(/^(.*?)(?:改成|改为|换成)(\d{1,4})克$/);
    const grams=correction?.[2]??query.match(/^(\d{1,4})克$/)?.[1];
    if(grams){
      const name=pantryName(correction?.[1]||'');
      const rows=selected().filter(row=>{
        const food=row.querySelector('select').value;
        return correction?(!correction[1]||pantryName(foods[food][0])===name):!row.querySelector('input').value;
      });
      if(rows.length!==1||+grams===0){
        heard.textContent='听到「'+text+'」，请核对要修改的食物。';
        return;
      }
      const row=rows[0],select=row.querySelector('select'),food=select.value;
      const input=row.querySelector('input'),old=input.value;
      const button=document.createElement('button');
      button.className='confirmGrams';button.type='button';
      const detail=document.createElement('span');
      detail.textContent=foods[food][0];
      const weight=document.createElement('strong');
      weight.textContent=(old?old+' g → ':'')+grams+' g';
      detail.append(weight);button.append(detail);
      const confirm=document.createElement('b');
      confirm.textContent=old?'确认修改':'填入';
      button.append(confirm);
      button.onclick=()=>{
        heard.replaceChildren();
        if(!row.isConnected||select.value!==food||input.value!==old)return;
        input.value=grams;input.dispatchEvent(new Event('input',{bubbles:true}));
        row.scrollIntoView({block:'nearest'});
      };
      heard.replaceChildren(button);
    }else{
      field.value=query;
      field.dispatchEvent(new Event('input',{bubbles:true}));
      heard.textContent='听到「'+text+'」，请核对。';
    }
    (grams?heard:field).scrollIntoView({block:'nearest'});
  }
  function hint(){
    const rows=selected();
    if(rows.filter(row=>!row.querySelector('input').value).length===1)return '两百克';
    return rows.length===1?'改成一百五十克':'米饭两百克';
  }
  return {transcribe,receive,cancel,suggest,hint,normalize};
})();
