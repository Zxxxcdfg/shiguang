'use strict';
let listening=null,voiceReady=false,voiceConfirmed=false;
function stopListening(){
  const session=listening;if(!session)return;
  listening=null;
  window.MealSpeech?.cancel();
  session.stream?.getTracks().forEach(t=>t.stop());
  session.node?.disconnect();session.context?.close();
  session.button.classList.remove('live');session.button.style.removeProperty('--level');
  session.button.innerHTML=session.label;
  session.button.setAttribute('aria-pressed','false');
  session.feedback.textContent='';
}
function command(text){
  const s=text.replace(/[，。！、\s]/g,'')
    .replace(/^(?:小食|小石)?(?:请)?(?:帮我)?(?:翻到|切到|回到)?/,'').replace(/[吧呀]$/,'');
  if(/^(下一[步部布页个]|下[步部页]|笑一部|下一不|下一幅|往后翻)$/.test(s))return 'next';
  if(/^(上一[步部布页个]|上[步部页]|上一不|往前翻|返回上一步)$/.test(s))return 'prev';
  if(/^(开始计时|开始倒计时|开始计时器|计时|开始记时|开始及时)$/.test(s))return 'startTime';
  if(/^(暂停|暂停计时|暂停一下|暂停倒计时)$/.test(s))return 'pause';
  if(/^(继续|继续计时|恢复计时|继续倒计时)$/.test(s))return 'resume';
  if(/^(关闭麦克风|关掉麦克风|停止监听|关闭语音)$/.test(s))return 'mute';
  return '';
}
async function microphone(button,feedback,mode){
  if(listening){stopListening();return}
  window.LittleShi?.stop();
  const fallback=mode==='cook'?'可用按钮翻步。':'可以继续打字。';
  const local=standalone&&window.MealSpeech;
  if(!local&&!voiceReady)return toast('电脑语音服务未就绪，'+fallback);
  if(!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode)return toast('当前设备无法录音，'+fallback);
  if(!voiceConfirmed){
    const hint=document.createElement('div');
    hint.className='voiceConsent';
    const purpose=local?'语音仅在本机识别，不上传、不保存。':'语音只交给连接的电脑识别。';
    hint.innerHTML='<p>'+purpose+'再次点按可停止。</p>'+
      '<div class="grid2"><button type="button" class="soft">暂不开启</button><button type="button" class="primary">使用麦克风</button></div>';
    const [cancel,allow]=hint.querySelectorAll('button');
    cancel.onclick=()=>{hint.remove();button.focus()};
    allow.onclick=()=>{voiceConfirmed=true;hint.remove();microphone(button,feedback,mode)};
    feedback.replaceChildren(hint);
    hint.scrollIntoView({block:'nearest'});
    return;
  }
  const session={button,feedback,label:button.innerHTML};
  listening=session;feedback.textContent='正在开启麦克风…';
  try{
    session.context=new AudioContext({sampleRate:16000});
    const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}});
    if(listening!==session||document.hidden){
      stream.getTracks().forEach(t=>t.stop());
      if(listening===session)stopListening();
      return;
    }
    session.stream=stream;
    await session.context.audioWorklet.addModule('/recorder.js');
    if(listening!==session)return;
    await session.context.resume();
    if(listening!==session)return;
    session.node=new AudioWorkletNode(session.context,'recorder',{numberOfOutputs:0});
    session.context.createMediaStreamSource(stream).connect(session.node);
    stream.getAudioTracks()[0].onended=()=>{if(listening===session)stopListening()};
    button.classList.add('live');button.setAttribute('aria-pressed','true');
    button.innerHTML=icon('stop')+'<span>停止</span>';
    if(mode==='cook')feedback.textContent='正在听，可以说“下一步”';
    else if(mode==='meal')feedback.textContent='正在听，试试“'+local.hint()+'”';
    else feedback.textContent='正在听，说完停顿一秒，自动转成文字。';
    let chunks=[],quiet=0,active=false,sending=false,idle=0;
    session.node.port.onmessage=async({data})=>{
      if(listening!==session||sending)return;
      const volume=Math.sqrt(data.reduce((s,n)=>s+n*n,0)/data.length);
      if(mode==='meal')button.style.setProperty('--level',Math.min(7,Math.round(volume/300))+'px');
      chunks.push(data);
      if(volume>270){active=true;quiet=0;idle=0}else quiet++;
      if(!active){
        if(chunks.length>3)chunks.shift();
        if(++idle>(mode==='cook'?3000:150)){stopListening();toast('长时间没有听到声音，已关闭麦克风。')}
        return;
      }
      const limit=local||mode==='cook'?60:280;
      if(chunks.length<limit&&quiet<(mode==='cook'?6:11))return;
      if(local&&chunks.length>=limit&&!quiet){
        stopListening();toast('请用短句，周围安静些会听得更清楚。');return;
      }
      if(mode==='meal')button.style.removeProperty('--level');
      sending=true;feedback.textContent='正在识别…';
      const audio=new Blob(chunks);
      chunks=[];quiet=0;active=false;
      try{
        let text;
        if(local){
          text=await local.transcribe(audio);
        }else{
          const body=new FormData();body.append('audio',audio,'mic.pcm');
          text=(await api('listen',{method:'POST',body})).text;
        }
        if(listening!==session)return;
        if(mode==='cook'){
          const act=command(text);
          feedback.textContent=act?'听到「'+text+'」':(text?'听到「'+text+'」，请说“下一步”等指令。':'没听清，请再说一次。');
          if(act==='mute')stopListening();
          else if(act)cookAction(act);
        }else{
          stopListening();
          if(!text)return toast('没听清，请靠近麦克风再试。');
          if(mode==='meal')return local.suggest(text);
          if(mode==='assistant'){
            const field=$('aiInput');
            field.value=(field.value+text).slice(0,field.maxLength);
            field.dispatchEvent(new Event('input'));
            return;
          }
          $('prompt').value=($('prompt').value+text).slice(0,1600);$('prompt').focus();toast('已转成文字，可以修改后再生成。');
        }
      }catch(err){if(listening===session){stopListening();report(err)}}
      finally{sending=false}
    };
  }catch(err){
    if(listening===session){
      stopListening();
      const message=(err.name==='NotAllowedError'?'未获得麦克风权限，':'麦克风不可用，')+fallback;
      if(mode==='meal')feedback.textContent=message;else toast(message);
    }
  }
}
addEventListener('pagehide',stopListening);
document.addEventListener('visibilitychange',()=>{
  // Android briefly hides the WebView while asking for permission, before a track exists.
  if(document.hidden&&(!standalone||listening?.stream))stopListening();
});
