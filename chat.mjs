const $=x=>document.querySelector(x), log=$('#log'), words=$('#words'), voice=$('#voices'), note=$('#note'), mic=$('#mic'), submit=$('#talk button');
const setNote=t=>note.textContent=t;
const voiceOn=$('#voiceOn'), voiceState=$('#voiceState');
try { voiceOn.checked=localStorage.getItem('mascot-sound')!=='off'; } catch {}
function syncVoice(){voiceState.textContent=voiceOn.checked?'オン':'オフ';voice.disabled=!voiceOn.checked;}
syncVoice();
$('#wave').onclick=()=>{if(window.voxelMotion)window.voxelMotion('wave');else setNote('3Dが読み込めていないため、手を振る表示は使えません。');};
function add(a,b){const p=document.createElement('p'),q=document.createElement('b');q.textContent=a;p.append(q,document.createTextNode('　'+b));log.append(p);log.scrollTop=log.scrollHeight;return p}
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
 if(!readyTts)setNote('音声モデルを準備中…');
 const {audio,sampleRate}=await call('tts',{text:a.slice(0,220),voice:selected});
 readyTts=true;
 if(!voiceOn.checked||revision!==audioRevision||!audio.length||(token!==undefined&&token!==sequence))return;
 const b=ctx.createBuffer(1,audio.length,sampleRate);b.copyToChannel(audio,0);
 const s=ctx.createBufferSource();s.buffer=b;const meter=ctx.createAnalyser();meter.fftSize=512;s.connect(meter);meter.connect(ctx.destination);analyser=meter;waveform=new Float32Array(meter.fftSize);currentAudio=s;window.voxelSpeaking=true;setNote('こぴぺたんが返事をしています');
 try{await new Promise(resolve=>{s.onended=resolve;s.start()});}finally{window.voxelSpeaking=false;if(currentAudio===s){currentAudio=null;analyser=null;waveform=null;}s.disconnect();meter.disconnect();}
}
function resetVad(){pre=[];clip=[];active=false;quiet=0;total=0;voiced=0}
async function talk(raw,{fromMic=false}={}){
 const t=raw.trim();if(!t||turnBusy||(!fromMic&&asrBusy))return;
 const session=sequence;turnBusy=true;submit.disabled=true;resetVad();
 add('あなた',t);let entry=add('こぴぺたん','…'), answer='';
 setNote(readyLlm?'返事を考えています…':'初回：会話モデルをダウンロード中…');
 try{
   answer=(await call('chat',{messages:[...memory,{role:'user',content:t}]})).trim();
   readyLlm=true;entry.lastChild.textContent='　'+answer;
   memory=[...memory,{role:'user',content:t},{role:'assistant',content:answer}].slice(-8);
   const q=t+' '+answer;
   window.voxelMotion?.(/手を振|自己紹介|こんにちは|こんばんは|おはよ|はじめまして|またね|ばいばい|\bhello\b/i.test(q)?'wave':/ありがとう|やった|おめでとう|うれし|嬉し|🎉/.test(q)?'happy':/ごめん|すみません|悲し|残念|心配|疲れ/.test(q)?'soft':/[？?]/.test(answer)?'tilt':'nod');
   if((!fromMic||session===sequence)&&voiceOn.checked){try{await speak(answer,voice.value,fromMic?session:undefined)}catch(e){console.warn(e);setNote('文字の返事は表示しました。音声合成はできませんでした。');return}}
   setNote(live?'マイク待機中。話しかけてください。':'文字だけでも会話できます。');
 }catch(e){console.warn(e);entry.lastChild.textContent='　返事を生成できませんでした。';if(!fromMic&&!words.value)words.value=t;setNote('会話モデルの取得・実行に失敗しました。通信とブラウザのWASM対応を確認してください。');}
 finally{turnBusy=false;submit.disabled=false;dropUntil=performance.now()+350;resetVad();}
}
let pre=[],clip=[],active=false,quiet=0,total=0,voiced=0,noise=.004;
function as16(buffers){
 const length=buffers.reduce((n,b)=>n+b.length,0), joined=new Float32Array(length);let cursor=0;for(const b of buffers){joined.set(b,cursor);cursor+=b.length}
 const d=ctx.sampleRate/16000, n=Math.round(joined.length/d), pad=6400, out=new Int16Array(n+pad*2);
 for(let i=0;i<n;i++){const l=Math.floor(i*d),r=Math.max(l+1,Math.min(joined.length,Math.floor((i+1)*d)));let sum=0;for(let q=l;q<r;q++)sum+=joined[q]||0;out[pad+i]=Math.round(Math.max(-1,Math.min(1,sum/(r-l)))*32767)}
 return out;
}
async function take(buffers){
 const token=sequence,pcm=as16(buffers);asrBusy=true;submit.disabled=true;setNote('聞き取っています…');
 try{const t=await call('asr',{pcm},[pcm.buffer]);if(token!==sequence||!live)return;if(t?.trim())await talk(t,{fromMic:true});else setNote('聞き取れませんでした。もう一度どうぞ。')}
 catch(e){console.warn(e);if(token===sequence&&live)setNote('音声認識に失敗しました。文字入力は使えます。')}
 finally{asrBusy=false;submit.disabled=turnBusy;dropUntil=performance.now()+250;resetVad()}
}
function onSamples({data}){
 if(!live||turnBusy||asrBusy||performance.now()<dropUntil)return;
 let energy=0;for(const x of data)energy+=x*x;const lvl=Math.sqrt(energy/data.length), ms=data.length/ctx.sampleRate*1000;
 const speaking=lvl>Math.max(.012,noise*2.8);
 if(!active){if(!speaking)noise=noise*.97+lvl*.03;pre.push(data);if(pre.length>Math.ceil(230/ms))pre.shift();
  if(speaking)voiced+=ms;else voiced=0;
  if(voiced>=80){active=true;clip=pre.slice();quiet=0;total=0;setNote('聞いています…')}
  return;
 }
 clip.push(data);total+=ms;quiet=speaking?0:quiet+ms;if(speaking)voiced+=ms;
 if(quiet>=700||total>=11000){const buf=clip,valid=voiced>=190;resetVad();if(valid)void take(buf);else setNote('マイク待機中。話しかけてください。')}
}
function stopMic(){sequence++;live=false;stream?.getTracks().forEach(t=>t.stop());stream=null;for(const x of micGraph??[])try{x.disconnect()}catch{}micGraph=null;setNote('マイクをオフにしました。文字で会話できます。');mic.disabled=false;mic.textContent='🎙 ハンズフリー開始';mic.setAttribute('aria-pressed','false');resetVad();}
mic.onclick=async()=>{
 if(live||mic.textContent.includes('準備を中止')){stopMic();try{currentAudio?.stop()}catch{}return;}
 const token=++sequence;mic.textContent='■ 準備を中止';setNote('マイクと音声モデルを準備しています…');let acquired;
 try{
  const c=await audioContext();acquired=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}});if(token!==sequence){acquired.getTracks().forEach(t=>t.stop());return}stream=acquired;
  if(!voice.value)voice.value='mio';
  await Promise.all([call('warm',{key:'asr'}),c.audioWorklet.addModule(new URL('./mic.worklet.mjs',import.meta.url))]);if(voiceOn.checked)void warmSpeaker().catch(()=>{});
  if(token!==sequence){acquired.getTracks().forEach(t=>t.stop());return}
  const source=c.createMediaStreamSource(acquired), work=new AudioWorkletNode(c,'voxel-mic'),mute=c.createGain();mute.gain.value=0;source.connect(work).connect(mute).connect(c.destination);work.port.onmessage=onSamples;micGraph=[source,work,mute];live=true;
  mic.textContent='■ マイク停止';mic.setAttribute('aria-pressed','true');setNote('マイク待機中。話しかけてください。');
 }catch(e){console.warn(e);acquired?.getTracks().forEach(t=>t.stop());if(token!==sequence)return;stopMic();setNote('マイクまたは音声モデルを起動できませんでした。文字入力は使えます。');}
 finally{mic.disabled=false}
};
if(!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode){mic.disabled=true;mic.textContent='音声入力 非対応'}
$('#talk').onsubmit=e=>{e.preventDefault();const t=words.value.trim();if(!t||turnBusy||asrBusy)return;words.value='';if(voiceOn.checked)void audioContext().then(()=>talk(t)).catch(()=>talk(t));else void talk(t)};
for(const el of document.querySelectorAll('[data-prompt]'))el.onclick=()=>{words.value=el.dataset.prompt;$('#talk').requestSubmit()};
window.addEventListener('pagehide',()=>{if(stream)stopMic()});
