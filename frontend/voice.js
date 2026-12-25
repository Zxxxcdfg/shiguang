'use strict';
let listening=null;
function stopListening(){
  const session=listening;if(!session)return;
  listening=null;
  session.stream?.getTracks().forEach(t=>t.stop());
  session.node?.disconnect();session.context?.close();
  session.button.classList.remove('live');
  session.button.innerHTML=session.label;
  session.button.setAttribute('aria-pressed','false');
  session.feedback.textContent='';
}
function command(text){
  const s=text.replace(/[，。！、\s]/g,'').replace(/^(请|帮我|小食|小石)/,'');
  if(/^(下一[步部布页个]|下[步部页]|笑一部|下一不|下一幅|往后翻)$/.test(s))return 'next';
  if(/^(上一[步部布页个]|上[步部页]|上一不|往前翻|返回上一步)$/.test(s))return 'prev';
  if(/^(开始计时|开始倒计时|开始计时器|计时|开始记时|开始及时)$/.test(s))return 'startTime';
  if(/^(暂停|暂停计时|暂停一下)$/.test(s))return 'pause';
  if(/^(继续|继续计时|恢复计时)$/.test(s))return 'resume';
  if(/^(关闭麦克风|关掉麦克风|停止监听|关闭语音)$/.test(s))return 'mute';
  return '';
}
async function microphone(button,feedback,mode){
  if(listening){stopListening();return}
  if(!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode)return toast('请用最新版 Chrome 或 Edge，通过本机地址打开食光。');
  const session={button,feedback,label:button.innerHTML};
  listening=session;feedback.textContent='请允许使用麦克风…';
  try{
    session.context=new AudioContext({sampleRate:16000});
    const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}});
    if(listening!==session){stream.getTracks().forEach(t=>t.stop());return}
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
    feedback.textContent=mode==='cook'?'正在听，可以说“下一步”':'正在听，说完停顿一秒，自动转成文字。';
    let chunks=[],quiet=0,active=false,sending=false,idle=0;
    session.node.port.onmessage=async({data})=>{
      if(listening!==session||sending)return;
      const volume=Math.sqrt(data.reduce((s,n)=>s+n*n,0)/data.length);
      chunks.push(data);
      if(volume>270){active=true;quiet=0;idle=0}else quiet++;
      if(!active){
        if(chunks.length>3)chunks.shift();
        if(++idle>(mode==='cook'?3000:150)){stopListening();toast('长时间没有听到声音，已关闭麦克风。')}
        return;
      }
      if(chunks.length< (mode==='cook'?60:280)&&quiet<(mode==='cook'?6:11))return;
      sending=true;feedback.textContent='正在识别…';
      const body=new FormData();body.append('audio',new Blob(chunks),'mic.pcm');
      chunks=[];quiet=0;active=false;
      try{
        const {text}=await api('listen',{method:'POST',body});
        if(listening!==session)return;
        if(mode==='cook'){
          const act=command(text);
          feedback.textContent=act?'听到「'+text+'」':(text?'听到「'+text+'」，请说“下一步”等指令。':'没听清，请再说一次。');
          if(act==='mute')stopListening();
          else if(act)cookAction(act);
        }else{
          stopListening();
          if(!text)return toast('没听清，请靠近麦克风再试。');
          $('prompt').value=($('prompt').value+text).slice(0,1600);$('prompt').focus();toast('已转成文字，可以修改后再生成。');
        }
      }catch(err){if(listening===session){stopListening();report(err)}}
      finally{sending=false}
    };
  }catch(err){
    if(listening===session){stopListening();toast(err.name==='NotAllowedError'?'未获得麦克风权限，可以继续打字或点按钮。':'麦克风不可用，请检查设备和浏览器。')}
  }
}
addEventListener('pagehide',stopListening);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopListening()});
