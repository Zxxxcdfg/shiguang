// Model label, possible dish, USDA FoodData Central IDs. Never infer portion weight.
window.FoodVision=(()=>{
  const matches=[
    [['banana'],'香蕉',173944],
    [['apple'],'苹果',171688],
    [['orange'],'橙子',169097],
    [['broccoli'],'西兰花',169967,170379],
    [['carrot'],'胡萝卜',170394,170393],
    [['pizza','Neapolitan pizza','New York-style pizza','Chicago-style pizza'],'披萨',170317],
    [['White rice'],'米饭',168878,169704],
    [['Fried rice','Thai fried rice','Yangzhou fried rice','Kimchi fried rice','American fried rice','Arroz chaufa','Hokkien fried rice'],'炒饭',167668],
    [['Kung Pao chicken'],'宫保鸡丁',167676],
    [['Sweet and sour pork'],'糖醋里脊',168082],
    [['Chicken nugget'],'炸鸡块',168079],
    [['Peking duck','Zhangcha duck'],'烤鸭',172409],
    [['White boiled shrimp'],'虾仁',171971],
    [['Tea egg','Soy egg','Deviled egg'],'蛋类',173424],
    [['Chow mein','Shanghai fried noodles'],'炒面',168083,167677],
    [['Cheese fries','Carne asada fries'],'薯条 · 按食材分别记',167672],
    [['Spaghetti','Spaghetti aglio e olio','Macaroni and cheese','Pasta salad','Macaroni salad'],'意面 · 按食材分别记',169737],
    [['Muesli'],'混合麦片 · 按食材分别记',173904],
    [['Creamed eggs on toast','Breakfast sandwich'],'鸡蛋吐司 · 按食材分别记',174924,172688,173423],
    [['Sandwich','Club sandwich','Chicken sandwich','Cheese sandwich'],'三明治 · 按食材分别记',172688,174924],
    [['Hainanese chicken rice','Claypot chicken rice'],'鸡饭 · 按食材分别记',168878,172388],
    [['Stir-fried tomato and scrambled eggs'],'番茄炒蛋 · 按食材分别记',172187,170457],
    [['Greek salad','Cobb salad','Salade niçoise','Garden salad'],'沙拉 · 按食材分别记',169249,168409,170457],
    [['Mapo doufu'],'麻婆豆腐 · 按食材分别记',172476,172449,171794,167903],
    [['Red braised pork belly'],'红烧肉 · 按食材分别记',167812,174277,169655],
    [['Twice-cooked pork'],'回锅肉 · 按食材分别记',167812,170427],
    [['Tomato and egg soup'],'番茄蛋汤 · 按食材分别记',170457,171287],
    [['Chinese steamed eggs','Egg drop soup'],'蒸蛋或蛋汤 · 按食材分别记',171287],
    [['Duck rice'],'鸭肉饭 · 按食材分别记',168878,172409],
    [['Moo shu pork'],'木须肉 · 按食材分别记',168249,172187,168581,168409],
    [['Omurice'],'蛋包饭 · 按食材分别记',167668,173423],
    [['Dandan noodles','Hot dry noodles','Biangbiang noodles','Chinese noodles','Beef noodle soup','Oil noodles'],'面食 · 核对面条和配料',169732],
    [['Beef chow fun'],'干炒牛河 · 按食材分别记',168914,169137,170005],
    [['Fried eggplant','Eggplant Salad'],'茄子 · 按食材分别记',169228,170000],
    [['Potato salad','Mashed potato'],'土豆 · 按食材分别记',170438],
    [['Chicken curry','Orange chicken','Sesame chicken',"Dong'an chicken","Beggar's Chicken",'Bon bon chicken','Fujian red wine chicken'],'鸡肉菜 · 核对部位和配料',171054,172388],
    [['Tuna fish sandwich'],'金枪鱼三明治 · 按食材分别记',172688,173709],
    [['Milk toast'],'牛奶吐司 · 按食材分别记',174924,171265],
    [['Soybean sprout'],'豆芽',169957,169137],
    [['Cabbage roll'],'卷心菜卷 · 按食材分别记',169976,167903],
    [['Soy sauce chicken','White cut chicken','Wenchang chicken'],'鸡肉 · 按食材分别记',172388,171054],
    [['Pho','Crossing-the-bridge noodles'],'米粉 · 按食材分别记',168914],
  ];
  // Only use exact dish names here. A whole dish's weight cannot be assigned to a single ingredient.
  const aliases=new Map([
    ['番茄炒鸡蛋','番茄炒蛋'],['西红柿炒鸡蛋','番茄炒蛋'],['西红柿炒蛋','番茄炒蛋'],['鸡蛋炒西红柿','番茄炒蛋'],
    ['番茄鸡蛋汤','番茄蛋汤'],['西红柿鸡蛋汤','番茄蛋汤'],['西红柿蛋汤','番茄蛋汤'],
    ['蒸蛋','蒸蛋或蛋汤'],['鸡蛋羹','蒸蛋或蛋汤'],['蒸水蛋','蒸蛋或蛋汤'],['蛋花汤','蒸蛋或蛋汤'],
    ['海南鸡饭','鸡饭'],['烤鸭饭','鸭肉饭'],
    ['白切鸡','鸡肉'],['文昌鸡','鸡肉'],['豉油鸡','鸡肉'],['蛋炒饭','炒饭'],['鸡蛋炒饭','炒饭'],
    ['西蓝花','西兰花'],['卤蛋','水煮蛋'],['卤鸡蛋','水煮蛋'],['茶叶蛋','水煮蛋'],
    ['宫爆鸡丁','宫保鸡丁'],['玉米粒','玉米'],['黄瓜条','黄瓜']
  ]);
  function lookup(name){
    const key=aliases.get(name)||name;
    if(/^(黄焖|红烧|卤)?(带骨)?鸡肉?块$/.test(name))return {cuts:[169,170,112]};
    if(/^(卤|酱|红烧|黄焖)?(鸡腿肉?|鸭腿肉?|鸭肉)$/.test(name)){
      return {cuts:name.includes('鸭')?[90,168,169,170]:[169,170,90,168]};
    }
    if(key===name&&['鸡肉','米粉','意面'].includes(key))return {name};
    const dish=matches.find(([,title])=>title.includes(' · ')&&title.split(' · ')[0]===key);
    if(dish)return {parts:dish.slice(2)};
    return {name:key};
  }
  let request=0,timer;
  function clear(){
    ++request;clearTimeout(timer);
    $('onlineResult')?.replaceChildren();
    if($('onlineScan'))$('onlineScan').disabled=false;
    const panel=$('visionResult');
    if(panel){panel.removeAttribute('aria-busy');panel.replaceChildren()}
  }
  // A region identifies a food group. Individual foods and portions are always manual.
  const groups=new Map([
    ['grain','谷物'],['noodles','面食'],['meat','肉类'],['seafood','水产'],
    ['egg','蛋类'],['veg','蔬菜'],['broccoli','西兰花'],['carrot','胡萝卜']
  ]);
  function mixedMeal(panel,labels){
    const has=key=>labels.includes(key);
    const staples=has('noodles')?[['蛋面',65],['米粉',92],['米饭',1]]:
      has('grain')&&has('meat')?[['米饭',1],['猪里脊',38],['瘦牛排',89]]:
      [['米饭',1],['蛋面',65],['米粉',92]];
    const eggOptions=has('egg')&&!has('meat')&&!has('seafood');
    const proteins=has('seafood')?[['虾仁',41],['鳕鱼',44],['三文鱼',7]]:
      eggOptions?[['水煮蛋',32],['煎蛋',33],['炒蛋',34]]:
      [['鸡腿',169,170],['鸭肉',90,168],['鸡胸',0]];
    const options=[...staples,...proteins,has('carrot')?['胡萝卜',62]:['西兰花',61],
      ['青菜',93],eggOptions?['白菜',94]:['卤蛋',32]];
    const grid=document.createElement('div');
    grid.className='mealGrid';
    const portion=document.createElement('div');
    portion.className='quickPortion';
    const review=document.createElement('button');
    review.type='button';review.className='primary';review.hidden=true;
    const choices=new Map();
    const facts=document.createElement('small');
    facts.className='chosenFacts';
    function update(){
      let kcal=0,protein=0,complete=true;
      for(const [button,{food,grams}] of choices){
        complete=complete&&!!grams;
        if(grams){
          kcal+=foods[food][2]*grams/100;
          protein+=foods[food][3]*grams/100;
        }
        const skin=foods[food][0].match(/带皮|去皮/)?.[0];
        button.querySelector('small').textContent=(skin?skin+' ':'')+(grams?grams+' g':'待填');
      }
      review.hidden=!choices.size;
      facts.textContent=complete&&choices.size?'本次所选约 '+Math.round(kcal)+' kcal · 蛋白质 '+protein.toFixed(1)+' g':'';
      review.textContent=(complete?'核对':'填写份量')+' · '+choices.size+' 项';
    }
    for(const [name,first,other] of options){
      const button=document.createElement('button');
      button.type='button';button.className='soft';
      button.setAttribute('aria-pressed','false');
      button.innerHTML=name+'<small></small>';
      if(labels.some(key=>groups.get(key)===name))button.classList.add('detected');
      button.onclick=()=>{
        portion.replaceChildren();
        if(choices.has(button)){
          choices.delete(button);
          button.setAttribute('aria-pressed','false');
          button.querySelector('small').textContent='';
          update();return;
        }
        const item={food:first,grams:null};
        choices.set(button,item);
        button.setAttribute('aria-pressed','true');
        const line=document.createElement('div');
        line.className='between';
        const note=document.createElement('small');
        line.append(note);
        function describe(){
          note.textContent=name==='卤蛋'?'卤蛋按水煮蛋估算':foods[item.food][0]+(other?' · 去骨':'');
        }
        if(other){
          const toggle=document.createElement('button');
          toggle.type='button';toggle.textContent='换去皮';
          toggle.onclick=()=>{
            item.food=item.food===first?other:first;
            toggle.textContent=item.food===first?'换去皮':'换带皮';
            describe();update();
          };
          line.append(toggle);
        }
        describe();
        const sizes=document.createElement('div');
        sizes.className='weightChoices';
        sizes.innerHTML=weightButtons(first);
        sizes.onclick=e=>{
          const pick=e.target.closest('button');
          if(!pick)return;
          item.grams=+pick.value;
          portion.replaceChildren();update();
        };
        portion.append(line,sizes);
        update();
        sizes.scrollIntoView({block:'nearest'});
      };
      grid.append(button);
    }
    const hint=document.createElement('small');
    hint.textContent='手动选择 · 按可食熟重';
    review.onclick=()=>{
      const items=[...choices.values()];
      const used=[...$('scanRows').children].filter(row=>row.querySelector('select').value||row.querySelector('input').value);
      if(used.length+items.length>60)return toast('一餐最多填写 60 项。');
      const rows=items.map(item=>addFood(item.food,item.grams,false));
      choices.clear();grid.querySelectorAll('button').forEach(b=>{
        b.setAttribute('aria-pressed','false');b.querySelector('small').textContent='';
      });
      portion.replaceChildren();update();
      $('reference').open=false;
      const missing=rows.find(row=>!row.querySelector('input').value);
      if(missing)missing.scrollIntoView({block:'center'});
      else modal.scrollTop=0;
    };
    panel.append(hint,grid,portion,facts,review);
  }
  function receive(id,label){
    const panel=$('visionResult');
    if(String(request)!==id||!panel?.hasAttribute('aria-busy'))return;
    clearTimeout(timer);
    panel.removeAttribute('aria-busy');panel.replaceChildren();
    const labels=(label||'').split('|');
    const found=labels.map(item=>matches.find(([labels])=>labels.includes(item))).filter(Boolean);
    const match=found[0];
    const name=found.length>1?found.map(item=>item[1]).join('、'):match?.[1];
    const ids=[...new Set(found.flatMap(item=>item.slice(2)))];
    const heading=document.createElement('strong');
    if(match)heading.textContent='可能是'+name;
    const correct=document.createElement('button');
    correct.type='button';correct.className='correctFood';correct.textContent=match?'改选':'搜索食物';
    correct.onclick=()=>{
      // Keep the photo and selected portions in place. Only a tap on the input opens the IME.
      const search=$('foodSearch');
      search.classList.add('searchReady');
      search.placeholder='输入食物名或克数';
      search.scrollIntoView({block:'center'});
    };
    const header=document.createElement('div');
    header.className='between';header.append(heading,correct);panel.append(header);
    if(labels.includes('Bento')||!match){
      const detected=labels.map(key=>groups.get(key)).filter(Boolean).join('、');
      heading.textContent=detected?'可能有'+detected:labels.includes('Bento')?'可能是套餐':
        label===null?'暂时无法识别':'没认准，按实物选';
      mixedMeal(panel,labels);
      return;
    }
    function choose(food,grams){
      const row=addFood(food,grams);
      if(!row)return;
      $('reference').open=false;
      modal.scrollTop=0;
      if(!grams||$('mealTotal').hidden)row.scrollIntoView({block:'nearest'});
    }
    const quickPick=ids.length===1&&!name.includes(' · ');
    const multiple=found.length>1||(ids.length>1&&name.includes(' · '));
    const selected=new Map();
    const review=document.createElement('button');
    review.type='button';review.className='primary';review.hidden=true;
    review.onclick=()=>{
      const available=60-[...$('scanRows').children].filter(row=>
        row.querySelector('select').value||row.querySelector('input').value).length;
      if(selected.size>available)return toast('一餐最多填写 60 项。');
      const rows=[...selected.values()].map(food=>addFood(food,undefined,false));
      $('reference').open=false;
      panel.replaceChildren();
      rows[0].scrollIntoView({block:'nearest'});
    };
    for(const fdc of ids){
      const food=foods.findIndex(item=>item[1]===fdc);
      const [title,,kcal,...nutrients]=foods[food];
      const button=document.createElement('button');
      button.type='button';
      button.className='foodCandidate';
      button.innerHTML=`<span class="between"><b>${esc(title)}</b><span>${quickPick?'填克数':icon('plus')+' 添加'}</span></span>
        <span class="foodEnergy"><strong>${kcal} kcal</strong> / 100 g</span>
        <span class="foodMacros">${['蛋白质','碳水','脂肪'].map((key,i)=>
          `<span>${key} <b>${nutrients[i]}</b> g</span>`).join('')}</span>`;
      // A detector can suggest raw and cooked weights for the same object. Pick one.
      const group=found.length>1?found.find(item=>item.includes(fdc)):fdc;
      if(multiple){
        button.value=food;
        button.setAttribute('aria-pressed','false');
      }
      button.onclick=()=>{
        if(!multiple)return choose(food);
        if(selected.get(group)===food)selected.delete(group);else selected.set(group,food);
        const active=new Set(selected.values());
        for(const option of panel.querySelectorAll('.foodCandidate')){
          const checked=active.has(+option.value);
          option.setAttribute('aria-pressed',checked);
          option.querySelector('.between>span').innerHTML=checked?'已选':icon('plus')+' 添加';
        }
        review.hidden=!selected.size;
        review.textContent='填写份量 · '+selected.size+' 项';
      };
      panel.append(button);
      if(quickPick){
        const quick=document.createElement('div');
        quick.className='weightChoices';
        quick.setAttribute('role','group');
        quick.setAttribute('aria-label','按份量添加'+title);
        quick.innerHTML=weightButtons(food);
        quick.onclick=e=>{
          const item=e.target.closest('button');
          if(item)choose(food,item.value);
        };
        panel.append(quick);
      }
    }
    if(multiple)panel.append(review);
  }
  // The native confirmation owns the credential. Only send a canvas re-encode without EXIF.
  function online(){
    const image=$('photoTarget')?.querySelector('img');
    const button=$('onlineScan'),result=$('onlineResult');
    if(!image?.naturalWidth)return toast('请等照片加载完成');
    if(button.disabled)return;
    const canvas=document.createElement('canvas');
    const scale=Math.min(1,896/Math.max(image.naturalWidth,image.naturalHeight));
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    try{
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const jpeg=canvas.toDataURL('image/jpeg',.85).split(',')[1];
      const state=prompt('shiguang:online',request+':'+jpeg);
      if(state!=='ok'){
        result.textContent=state==='busy'?'小食正在处理上一项，请稍后点「AI 识别」':'暂时无法联网识别';
        return;
      }
      button.disabled=true;
      result.textContent='小食正在识别…';
    }catch{toast('请换一张能正常显示的照片')}
  }

  function onlineResult(id,data,message){
    const result=$('onlineResult');
    if(!result||id!==String(request)||!$('onlineScan').disabled)return;
    $('onlineScan').disabled=false;
    result.textContent=message||'';
    if(!data?.foods?.length)return;
    const items=data.foods.map(({name,grams,detail})=>{
      const key=aliases.get(name)||name;
      const alternatives=lookup(key).cuts||({
        '禽腿':[169,170,90,168],'肉块':[112,38,89,90],'主食':[1,65,92],
        '绿叶菜':[93,50,130],'鸡蛋':[32,33,34],'蔬菜':[93,61,62]
      })[key];
      const candidates=Array.isArray(alternatives)?alternatives:foods.flatMap(([title],i)=>
        pantryName(title)===pantryName(key)?[i]:[]);
      const exact=foods.findIndex(([title])=>title===key);
      // Even a unique table match is not evidence for a tentative visual identification.
      const uncertain=/疑似|可能|不确定|待确认|看不清|无法判断/.test(detail||'');
      const food=uncertain?null:exact>=0?exact:candidates.length===1?candidates[0]:null;
      return {name,detail,photoName:name,grams,food,choices:food===null?candidates:[]};
    });
    const head=document.createElement('strong');
    head.textContent='小食识别 · '+(data.title||'本餐食物');
    result.append(head);
    const {per,missing,refs,ready}=estimate({ingredients:items,servings:1});
    const ids=items.filter(i=>i.food!==null).map(i=>i.food);
    const repeat=new Set(ids).size!==ids.length||(ids.includes(99)&&ids.length>1);
    const summary=document.createElement('p');
    if(repeat)summary.textContent='食材可能重复，核对后再计算';
    else if(ready){
      const label=missing.length?'仅 '+refs.size+' 项小计':'可见食物估算';
      summary.textContent=label+'约 '+Math.round(per[0])+' kcal';
      const macros=document.createElement('small');
      macros.textContent=['蛋白质','碳水','脂肪'].map((name,i)=>name+' '+per[i+1].toFixed(1)+' g').join(' · ');
      summary.append(macros);
    }else summary.textContent='核对食物和份量后计算营养';
    summary.className='photoSummary';
    result.append(summary);
    const details=document.createElement('details');
    details.className='photoNotes';
    const toggle=document.createElement('summary');
    toggle.textContent='识别依据与建议';
    details.append(toggle);
    for(const item of items){
      const line=document.createElement('div');
      line.className='between photoItem';
      const label=document.createElement('span'),portion=document.createElement('span');
      label.textContent=item.name;
      portion.textContent=item.grams?'约 '+item.grams+' g':'份量待填';
      if(item.food!==null){
        const [,,kcal]=foods[item.food];
        const energy=document.createElement('small');
        energy.textContent=item.grams?'约 '+Math.round(kcal*item.grams/100)+' kcal':kcal+' kcal / 100 g';
        portion.append(energy);
      }
      if(item.food===null){
        const pending=document.createElement('small');
        pending.textContent='食材待核对';
        label.append(pending);
      }
      line.append(label,portion);result.append(line);
      if(item.detail){
        const note=document.createElement('p');
        note.textContent=item.name+' · '+item.detail;
        details.append(note);
      }
    }
    for(const [title,text] of [['请核对',data.check],['小食建议',data.tip]]){
      if(!text)continue;
      const note=document.createElement('p');
      note.textContent=title+' · '+text;
      details.append(note);
    }
    const review=document.createElement('button');
    review.type='button';review.className='primary';
    review.textContent='核对 '+items.length+' 项';
    review.onclick=()=>{
      const rows=$('scanRows');
      const empty=[...rows.children].filter(row=>!row.dataset.photoName&&!row.querySelector('select').value&&!row.querySelector('input').value);
      if(rows.childElementCount-empty.length+items.length>60)return toast('一餐最多填写 60 项。');
      empty.forEach(row=>row.remove());
      items.forEach(addScanRow);
      $('separate').checked=false;
      $('reference').open=false;
      result.replaceChildren();
      updateScan();
      modal.scrollTop=0;
    };
    const back=document.createElement('button');
    back.type='button';back.textContent='看本机结果';
    back.onclick=()=>result.replaceChildren();
    const actions=document.createElement('div');
    actions.className='photoReview';
    actions.append(review,back);
    result.append(actions);
    if(details.childElementCount>1)result.append(details);
  }
  function startRecognition(){
    clear();
    $('visionResult').setAttribute('aria-busy','true');
    $('visionResult').textContent='正在本机识别…';
    return String(request);
  }
  async function recognize(image){
    const id=startRecognition();
    const target=$('photoTarget'),frame=$('foodFrame'),reset=$('resetFocus');
    try{
      await image.decode();
      if(id!==String(request)||!image.isConnected)return;
    }catch{return receive(id,null)}
    const w=image.naturalWidth,h=image.naturalHeight,short=Math.min(w,h);
    let x=.5,y=.5;
    function position(cx,cy,whole=false){
      // 按短边取景，宽幅拼盘也能缩小选区。
      const side=whole?short:Math.max(1,Math.round(short*.62));
      const edge=(coordinate,span)=>Math.max(0,Math.min(span-side,Math.round(coordinate*span-side/2)));
      const left=edge(cx,w),top=edge(cy,h);
      x=(left+side/2)/w;y=(top+side/2)/h;
      reset.hidden=whole;frame.hidden=whole;
      Object.assign(frame.style,{left:left/w*100+'%',top:top/h*100+'%',width:side/w*100+'%',height:side/h*100+'%'});
      return {left,top,side};
    }
    function focus(cx,cy,whole=false){
      if(!image.isConnected)return;
      const token=startRecognition();
      const {left,top,side}=position(cx,cy,whole);
      try{
        const canvas=document.createElement('canvas');
        const size=513;
        canvas.width=canvas.height=size;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        // Preserve both ends of a wide platter or tall photo in the first detection pass.
        if(whole&&Math.max(w,h)>short*1.45){
          const ratio=size/Math.max(w,h);
          ctx.fillStyle='#808080';ctx.fillRect(0,0,size,size);
          ctx.drawImage(image,(size-w*ratio)/2,(size-h*ratio)/2,w*ratio,h*ratio);
        }else ctx.drawImage(image,left,top,side,side,0,0,size,size);
        const jpeg=canvas.toDataURL('image/jpeg',.92).split(',')[1];
        if(prompt('shiguang:classify',token+':'+jpeg)!=='ok')return receive(token,null);
        timer=setTimeout(()=>receive(token,null),12000);
      }catch{receive(token,null)}
    }
    function point(e){
      const rect=image.getBoundingClientRect();
      return [(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height];
    }
    // 只在松手时推理，拖动只更新选框。
    target.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return;
      target.setPointerCapture(e.pointerId);
      target.classList.add('moving');
      position(...point(e));
    };
    target.onpointermove=e=>{
      if(target.hasPointerCapture(e.pointerId))position(...point(e));
    };
    target.onpointerup=e=>{
      if(!target.hasPointerCapture(e.pointerId))return;
      target.classList.remove('moving');
      focus(...point(e));
    };
    target.onpointercancel=()=>{
      target.classList.remove('moving');
      focus(.5,.5,true);
    };
    target.onclick=e=>{if(!e.detail&&!e.pointerType)focus(x,y)};
    target.onkeydown=e=>{
      const delta={ArrowLeft:[-.2,0],ArrowRight:[.2,0],ArrowUp:[0,-.2],ArrowDown:[0,.2]}[e.key];
      if(delta){e.preventDefault();focus(x+delta[0],y+delta[1])}
    };
    reset.onclick=()=>focus(.5,.5,true);
    focus(.5,.5,true);
    // Only a newly decoded photo opens confirmation. Focusing and resetting stay local.
    online();
  }
  return {recognize,receive,clear,lookup,online,onlineResult};
})();
