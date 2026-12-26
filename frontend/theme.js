'use strict';

// 外观只跟随本机，不进入饮食日记或账号。
const appearance=(()=>{
  const presets=[['松绿','#308467'],['湖蓝','#318ad4'],['紫藤','#8961d2'],['桃粉','#d85683'],['蜜橙','#eb8436']];
  const key='sg-appearance',defaults={color:presets[0][1],glass:55};
  let saved=defaults;
  function restore(){
    let value=window.DeviceJournal?.appearance;
    if(!window.DeviceJournal){
      try{value=JSON.parse(localStorage.getItem(key))}catch{}
    }
    if(typeof value?.color==='string'&&/^#[0-9a-f]{6}$/i.test(value.color)&&
       Number.isInteger(value.glass)&&value.glass>=0&&value.glass<=100)saved=value;
    apply(saved);
  }
  const rgb=color=>color.slice(1).match(/../g).map(c=>parseInt(c,16));
  const hex=values=>'#'+values.map(c=>Math.round(c).toString(16).padStart(2,'0')).join('');
  function apply({color,glass}){
    const root=document.documentElement,base=rgb(color);
    // 限制深色卡片最亮处的相对亮度，黄色和白色也能衬托白字。
    const mix=(channels,weight,white=0)=>channels.map(c=>c*weight+white*(1-weight));
    const linear=c=>c<=10.314?c/3294.6:((c/255+.055)/1.055)**2.4;
    const light=channels=>channels.reduce((y,c,i)=>y+linear(c)*[.2126,.7152,.0722][i],0);
    let top=mix(base,.88,155);
    while(light(top)>.115)top=mix(top,.94);
    const tint=weight=>hex(mix(base,weight,255));
    const vars={seed:color,green:hex(mix(top,.84)),ink:hex(mix(top,.45,28)),
      muted:hex(mix(top,.32,78)),soft:tint(.12),line:tint(.23),cream:tint(.045),
      glow:tint(.32),peak:hex(top),deep:hex(mix(top,.54,12)),strength:glass/100};
    for(const [name,value] of Object.entries(vars))root.style.setProperty('--'+name,value);
    root.classList.toggle('solid',!glass);
    document.querySelector('meta[name="theme-color"]').content=vars.cream;
  }

  // 调色盘横轴为饱和度，纵轴为明度。拖动到灰色时保留当前色相。
  function toHSV(color){
    const [r,g,b]=rgb(color),v=Math.max(r,g,b),d=v-Math.min(r,g,b);
    const h=!d?0:v===r?(g-b)/d:v===g?(b-r)/d+2:(r-g)/d+4;
    return {h:Math.round((h+6)%6*60),s:v?d/v:0,v:v/255};
  }
  function fromHSV({h,s,v}){
    return hex([5,3,1].map(n=>{
      const k=(n+h/60)%6;
      return 255*v*(1-s*Math.max(0,Math.min(k,4-k,1)));
    }));
  }

  function open(){
    const meals=todayMeals(),kcal=meals.length?Math.round(mealTotals(meals)[0]):'—';
    popup('外观',`<div id="appearance">
      <div class="themeSample"><div>今日摄入<strong>${kcal} <small>千卡</small></strong></div>
        <span aria-hidden="true">${icon('bowl')}</span></div>
      <div class="between"><b>主题色</b><output id="colorCode"></output></div>
      <div id="swatches" role="group" aria-label="主题色">
        ${[...presets,['自选','']].map(([name,color])=>`<button value="${color}" style="--swatch:${color||'var(--rainbow)'}"><i></i>${name}</button>`).join('')}
      </div>
      <div id="customTone" hidden>
        <div id="tonePad" tabindex="0" role="group" aria-label="左右调整饱和度，上下调整明度"><i></i></div>
        <input id="hue" aria-label="色相" type="range" max="360">
      </div>
      <label for="glass" class="between">玻璃质感<output id="glassValue" for="glass"></output></label>
      <input id="glass" type="range" max="100">
      <div class="themeActions"><button id="resetTheme">恢复默认</button><button class="secondary" id="saveTheme">完成</button></div>
    </div>`);
    const pad=$('tonePad'),hue=$('hue'),glass=$('glass'),choices=$('swatches');
    let draft={...saved},hsv=toHSV(saved.color);
    const noBlur=!CSS.supports('backdrop-filter','blur(1px)');
    const reduced=matchMedia('(prefers-reduced-transparency: reduce)');
    function preview(){
      apply(draft);
      $('colorCode').textContent=draft.color.toUpperCase();
      glass.disabled=noBlur||reduced.matches;
      $('glassValue').textContent=noBlur?'当前环境不支持':reduced.matches?'系统已减少透明度':draft.glass?draft.glass+'%':'实色';
      glass.style.setProperty('--fill',draft.glass+'%');
      glass.setAttribute('aria-valuetext',$('glassValue').textContent);
    }
    function marker(){
      pad.style.backgroundColor='hsl('+hsv.h+' 100% 50%)';
      pad.firstChild.style.left=hsv.s*100+'%';
      pad.firstChild.style.top=(1-hsv.v)*100+'%';
    }
    function choose(color){
      if(color){draft.color=color;hsv=toHSV(color)}
      $('customTone').hidden=!!color;
      for(const b of choices.children)b.setAttribute('aria-pressed',b.value===color);
      glass.value=draft.glass;hue.value=hsv.h;
      marker();preview();
    }
    function pick(s,v){
      const clamp=n=>Math.max(0,Math.min(n,1));
      hsv={h:+hue.value,s:clamp(s),v:clamp(v)};
      draft.color=fromHSV(hsv);
      marker();preview();
    }
    function drag(e){
      if(!pad.hasPointerCapture(e.pointerId))return;
      const box=pad.getBoundingClientRect();
      pick((e.clientX-box.left)/box.width,1-(e.clientY-box.top)/box.height);
    }
    pad.onpointerdown=e=>{
      if(!e.isPrimary)return;
      pad.setPointerCapture(e.pointerId);drag(e);
    };
    pad.onpointermove=pad.onpointerup=drag;
    pad.onkeydown=e=>{
      const step={ArrowUp:[0,.02],ArrowDown:[0,-.02],ArrowRight:[.02,0],ArrowLeft:[-.02,0]}[e.key];
      if(step){e.preventDefault();pick(hsv.s+step[0],hsv.v+step[1])}
    };
    hue.oninput=()=>pick(hsv.s,hsv.v);
    glass.oninput=()=>{draft.glass=+glass.value;preview()};
    choices.onclick=e=>{
      const b=e.target.closest('button');
      if(b)choose(b.value);
    };
    $('resetTheme').onclick=()=>{draft={...defaults};choose(defaults.color)};
    $('saveTheme').onclick=async()=>{
      try{
        if(window.DeviceJournal)await pendingAccount(()=>DeviceJournal.saveAppearance(draft));
        else localStorage.setItem(key,JSON.stringify(draft));
      }catch{return toast('外观未保存，请检查本机存储空间。')}
      saved=draft;closeModal();
    };
    reduced.addEventListener('change',preview);
    modal.addEventListener('close',()=>{
      reduced.removeEventListener('change',preview);
      apply(saved);
    },{once:true});
    choose(presets.some(([,color])=>color===saved.color)?saved.color:'');
  }
  return {open,restore};
})();
