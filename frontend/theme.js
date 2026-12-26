'use strict';

// 外观只跟随本机，不进入饮食日记或账号。
const appearance=(()=>{
  const presets=[['青柚','#16846f','#ccdd47'],['潮汐','#3068c7','#23c4b9'],['暮光','#7158ce','#f26a93'],
    ['樱桃','#c93860','#ffab43'],['橘海','#e97626','#348bcc']];
  const key='sg-appearance',defaults={color:presets[0][1],accent:presets[0][2],glass:55,visibility:65,wall:''};
  const valid=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c);
  const percent=n=>Number.isInteger(n)&&n>=0&&n<=100;
  let saved=defaults;
  function restore(){
    let value=window.DeviceJournal?.appearance;
    if(!window.DeviceJournal){
      try{value=JSON.parse(localStorage.getItem(key))}catch{}
    }
    if(valid(value?.color)&&percent(value.glass)){
      // 0.5.8 只有一个颜色，保留原色，不强行替换为新预设。
      saved={color:value.color,accent:valid(value.accent)?value.accent:value.color,glass:value.glass,
        visibility:percent(value.visibility)?value.visibility:defaults.visibility,
        wall:typeof value.wall==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(value.wall)?value.wall:''};
    }
    apply(saved);
    wallpaper.show(saved.wall);
  }
  const rgb=color=>color.slice(1).match(/../g).map(c=>parseInt(c,16));
  const hex=values=>'#'+values.map(c=>Math.round(c).toString(16).padStart(2,'0')).join('');
  const mix=(channels,weight,white=0)=>channels.map(c=>c*weight+white*(1-weight));
  // 两端均需衬托白字，避免黄色和白色让卡片文字消失。
  function readable(base){
    const linear=c=>c<=10.314?c/3294.6:((c/255+.055)/1.055)**2.4;
    const light=channels=>channels.reduce((y,c,i)=>y+linear(c)*[.2126,.7152,.0722][i],0);
    let top=mix(base,.91,145);
    while(light(top)>.115)top=mix(top,.94);
    return top;
  }
  function apply({color,accent,glass,visibility,wall}){
    const root=document.documentElement,base=rgb(color),other=rgb(accent);
    const top=readable(base),end=readable(other);
    const tint=weight=>hex(mix(base,weight,255));
    const vars={seed:color,accent,green:hex(mix(top,.84)),ink:hex(mix(top,.45,28)),
      muted:hex(mix(top,.32,78)),soft:tint(.12),line:tint(.23),cream:tint(.045),
      glow:tint(.34),peak:hex(top),deep:hex(mix(top,.57,12)),strength:glass/100,
      blossom:hex(mix(other,.38,255)),blush:hex(mix(other,.15,255)),end:hex(end),
      'wall-strength':wall?visibility/100:0};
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
      <div class="themeTabs" role="group" aria-label="外观设置">
        <button id="paletteTab" aria-pressed="true">配色</button>
        <button id="wallTab" aria-pressed="false">壁纸</button>
      </div>
      <div id="palettePane">
        <div id="swatches" role="group" aria-label="主题色">
          ${presets.map(([name,a,b])=>`<button value="${a}" style="--swatch:linear-gradient(135deg,${a} 30%,${b} 85%)"><i></i>${name}</button>`).join('')}
          <button value="" style="--swatch:var(--rainbow)"><i></i>自选</button>
        </div>
        <div id="customTone" hidden>
          <div class="toneRoles">
            <button value="color">主色</button><button value="accent">辅色</button>
            <output id="colorCode"></output>
          </div>
          <div id="tonePad" tabindex="0" role="group" aria-label="左右调整饱和度，上下调整明度"><i></i></div>
          <input id="hue" aria-label="色相" type="range" max="360">
        </div>
        <label for="glass" class="between">玻璃质感<output id="glassValue" for="glass"></output></label>
        <input id="glass" type="range" max="100">
      </div>
      <div id="wallPane" hidden>
        <input type="file" hidden id="wallFile" accept="image/jpeg,image/png,image/webp">
        <button class="soft" id="selectWall"></button>
        <div id="wallTools" hidden>
          <label for="visibility" class="between">壁纸浓度<output id="wallLevel" for="visibility"></output></label>
          <input id="visibility" type="range" max="100">
          <div class="between"><button id="sampleWall">从壁纸取色</button><button id="removeWall">移除壁纸</button></div>
        </div>
        <small id="wallNote" role="status">仅保存在本机，不上传</small>
      </div>
      <div class="themeActions"><button id="resetTheme">恢复默认</button><button class="secondary" id="saveTheme">完成</button></div>
    </div>`);
    const panel=$('appearance'),pad=$('tonePad'),hue=$('hue'),glass=$('glass'),choices=$('swatches');
    const roles=panel.querySelectorAll('.toneRoles button'),visibility=$('visibility');
    let draft={...saved},role='color',hsv;
    const noBlur=!CSS.supports('backdrop-filter','blur(1px)');
    const reduced=matchMedia('(prefers-reduced-transparency: reduce)');
    function preview(){
      apply(draft);
      $('colorCode').textContent=draft[role].toUpperCase();
      pad.style.setProperty('--picked',draft[role]);
      glass.disabled=noBlur||reduced.matches;
      $('glassValue').textContent=noBlur?'当前环境不支持':reduced.matches?'系统已减少透明度':draft.glass?draft.glass+'%':'实色';
      glass.style.setProperty('--fill',draft.glass+'%');
      glass.setAttribute('aria-valuetext',$('glassValue').textContent);
      $('wallLevel').textContent=draft.visibility+'%';
      visibility.style.setProperty('--fill',draft.visibility+'%');
    }
    function marker(){
      pad.style.backgroundColor='hsl('+hsv.h+' 100% 50%)';
      pad.firstChild.style.left=hsv.s*100+'%';
      pad.firstChild.style.top=(1-hsv.v)*100+'%';
    }
    function selectRole(name){
      role=name;hsv=toHSV(draft[role]);hue.value=hsv.h;
      for(const b of roles)b.setAttribute('aria-pressed',b.value===role);
      marker();preview();
    }
    function choose(preset){
      if(preset)[,draft.color,draft.accent]=preset;
      $('customTone').hidden=!!preset;
      for(const b of choices.children)b.setAttribute('aria-pressed',b.value===(preset?.[1]||''));
      glass.value=draft.glass;
      selectRole('color');
    }
    function pick(s,v){
      const clamp=n=>Math.max(0,Math.min(n,1));
      hsv={h:+hue.value,s:clamp(s),v:clamp(v)};
      draft[role]=fromHSV(hsv);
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
      if(b)choose(presets.find(p=>p[1]===b.value));
    };
    for(const b of roles)b.onclick=()=>selectRole(b.value);
    function tab(wall){
      $('palettePane').hidden=wall;$('wallPane').hidden=!wall;
      $('paletteTab').setAttribute('aria-pressed',!wall);
      $('wallTab').setAttribute('aria-pressed',wall);
    }
    $('paletteTab').onclick=()=>tab(false);
    $('wallTab').onclick=()=>tab(true);
    function showWall(){
      wallpaper.show(draft.wall);
      $('wallTools').hidden=!draft.wall;
      visibility.value=draft.visibility;
      $('selectWall').innerHTML=icon('photo')+(draft.wall?'更换壁纸':'从相册选择');
      $('wallNote').textContent='仅保存在本机，不上传';
    }
    $('selectWall').onclick=()=>$('wallFile').click();
    $('wallFile').onchange=async e=>{
      const file=e.target.files[0];e.target.value='';
      if(!file)return;
      const controls=panel.querySelectorAll('button,input');
      controls.forEach(b=>b.disabled=true);
      $('wallNote').textContent='正在处理图片…';
      try{
        const wall=await wallpaper.read(file);
        if(!panel.isConnected)return;
        draft.wall=wall;draft.visibility=defaults.visibility;showWall();
      }catch(err){
        if(panel.isConnected)$('wallNote').textContent=err.message;
      }finally{
        controls.forEach(b=>b.disabled=false);
        if(panel.isConnected)preview();
      }
    };
    $('sampleWall').onclick=async()=>{
      const image=panel.querySelector('.wallImage');
      try{
        await image.decode();
        if(!image.isConnected)return;
        [draft.color,draft.accent]=wallpaper.colors(image).map(hex);
        choose();tab(false);
      }catch{if(panel.isConnected)$('wallNote').textContent='取色失败，请手动选择颜色。'}
    };
    $('removeWall').onclick=()=>{draft.wall='';showWall();preview()};
    visibility.oninput=()=>{draft.visibility=+visibility.value;preview()};
    $('resetTheme').onclick=()=>{draft={...defaults};showWall();choose(presets[0]);tab(false)};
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
      apply(saved);wallpaper.show(saved.wall);
    },{once:true});
    showWall();choose(presets.find(([,a,b])=>a===saved.color&&b===saved.accent));
  }
  return {open,restore};
})();
