'use strict';
// 每组顺序对应八准则。编号用于本机偏好，追加新句时保留原有顺序。
const tableTips=[
  ['搭配','食物多样，合理搭配','平均每天吃 12 种以上食物，每周 25 种以上。主食可搭配全谷物、杂豆和薯类。',[
    '一锅饭也能开同学会。大米加点小米和糙米，三位到齐。',
    '土豆也能当主食。土豆配米饭，给两位各腾点位置。',
    '一周换着吃 25 种食物，今天就从换一种主食开始吧。',
    '燕麦想加入早餐群。配点牛奶和水果，群聊就热闹了。']],
  ['日常','吃动平衡，健康体重','建议每天进行身体活动，减少久坐。每周至少 5 天做中等强度活动，累计 150 分钟以上，量力而行。',[
    '椅子想放个短假。坐了一小时，起来活动几分钟吧。',
    '约朋友见面，除了约饭，还可以约一段顺路的散步。',
    '运动也能分期。每周 5 次、每次 30 分钟快走，合起来就是 150 分钟。',
    '电梯和楼梯都在等你。身体允许时，挑一两层走走吧。']],
  ['搭配','多吃蔬果、奶类、全谷、大豆','一般成年人每天至少吃 300 克新鲜蔬菜，深色蔬菜约占一半。鲜果每天 200–350 克，果汁不能代替鲜果。',[
    '给深色蔬菜留半场。这里说的是全天蔬菜的一半。',
    '橙子装进杯子，就能顶替鲜果吗？果汁可没这张通行证。',
    '西兰花也要轮休。今天请菠菜或油菜来添点绿吧。',
    '蔬菜也能早起。给早餐鸡蛋饼加一把青菜怎么样？']],
  ['搭配','适量吃鱼、禽、蛋、瘦肉','鱼、禽、蛋类和瘦肉要适量，每周最好吃鱼两次，少吃深加工肉制品。吃鸡蛋时不用丢掉蛋黄。',[
    '鸡胸肉今天休假？请鱼来接班，清蒸就很香。',
    '水煮蛋自带双拼。一般人吃鸡蛋，蛋黄也可以留下。',
    '给香肠放天假。早餐三明治里换片鲜肉或鸡蛋试试。',
    '下周菜单给鱼留两个席位吧。买鱼时顺便想好两种做法。']],
  ['下厨','少盐少油，控糖限酒','一般成年人每天食盐不超过 5 克，烹调油 25–30 克。添加糖每天不超过 50 克，最好低于 25 克。',[
    '酱油里也住着盐。菜熟了先尝一口，再决定要不要加盐。',
    '油壶手一抖，照片可看不出来。量勺比镜头更懂这道菜。',
    '盐勺也能早点下班。试试用葱、姜、蒜和醋提味。',
    '甜饮和点心共用一本账。算添加糖时，两位都得算上。']],
  ['日常','规律进餐，足量饮水','定时定量，吃好早餐，适量进食。少量多次喝水，优先选白水或茶水，少喝含糖饮料。',[
    '早餐赶时间？今晚先把明早要用的碗和燕麦找出来。',
    '白水是饮料界的实力派。放在手边，想起就喝两口。',
    '开饭了，手机也可以午休。慢慢嚼，尝尝第一口的味道。',
    '喝水不用等口渴来敲门。今天试试少量多次喝。']],
  ['下厨','会烹会选，会看标签','学会看标签，合理选购预包装食品。提前规划膳食，外出用餐注意适量搭配。',[
    '我宣布，明天的午餐投票现在开始。趁买菜前列份菜单吧。',
    '营养表有个小机关。先看写的是每份，还是每 100 克。',
    '外卖也能自由搭配。点碗面，看看能不能加份青菜。',
    '两包零食比钠含量，先把单位拉到同一条起跑线。']],
  ['下厨','公筷分餐，杜绝浪费','按需备餐，践行分餐和公筷，珍惜食物。处理食材时生熟分开，熟食二次加热要热透。',[
    '今天的餐桌多一双筷子？给公筷也安排个位置。',
    '切完生肉想切水果？请换一套干净的刀和砧板。',
    '小份菜很懂聚餐。先点几样尝尝，不够再加。',
    '冰箱给剩菜按了慢放键。妥善冷藏的熟食再吃前也得热透。']]
].flatMap(([topic,title,note,lines],i)=>lines.map((text,j)=>({topic,title,note,text,rule:i+1,id:10*(i+1)+j})));

