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
    [['Pho','Crossing-the-bridge noodles'],'米粉 · 按食材分别记',168914],
  ];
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
      panel.textContent=label===null?'识别暂不可用，可在下方搜索食物。':'没认准，试试单拍一种食物，或直接搜索。';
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
        if($('scanRows').childElementCount===1)modal.scrollTop=0;
        else $('scanRows').lastElementChild.scrollIntoView({block:'center'});
      };
      panel.append(button);
    }
  }
  async function recognize(file){
    clear();
    const id=String(request);
    $('visionResult').textContent='正在本机识别…';
    try{
      const image=await createImageBitmap(file);
      if(id!==String(request))return image.close();
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=320;
      const side=Math.min(image.width,image.height);
      canvas.getContext('2d').drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,320,320);
      image.close();
      const jpeg=canvas.toDataURL('image/jpeg',.92).split(',')[1];
      if(prompt('shiguang:classify',id+':'+jpeg)!=='ok')return receive(id,null);
      timer=setTimeout(()=>receive(id,null),12000);
    }catch{receive(id,null)}
  }
  return {recognize,receive,clear};
})();
