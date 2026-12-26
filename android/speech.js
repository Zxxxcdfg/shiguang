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

  // Only convert explicit grams. Avoid guessing quantities like 一碗 or 一百五.
  function normalize(text){
    const raw=text.replace(/[，。！？、\s]/g,'');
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

  function unweighed(){
    return [...$('scanRows').children].filter(row=>
      row.querySelector('select').value!==''&&!row.querySelector('input').value);
  }
  function suggest(text){
    const field=$('foodSearch'),heard=$('mealHeard');
    const query=normalize(text);
    const grams=query.match(/^(\d{1,4})克$/);
    if(grams){
      const rows=unweighed();
      if(rows.length!==1||+grams[1]===0){
        heard.textContent='听到「'+text+'」，请连同食物名一起说。';
        return;
      }
      const row=rows[0],select=row.querySelector('select'),food=select.value;
      const button=document.createElement('button');
      button.className='soft';button.type='button';
      button.textContent='填入'+foods[food][0]+' · '+grams[1]+' g';
      button.onclick=()=>{
        heard.replaceChildren();
        const input=row.querySelector('input');
        if(!row.isConnected||select.value!==food||input.value)return;
        input.value=grams[1];input.dispatchEvent(new Event('input',{bubbles:true}));
      };
      heard.replaceChildren(button);
    }else{
      field.value=query;
      field.dispatchEvent(new Event('input',{bubbles:true}));
      heard.textContent='听到「'+text+'」，请核对。';
    }
    field.scrollIntoView({block:'center'});
  }
  return {transcribe,receive,cancel,suggest,needsWeight:()=>unweighed().length===1};
})();
