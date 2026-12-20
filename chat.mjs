import {listenAvatar,voiceFor,setAvatarVoice} from './avatars.mjs?v=6';
const $=x=>document.querySelector(x), log=$('#log'), words=$('#words'), voice=$('#voices'), note=$('#note'), mic=$('#mic'), form=$('#talk'), submit=form.querySelector('button[type=submit]'), micLabel=$('#micLabel'), latest=$('#latest');
const voiceOn=$('#voiceOn'), voiceState=$('#voiceState'), starter=$('#starter'), jump=$('#jumpLatest'), settings=$('#settings');
const micStates={
 off:['マイク','マイクを開始'],
 starting:['準備中','マイクの準備を中止'],
 ready:['待機中','マイクを停止（待機中）'],
 listening:['録音中','マイクを停止（聞き取り中）'],
 recognizing:['変換中','マイクを停止（文字起こし中）'],
 paused:['一時停止','マイクを停止（返事中）'],
 unavailable:['非対応','このブラウザでは音声入力非対応']
};
let micState='off';
function syncMic(state){
 micState=state;
 mic.dataset.state=state;
 micLabel.textContent=micStates[state][0];
 mic.setAttribute('aria-label',micStates[state][1]);
 mic.setAttribute('aria-pressed',String(['ready','listening','recognizing','paused'].includes(state)));
 mic.disabled=state==='unavailable';
}
function setNote(text, phase=null){
 if(note.textContent!==text)note.textContent=text;
 if(phase&&live)syncMic(phase);
}
$('#openSettings').addEventListener('click',()=>settings.showModal());
settings.addEventListener('click',e=>{if(e.target===settings)settings.close()});
function syncViewport(){
 const height=window.visualViewport?.height ?? window.innerHeight;
 document.documentElement.style.setProperty('--view-h',Math.round(height)+'px');
 document.documentElement.classList.toggle('compact-view',height<=360);
 const typing=document.activeElement===words;
 const small=height<520||height+100<window.innerHeight;
 document.documentElement.classList.toggle('keyboard-open',typing&&small);
}
window.addEventListener('resize',syncViewport);
window.visualViewport?.addEventListener('resize',syncViewport);
words.addEventListener('focus',syncViewport);
words.addEventListener('blur',()=>setTimeout(syncViewport,0));
syncViewport();
try{voiceOn.checked=localStorage.getItem('mascot-sound')!=='off'}catch{}
voice.value=voiceFor();
voice.addEventListener('change',()=>setAvatarVoice(voice.value));
listenAvatar(()=>{
 voice.value=voiceFor();
 // Do not let an old avatar's pending voice play over a new avatar.
 audioRevision++;
 try{currentAudio?.stop()}catch{}
});
function syncVoice(){voiceState.textContent=voiceOn.checked?'オン':'オフ';voice.disabled=!voiceOn.checked;}
syncVoice();
$('#wave').onclick=()=>{if(window.voxelMotion)window.voxelMotion('wave');else setNote('3Dが読み込めていないため、手を振る表示は使えません。');};
let followLog=true;
function scrollLatest(force=false){
 if(force)followLog=true;
 if(followLog){log.scrollTop=log.scrollHeight;jump.hidden=true;}
}
log.addEventListener('scroll',()=>{
 followLog=log.scrollHeight-log.scrollTop-log.clientHeight<28;
 jump.hidden=followLog;
});
jump.addEventListener('click',()=>{scrollLatest(true);log.focus({preventScroll:true});});
function add(sender,body,source=''){
 const p=document.createElement('p'),q=document.createElement('b'),msg=document.createElement('span');
 p.className='message '+(source?'self':'robot');
 q.className='sender';q.textContent=sender;
 if(source){const tag=document.createElement('span');tag.className='source';tag.textContent='· '+source;q.append(tag);}
 msg.className='body';msg.textContent=body;p.append(q,msg);log.append(p);
 scrollLatest(Boolean(source));return msg;
}
function setEntry(entry,text){
 entry.textContent=text;
 scrollLatest();
}
let worker,count=0,pending=new Map(),ctx,live=false,turnBusy=false,asrBusy=false,sequence=0,stream,micGraph,currentAudio,readyLlm=false,readyTts=false;
let memory=[],warmTts=null,dropUntil=0, audioRevision=0;
let analyser=null,waveform=null;
window.mascotMouthLevel=()=>{
 if(!analyser||!waveform)return 0; analyser.getFloatTimeDomainData(waveform);
 let sum=0;for(const v of waveform)sum+=v*v;
 return Math.min(1,Math.max(0,(Math.sqrt(sum/waveform.length)-.009)*5));
};
voiceOn.onchange=()=>{audioRevision++;syncVoice();try{localStorage.setItem('mascot-sound',voiceOn.checked?'on':'off')}catch{}
 if(voiceOn.checked)void audioContext().catch(()=>{});else try{currentAudio?.stop()}catch{}
};
const Audio=window.AudioContext||window.webkitAudioContext;
function getWorker(){
 if(worker)return worker;
 worker=new Worker(new URL('./engine.worker.mjs?v=3',import.meta.url),{type:'module'});
 worker.onmessage=({data:{id,result,error}})=>{const p=pending.get(id);if(!p)return;clearTimeout(p.timer);pending.delete(id);error?p.reject(Error(error)):p.resolve(result)};
 worker.onerror=()=>{for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('worker'))}pending.clear();worker.terminate();worker=null};
 return worker;
}
function call(op,data={},tx=[]){return new Promise((resolve,reject)=>{const id=++count,timer=setTimeout(()=>{pending.delete(id);reject(Error('timeout'))},150000);pending.set(id,{resolve,reject,timer});try{getWorker().postMessage({id,op,...data},tx)}catch(e){clearTimeout(timer);pending.delete(id);reject(e)}})}
async function audioContext(){if(!Audio)throw Error('AudioContext missing');ctx??=new Audio();if(ctx.state==='suspended')await ctx.resume();return ctx}
function warmSpeaker(){return warmTts??=(call('warm',{key:'tts'}).then(()=>readyTts=true).catch(e=>{warmTts=null;throw e}))}
async function speak(a,selected,token){
 if(!voiceOn.checked||!selected||!ctx)return;
 const revision=audioRevision;
 if(!readyTts)setNote('音声モデルを準備中…','paused');
 const {audio,sampleRate}=await call('tts',{text:a.slice(0,220),voice:selected});
 readyTts=true;
 if(!voiceOn.checked||revision!==audioRevision||!audio.length||(token!==undefined&&token!==sequence))return;
 const b=ctx.createBuffer(1,audio.length,sampleRate);b.copyToChannel(audio,0);
 const s=ctx.createBufferSource();s.buffer=b;const meter=ctx.createAnalyser();meter.fftSize=512;s.connect(meter);meter.connect(ctx.destination);analyser=meter;waveform=new Float32Array(meter.fftSize);currentAudio=s;window.voxelSpeaking=true;setNote('声で返事をしています。','paused');
 try{await new Promise(resolve=>{s.onended=resolve;s.start()});}finally{window.voxelSpeaking=false;if(currentAudio===s){currentAudio=null;analyser=null;waveform=null;}s.disconnect();meter.disconnect();}
}
function resetVad(){pre=[];clip=[];active=false;quiet=0;total=0;voiced=0}
async function talk(raw,{fromMic=false}={}){
 const t=raw.trim();if(!t||turnBusy||(!fromMic&&asrBusy))return;
 const session=sequence;turnBusy=true;submit.disabled=true;resetVad();
 starter.hidden=true;add('あなた',t,fromMic?'音声':'文字');const entry=add('こぴぺたん','…');let answer='';
 setNote(readyLlm?'返事を考えています…':'初回：会話モデルをダウンロード中…','paused');
 try{
   answer=(await call('chat',{messages:[...memory,{role:'user',content:t}]})).trim();
   readyLlm=true;setEntry(entry,answer);latest.textContent=answer;
   memory=[...memory,{role:'user',content:t},{role:'assistant',content:answer}].slice(-8);
   const q=t+' '+answer;
   window.voxelMotion?.(/手を振|自己紹介|こんにちは|こんばんは|おはよ|はじめまして|またね|ばいばい|\bhello\b/i.test(q)?'wave':/ありがとう|やった|おめでとう|うれし|嬉し|🎉/.test(q)?'happy':/ごめん|すみません|悲し|残念|心配|疲れ/.test(q)?'soft':/[？?]/.test(answer)?'tilt':'nod');
   if((!fromMic||session===sequence)&&voiceOn.checked){try{await speak(answer,voice.value,fromMic?session:undefined)}catch(e){console.warn(e);setNote('文字の返事は表示しました。音声合成はできませんでした。');return}}
   setNote(live?'マイク待機中。話しかけてください。':'文字だけでも会話できます。');
 }catch(e){console.warn(e);setEntry(entry,'返事を生成できませんでした。');if(!fromMic&&!words.value)words.value=t;setNote('会話モデルの取得・実行に失敗しました。通信とブラウザのWASM対応を確認してください。');}
 finally{turnBusy=false;submit.disabled=false;if(live)syncMic('ready');dropUntil=performance.now()+350;resetVad();}
}
let pre=[],clip=[],active=false,quiet=0,total=0,voiced=0,noise=.004;
function as16(buffers){
 const length=buffers.reduce((n,b)=>n+b.length,0), joined=new Float32Array(length);let cursor=0;for(const b of buffers){joined.set(b,cursor);cursor+=b.length}
 const d=ctx.sampleRate/16000, n=Math.round(joined.length/d), pad=6400, out=new Int16Array(n+pad*2);
 for(let i=0;i<n;i++){const l=Math.floor(i*d),r=Math.max(l+1,Math.min(joined.length,Math.floor((i+1)*d)));let sum=0;for(let q=l;q<r;q++)sum+=joined[q]||0;out[pad+i]=Math.round(Math.max(-1,Math.min(1,sum/(r-l)))*32767)}
 return out;
}
async function take(buffers){
 const token=sequence,pcm=as16(buffers);asrBusy=true;submit.disabled=true;setNote('聞いた言葉を文字にしています…','recognizing');
 try{const t=await call('asr',{pcm},[pcm.buffer]);if(token!==sequence||!live)return;if(t?.trim())await talk(t,{fromMic:true});else setNote('聞き取れませんでした。もう一度どうぞ。')}
 catch(e){console.warn(e);if(token===sequence&&live)setNote('音声認識に失敗しました。文字入力は使えます。')}
 finally{asrBusy=false;submit.disabled=turnBusy;if(live&&!turnBusy)syncMic('ready');dropUntil=performance.now()+250;resetVad()}
}
function onSamples({data}){
 if(!live||turnBusy||asrBusy||performance.now()<dropUntil)return;
 let energy=0;for(const x of data)energy+=x*x;const lvl=Math.sqrt(energy/data.length), ms=data.length/ctx.sampleRate*1000;
 const speaking=lvl>Math.max(.012,noise*2.8);
 if(!active){if(!speaking)noise=noise*.97+lvl*.03;pre.push(data);if(pre.length>Math.ceil(230/ms))pre.shift();
  if(speaking)voiced+=ms;else voiced=0;
  if(voiced>=80){active=true;clip=pre.slice();quiet=0;total=0;setNote('話を聞いています…','listening')}
  return;
 }
 clip.push(data);total+=ms;quiet=speaking?0:quiet+ms;if(speaking)voiced+=ms;
 if(quiet>=700||total>=11000){const buf=clip,valid=voiced>=190;resetVad();if(valid)void take(buf);else setNote('マイク待機中。話しかけてください。','ready')}
}
function stopMic(){sequence++;live=false;stream?.getTracks().forEach(t=>t.stop());stream=null;for(const x of micGraph??[])try{x.disconnect()}catch{}micGraph=null;setNote('マイクをオフにしました。文字で会話できます。');syncMic('off');resetVad();}
mic.onclick=async()=>{
 if(live||micState==='starting'){stopMic();try{currentAudio?.stop()}catch{}return;}
 const token=++sequence;syncMic('starting');setNote('マイクと音声モデルを準備しています…');let acquired;
 try{
  const c=await audioContext();acquired=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}});if(token!==sequence){acquired.getTracks().forEach(t=>t.stop());return}stream=acquired;
  if(!voice.value)voice.value='mio';
  await Promise.all([call('warm',{key:'asr'}),c.audioWorklet.addModule(new URL('./mic.worklet.mjs',import.meta.url))]);if(voiceOn.checked)void warmSpeaker().catch(()=>{});
  if(token!==sequence){acquired.getTracks().forEach(t=>t.stop());return}
  const source=c.createMediaStreamSource(acquired), work=new AudioWorkletNode(c,'voxel-mic'),mute=c.createGain();mute.gain.value=0;source.connect(work).connect(mute).connect(c.destination);work.port.onmessage=onSamples;micGraph=[source,work,mute];live=true;
  syncMic('ready');setNote('マイク待機中。話しかけてください。');
 }catch(e){console.warn(e);acquired?.getTracks().forEach(t=>t.stop());if(token!==sequence)return;stopMic();setNote('マイクまたは音声モデルを起動できませんでした。文字入力は使えます。');}
};
if(!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode)syncMic('unavailable');
let composing=false;
words.addEventListener('compositionstart',()=>{composing=true});
words.addEventListener('compositionend',()=>{composing=false});
words.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.isComposing||e.keyCode===229))e.preventDefault()});
form.onsubmit=e=>{
 e.preventDefault();
 const t=words.value.trim();
 if(!t||composing||turnBusy||asrBusy)return;
 words.value='';
 if(voiceOn.checked)void audioContext().catch(()=>{});
 void talk(t);
};
for(const el of document.querySelectorAll('[data-prompt]'))el.onclick=()=>{
 if(turnBusy||asrBusy)return;
 words.value=el.dataset.prompt;
 form.requestSubmit();
};
window.addEventListener('pagehide',()=>{if(stream||micState==='starting')stopMic()});