// 只保留内容编号与偏好，不记录浏览时间。
let tipPrefs,currentTip;
function dailyTip(){
  if(!tipPrefs)tipPrefs=readLocal('tips',{topic:'全部',seen:[],likes:[],hidden:[]});
  const p=tipPrefs;
  const pool=tableTips.filter(t=>(p.topic==='全部'||t.topic===p.topic)&&!p.hidden.includes(t.id));
  let choices=pool.filter(t=>!p.seen.includes(t.id));
  if(!choices.length){
    p.seen=[];
    choices=pool;
  }
  currentTip=different(choices,tableTips.find(t=>t.id===p.last));
  if(currentTip){
    p.last=currentTip.id;
    p.seen.push(p.last);
  }
  const text=currentTip?.text||'当前主题已看完，点此切换或恢复内容。';
  $('tip').innerHTML=btn('tipInfo',icon('leaf')+'<span aria-live="polite">'+text+'</span>','tipRead','title="查看依据与偏好"')+
    (pool.length>1?btn('tip',icon('rotate'),'tipNext','aria-label="换条知识"'):'');
  remember('tips',p);
}
function tipInfo(){
  const p=tipPrefs,t=currentTip;
  const liked=t&&p.likes.includes(t.id);
  const favorites=p.likes.map(id=>tableTips.find(item=>item.id===id)).filter(Boolean);
  popup('饭桌冷知识',`<div class="tipTopics" role="group" aria-label="首页主题">
    ${['全部','搭配','下厨','日常'].map(name=>`<button type="button" aria-pressed="${name===p.topic}">${name}</button>`).join('')}</div>
    ${t?`<section class="tipCard"><p>${t.text}</p>
      <h3>准则${'一二三四五六七八'[t.rule-1]} · ${t.title}</h3><p>${t.note}</p>
      <a href="http://dg.cnsoc.org/article/04/J4-AsD_DR3OLQMnHG0-jZA.html" target="_blank" rel="noopener noreferrer">中国居民膳食指南（2022） ↗</a>
    </section>
    <div class="grid2"><button type="button" id="tipLike" class="soft" aria-pressed="${liked}">${icon('heart')}${liked?'已喜欢':'喜欢'}</button>
      <button type="button" id="tipHide" class="ghost">不感兴趣</button></div>`:'<p>此主题的内容已全部隐藏。</p>'}
    ${favorites.length?`<details id="tipFavorites"><summary>我喜欢的 · ${favorites.length}</summary>
      ${favorites.map(f=>`<div><span>${f.text}</span><button type="button" data-remove="${f.id}">移除</button></div>`).join('')}</details>`:''}
    ${p.hidden.length?`<button type="button" class="sub" id="tipReset">恢复已隐藏的 ${p.hidden.length} 条</button>`:''}`);
  function next(){
    dailyTip();tipInfo();
  }
  for(const b of modal.querySelectorAll('.tipTopics button'))b.onclick=()=>{
    if(p.topic===b.textContent)return;
    p.topic=b.textContent;p.seen=[];next();
  };
  function unlike(id){p.likes=p.likes.filter(n=>n!==id)}
  if(t){
    $('tipLike').onclick=()=>{
      if(liked)unlike(t.id);else p.likes.unshift(t.id);
      remember('tips',p);tipInfo();$('tipLike').focus({preventScroll:true});
    };
    $('tipHide').onclick=()=>{unlike(t.id);p.hidden.push(t.id);next()};
  }
  for(const b of modal.querySelectorAll('#tipFavorites button'))b.onclick=()=>{
    unlike(+b.dataset.remove);remember('tips',p);tipInfo();
    if($('tipFavorites'))$('tipFavorites').open=true;
  };
  if($('tipReset'))$('tipReset').onclick=()=>{p.hidden=[];next()};
}
