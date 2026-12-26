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
    ['宫爆鸡丁','宫保鸡丁']
  ]);
  function lookup(name){
    const key=aliases.get(name)||name;
    if(key===name&&['鸡肉','米粉','意面'].includes(key))return {name};
    const dish=matches.find(([,title])=>title.includes(' · ')&&title.split(' · ')[0]===key);
    if(dish)return {parts:dish.slice(2)};
    return {name:key};
  }
  let request=0,timer;
  function clear(){
    ++request;clearTimeout(timer);
    $('visionResult')?.replaceChildren();
  }
  function receive(id,label){
    const panel=$('visionResult');
    if(String(request)!==id||!panel)return;
    clear();
    const match=matches.find(([labels])=>labels.includes(label));
    if(!match){
      panel.textContent=label===null?'识别暂不可用，可在下方搜索食物。':'没认准，点一下照片里的食物，或直接搜索。';
      return;
    }
    const [,name,...ids]=match;
    const heading=document.createElement('strong');
    heading.textContent='可能是'+name;
    const correct=document.createElement('button');
    correct.type='button';correct.className='correctFood';correct.textContent='改选';
    correct.onclick=()=>{
      $('reference').open=false;
      $('foodSearch').focus();
    };
    const header=document.createElement('div');
    header.className='between';header.append(heading,correct);panel.append(header);
    for(const fdc of ids){
      const food=foods.findIndex(item=>item[1]===fdc);
      const [title,,kcal,protein]=foods[food];
      const button=document.createElement('button');
      button.type='button';
      button.innerHTML='<b>'+esc(title)+'</b><small>每 100 g · '+kcal+' kcal · 蛋白质 '+protein+' g</small>';
      button.onclick=()=>{
        if(!addFood(food))return;
        $('reference').open=false;
        modal.scrollTop=0;
        $('scanRows').lastElementChild.scrollIntoView({block:'nearest'});
      };
      panel.append(button);
    }
  }
  async function recognize(image){
    clear();
    const id=String(request);
    const target=$('photoTarget'),frame=$('foodFrame'),reset=$('resetFocus');
    try{
      await image.decode();
      if(id!==String(request)||!image.isConnected)return;
    }catch{return receive(id,null)}
    const w=image.naturalWidth,h=image.naturalHeight,short=Math.min(w,h);
    let x=.5,y=.5;
    function focus(cx,cy,whole=false){
      if(!image.isConnected)return;
      clear();
      const token=String(request);
      const side=whole?short:Math.round(Math.min(short,Math.max(w,h)*.62));
      const edge=(coordinate,span)=>Math.max(0,Math.min(span-side,Math.round(coordinate*span-side/2)));
      const left=edge(cx,w),top=edge(cy,h);
      x=(left+side/2)/w;y=(top+side/2)/h;
      reset.hidden=whole;frame.hidden=whole;
      Object.assign(frame.style,{left:left/w*100+'%',top:top/h*100+'%',width:side/w*100+'%',height:side/h*100+'%'});
      $('visionResult').textContent='正在本机识别…';
      try{
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=320;
        canvas.getContext('2d').drawImage(image,left,top,side,side,0,0,320,320);
        const jpeg=canvas.toDataURL('image/jpeg',.92).split(',')[1];
        if(prompt('shiguang:classify',token+':'+jpeg)!=='ok')return receive(token,null);
        timer=setTimeout(()=>receive(token,null),12000);
      }catch{receive(token,null)}
    }
    target.onclick=e=>{
      const bounds=image.getBoundingClientRect();
      if(!e.detail)return focus(x,y);
      focus((e.clientX-bounds.left)/bounds.width,(e.clientY-bounds.top)/bounds.height);
    };
    target.onkeydown=e=>{
      const delta={ArrowLeft:[-.2,0],ArrowRight:[.2,0],ArrowUp:[0,-.2],ArrowDown:[0,.2]}[e.key];
      if(delta){e.preventDefault();focus(x+delta[0],y+delta[1])}
    };
    reset.onclick=()=>focus(.5,.5,true);
    focus(.5,.5,true);
  }
  return {recognize,receive,clear,lookup};
})();
