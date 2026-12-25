import {searchPlan} from './qiita-lookup.mjs?v=4';
import {advanceEmotion,fromClassifier,inspectTurn,requestPerformance,facePreviews} from './avatar-emotion.mjs?v=2';
import {bindEmotionPanel} from './emotion-panel.mjs?v=2';
import {listenAvatar,voiceFor,setAvatarVoice,selectedAvatar,profiles,displayNameFor,customNameFor,setAvatarDisplayName,listenAvatarName} from './avatars.mjs?v=10';
const $=x=>document.querySelector(x), log=$('#log'), words=$('#words'), voice=$('#voices'), note=$('#note'), mic=$('#mic'), form=$('#talk'), submit=form.querySelector('button[type=submit]'), micLabel=$('#micLabel'), latest=$('#latest');
const voiceOn=$('#voiceOn'), voiceState=$('#voiceState'), starter=$('#starter'), jump=$('#jumpLatest'), settings=$('#settings'), speechStop=$('#speechStop');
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
const avatarName=$('#avatarName'), avatarNameReset=$('#avatarNameReset');
const latestSpeaker=$('#latestSpeaker'), greetingSpeaker=$('#greetingSpeaker');
const welcomeText=latest.textContent;
let greetingOpen=true, latestAvatar=selectedAvatar();
function syncNameControls(){
 avatarName.value=customNameFor();
 avatarName.placeholder=profiles[selectedAvatar()].label;
 avatarNameReset.disabled=!customNameFor();
}
function refreshWelcome(){
 latestAvatar=selectedAvatar();
 latestSpeaker.textContent=displayNameFor();
 latest.textContent=welcomeText;
 if(greetingOpen)greetingSpeaker.textContent=displayNameFor();
}
refreshWelcome();
syncNameControls();
avatarName.addEventListener('input',event=>{
 if(event.isComposing)return;
 setAvatarDisplayName(avatarName.value);
 avatarNameReset.disabled=!customNameFor();
});
avatarName.addEventListener('compositionend',()=>{setAvatarDisplayName(avatarName.value);syncNameControls()});
avatarName.addEventListener('change',()=>{setAvatarDisplayName(avatarName.value);syncNameControls()});
avatarNameReset.addEventListener('click',()=>{setAvatarDisplayName('');syncNameControls();avatarName.focus()});
listenAvatarName(id=>{
 if(id!==selectedAvatar())return;
 if(latestAvatar===id)latestSpeaker.textContent=displayNameFor(id);
 if(greetingOpen)greetingSpeaker.textContent=displayNameFor(id);
});
voice.value=voiceFor();
voice.addEventListener('change',()=>setAvatarVoice(voice.value));
listenAvatar(()=>{
 voice.value=voiceFor();
 syncNameControls();refreshWelcome();
 avatarEpoch++;
 // The text reply already requested will finish; a departed avatar won't speak.
 cancelSpeech('avatar');
});
function syncVoice(){voiceState.textContent=voiceOn.checked?'オン':'オフ';voice.disabled=!voiceOn.checked;}
syncVoice();
const motionButtons=[...document.querySelectorAll('[data-motion]')];
const motionHint=$('#motionHint');
function syncMotionTest(){
 const available=typeof window.voxelMotion==='function';
 for(const button of motionButtons)button.disabled=!available;
 motionHint.textContent=available?'押すと設定を閉じ、ステージで動きを確認できます。'
   :'静止画または3D読み込み中は、動作テストを利用できません。';
}
const emotionPanel=bindEmotionPanel({
 toggle:$('#emotionToggle'),panel:$('#emotionDebug'),row:$('#stageDebugRow'),
 selected:selectedAvatar,getCapabilities:()=>window.voxelMotionCapabilities,
 preview:key=>{if(Object.hasOwn(facePreviews,key))playDecision(selectedAvatar(),facePreviews[key]);},
});
function playDecision(avatar,decision){
 const style=advanceEmotion(emotionPanel.current(avatar),decision);
 emotionPanel.record(avatar,style);
 if(style.action!=='none')window.voxelMotion?.(style.action,style.strength,{hold:style.hold===true});
}
listenAvatar(()=>emotionPanel.draw());
window.addEventListener('mascot-motion-state',()=>{syncMotionTest();emotionPanel.draw();});
for(const button of motionButtons)button.addEventListener('click',()=>{
 const act=window.voxelMotion;
 if(typeof act!=='function')return;
 const motion=button.dataset.motion;
 settings.close();
 requestAnimationFrame(()=>{if(window.voxelMotion===act)act(motion)});
});
syncMotionTest();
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
function add(sender,body,source='',searchMark=''){
 const p=document.createElement('p'),q=document.createElement('b'),msg=document.createElement('span');
 p.className='message '+(source?'self':'robot');
 q.className='sender';q.textContent=sender;
 if(source){const tag=document.createElement('span');tag.className='source';tag.textContent='· '+source;q.append(tag);}
 if(searchMark){const mark=document.createElement('span');mark.className='qiita-turn-mode';mark.textContent=searchMark;q.append(mark);}
 msg.className='body';msg.textContent=body;p.append(q,msg);log.append(p);
 scrollLatest(Boolean(source));return msg;
}
function setEntry(entry,text){
 entry.textContent=text;
 scrollLatest();
}
const channels={dialogue:{worker:null,pending:new Map()},speech:{worker:null,pending:new Map()}};
let count=0,ctx,live=false,turnBusy=false,asrBusy=false,sequence=0,stream,micGraph,readyLlm=false;
let technology=[],memory=[],warmTts=null,dropUntil=0,avatarEpoch=0,activeSpeech=null;
let analyser=null,waveform=null;
window.mascotMouthLevel=()=>{
 if(!analyser||!waveform)return 0; analyser.getFloatTimeDomainData(waveform);
 let sum=0;for(const v of waveform)sum+=v*v;
 return Math.min(1,Math.max(0,(Math.sqrt(sum/waveform.length)-.009)*5));
};
function clearSpeaking(){
 analyser=null;waveform=null;window.voxelSpeaking=false;
}
function cancelSpeech(reason){
 const job=activeSpeech;
 if(!job||job.abort.signal.aborted)return false;
 job.reason=reason;
 clearSpeaking();
 job.abort.abort();
 try{job.source?.stop()}catch{}
 speechStop.hidden=true;
 return true;
}
speechStop.addEventListener('click',event=>{
 if(cancelSpeech('user')){
  setNote('読み上げを止めました。');
  if(event.detail===0)note.focus({preventScroll:true});
 }
});
voiceOn.onchange=()=>{
 syncVoice();
 try{localStorage.setItem('mascot-sound',voiceOn.checked?'on':'off')}catch{}
 if(voiceOn.checked)void audioContext().catch(()=>{});else cancelSpeech('muted');
};
const Audio=window.AudioContext||window.webkitAudioContext;
function getWorker(lane){
 if(lane.worker)return lane.worker;
 const worker=new Worker(new URL('./engine.worker.mjs?v=13',import.meta.url),{type:'module'});
 lane.worker=worker;
 worker.onmessage=({data:{id,result,error}})=>{
  const p=lane.pending.get(id);if(!p)return;
  error?p.finish(Error(error)):p.finish(null,result);
 };
 worker.onerror=()=>{
  for(const p of lane.pending.values())p.finish(Error('worker'));
  worker.terminate();if(lane.worker===worker)lane.worker=null;
 };
 return worker;
}
function call(op,data={},tx=[],signal){
 // TTS inference is synchronous inside WASM. Isolate it so even a stopped
 // synthesis still working in the background cannot queue text or mic jobs.
 const lane=op==='tts'||(op==='warm'&&data.key==='tts')?channels.speech:channels.dialogue;
 return new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(new DOMException('Aborted','AbortError'));return;}
  const id=++count;
  const finish=(error,result)=>{
   if(!lane.pending.delete(id))return;
   clearTimeout(timer);signal?.removeEventListener('abort',cancel);
   if(error)reject(error);else resolve(result);
  };
  const cancel=()=>finish(new DOMException('Aborted','AbortError'));
  const timer=setTimeout(()=>finish(Error('timeout')),150000);
  lane.pending.set(id,{finish});
  signal?.addEventListener('abort',cancel,{once:true});
  try{getWorker(lane).postMessage({id,op,...data},tx)}catch(e){finish(e)}
 });
}
async function audioContext(){if(!Audio)throw Error('AudioContext missing');ctx??=new Audio();if(ctx.state==='suspended')await ctx.resume();return ctx}
function warmSpeaker(){return warmTts??=(call('warm',{key:'tts'}).catch(e=>{warmTts=null;throw e}))}
async function speak(text,selected,token,onStart){
 if(!voiceOn.checked||!selected||!ctx)return 'silent';
 const job={abort:new AbortController(),source:null,token,reason:null};
 activeSpeech=job;speechStop.hidden=false;
 const signal=job.abort.signal;
 let meter;
 try{
  setNote('読み上げを準備中…','paused');
  const {audio,sampleRate}=await call('tts',{text:text.slice(0,220),voice:selected},[],signal);
  if(signal.aborted||!voiceOn.checked||!audio.length||(token!==undefined&&token!==sequence))return job.reason??'silent';
  const b=ctx.createBuffer(1,audio.length,sampleRate);b.copyToChannel(audio,0);
  const src=ctx.createBufferSource();job.source=src;src.buffer=b;
  meter=ctx.createAnalyser();meter.fftSize=512;src.connect(meter);meter.connect(ctx.destination);
  analyser=meter;waveform=new Float32Array(meter.fftSize);window.voxelSpeaking=true;
  setNote('声で返事をしています。','paused');
  await new Promise((resolve,reject)=>{
   const finish=()=>{src.onended=null;signal.removeEventListener('abort',finish);resolve()};
   src.onended=finish;signal.addEventListener('abort',finish,{once:true});
   try{src.start();onStart?.()}catch(e){src.onended=null;signal.removeEventListener('abort',finish);reject(e)}
  });
  return job.reason??'played';
 }catch(e){
  if(signal.aborted)return job.reason??'stopped';
  throw e;
 }finally{
  if(activeSpeech===job){activeSpeech=null;clearSpeaking();speechStop.hidden=true;}
  try{job.source?.disconnect()}catch{}
  try{meter?.disconnect()}catch{}
 }
}
function resetVad(){pre=[];clip=[];active=false;quiet=0;total=0;voiced=0}
const qiitaSearch=$('#qiitaSearch'),qiitaAuto=$('#qiitaAuto'),qiitaAutoLabel=$('#qiitaAutoLabel');
try{qiitaAuto.checked=localStorage.getItem('mascot-qiita-auto')!=='off'}catch{}
function syncQiitaAuto(){qiitaAutoLabel.textContent=qiitaAuto.checked?'Qiita 自動 ON':'Qiita 自動 OFF';}
syncQiitaAuto();
qiitaAuto.addEventListener('change',()=>{
 syncQiitaAuto();
 try{localStorage.setItem('mascot-qiita-auto',qiitaAuto.checked?'on':'off')}catch{}
});
const hasSpokenContent=t=>/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(t);
function lockTurn(busy){submit.disabled=busy;qiitaSearch.disabled=busy;}
function queryBadge(entry,query,kind){
 const badge=document.createElement('span');badge.className='qiita-query';
 const value=document.createElement('code');value.textContent=query;
 badge.append('Qiita 検索語: ',value,'（'+kind+'）');entry.before(badge);scrollLatest();
}
function addSources(entry,sources){
 if(!sources.length)return;
 const list=document.createElement('span');list.className='qiita-sources';
 const label=document.createElement('b');label.textContent=`Qiitaの関連記事（${sources.length}件）`;list.append(label);
 for(const [i,{url,title}] of sources.entries()){
  const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';
  const number=document.createElement('span');number.className='qiita-source-number';number.textContent=String(i+1);number.setAttribute('aria-hidden','true');
  const text=document.createElement('span');text.textContent=title;
  link.append(number,text);list.append(link);
 }
 entry.after(list);scrollLatest();
}
function searchResultLink(entry,query){
 const link=document.createElement('a');link.className='qiita-search-link';
 const url=new URL('https://qiita.com/search');url.searchParams.set('q',query);
 link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Qiitaの検索画面で開く';
 entry.after(link);scrollLatest();
}
async function talk(raw,{fromMic=false,forceQiita=false}={}){
 const t=raw.trim();if(!hasSpokenContent(t)||turnBusy||(!fromMic&&asrBusy))return;
 const auto=qiitaAuto.checked,direct=requestPerformance(t);
 const session=sequence,turnAvatar=selectedAvatar(),turnEpoch=avatarEpoch;
 turnBusy=true;lockTurn(true);resetVad();
 greetingOpen=false;
 const speaker=displayNameFor(turnAvatar);
 starter.hidden=true;add('あなた',t,fromMic?'音声':'文字',direct?'表情・動作':forceQiita?'Qiita 手動':auto?'Qiita ON':'Qiita OFF');const entry=add(speaker,'…');let answer='';
 setNote(readyLlm?'返事を考えています…':'初回：会話モデルをダウンロード中…','paused');
 try{
   const plan=direct?{route:'performance'}:searchPlan(t,{force:forceQiita,previous:technology,auto});
   if(direct){
     // A requested face must not depend on an LLM response or Qiita.
     answer={happy:'喜の表情です。',firm:'怒の表情です。',soft:'哀の表情です。',fun:'楽の表情です。',wave:'顔の横で手を振ります。'}[direct.action];
     if(turnEpoch===avatarEpoch)playDecision(turnAvatar,direct);
   }else if(plan.route==='search'){
     technology=plan.keywords;
     setNote('Qiitaで参考記事を探しています…','paused');
     try{
       const {makeQiitaGraph}=await import('./qiita-graph.bundle.mjs?v=3');
       const graph=makeQiitaGraph({
         fetchImpl:(url,options)=>{
           queryBadge(entry,url.searchParams.get('query')??'',plan.manual?'手動':'自動');
           return fetch(url,options);
         },
         onSources:sources=>addSources(entry,sources),
         onStep:step=>{if(step==='answer')setNote('参考記事をもとに返事を作っています…','paused')},
         summarize:(question,sources,query)=>call('technical',{question,query,sources:sources.map(({title,summary})=>({title,summary}))}),
       });
       const result=await graph.invoke({query:plan.query,question:t,sources:[]});
       answer=result.answer;
       if(result.outcome==='answered')readyLlm=true;
       if(!result.sources.length)searchResultLink(entry,plan.query);
     }catch(e){
       console.warn(e);answer='Qiita検索を起動できませんでした。下のリンクから検索できます。';searchResultLink(entry,plan.query);
     }
   }else if(plan.route==='blocked'||plan.route==='missing'){
     answer=plan.route==='blocked'?'URLやトークン、メールアドレスを除き、公開してよい技術名だけで検索してください。':'調べたい技術名を入力してください。';
   }else{
     answer=(await call('chat',{profileId:turnAvatar,displayName:speaker,messages:[...memory,{role:'user',content:t}]})).trim();
     readyLlm=true;
   }
   setEntry(entry,answer);
   if(turnEpoch===avatarEpoch){latestAvatar=turnAvatar;latest.textContent=answer;latestSpeaker.textContent=displayNameFor(turnAvatar);}
   memory=[...memory,{role:'user',content:t},{role:'assistant',content:answer}].slice(-8);
   const safeTurn=()=>turnEpoch===avatarEpoch&&(!fromMic||session===sequence);
   const explicit=direct??inspectTurn(t,answer,{technical:plan.route==='search'});
   const judgment=explicit?Promise.resolve(explicit):new Promise(resolve=>{
     const timer=setTimeout(()=>resolve(fromClassifier(null)),760);
     call('reaction',{messages:memory.slice(-4)}).then(result=>{
       clearTimeout(timer);resolve(fromClassifier(result));
     },()=>{clearTimeout(timer);resolve(fromClassifier(null));});
   });
   let applied;
   const react=()=>applied??=judgment.then(choice=>{
     if(!safeTurn()||direct)return;
     playDecision(turnAvatar,choice);
   });
   if(safeTurn()&&voiceOn.checked){
     try{
       const outcome=await speak(answer,voice.value,fromMic?session:undefined,()=>{void react()});
       if(outcome==='user'){await react();return;}
     }catch(e){console.warn(e);await react();setNote('文字の返事は表示しました。音声合成はできませんでした。');return}
   }
   await react();
   setNote(live?'マイク待機中。話しかけてください。':'文字だけでも会話できます。');
 }catch(e){console.warn(e);setEntry(entry,'返事を生成できませんでした。');if(!fromMic&&!words.value)words.value=t;setNote('会話モデルの取得・実行に失敗しました。通信とブラウザのWASM対応を確認してください。');}
 finally{turnBusy=false;lockTurn(false);if(live)syncMic('ready');dropUntil=performance.now()+350;resetVad();}
}
let pre=[],clip=[],active=false,quiet=0,total=0,voiced=0,noise=.004;
function as16(buffers){
 const length=buffers.reduce((n,b)=>n+b.length,0), joined=new Float32Array(length);let cursor=0;for(const b of buffers){joined.set(b,cursor);cursor+=b.length}
 const d=ctx.sampleRate/16000, n=Math.round(joined.length/d), pad=6400, out=new Int16Array(n+pad*2);
 for(let i=0;i<n;i++){const l=Math.floor(i*d),r=Math.max(l+1,Math.min(joined.length,Math.floor((i+1)*d)));let sum=0;for(let q=l;q<r;q++)sum+=joined[q]||0;out[pad+i]=Math.round(Math.max(-1,Math.min(1,sum/(r-l)))*32767)}
 return out;
}
async function take(buffers){
 const token=sequence,pcm=as16(buffers);asrBusy=true;lockTurn(true);setNote('聞いた言葉を文字にしています…','recognizing');
 try{const t=await call('asr',{pcm},[pcm.buffer]);if(token!==sequence||!live)return;if(t&&hasSpokenContent(t))await talk(t,{fromMic:true});else setNote('聞き取れませんでした。もう一度どうぞ。')}
 catch(e){console.warn(e);if(token===sequence&&live)setNote('音声認識に失敗しました。文字入力は使えます。')}
 finally{asrBusy=false;lockTurn(turnBusy);if(live&&!turnBusy)syncMic('ready');dropUntil=performance.now()+250;resetVad()}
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
 if(live||micState==='starting'){stopMic();if(activeSpeech?.token!==undefined)cancelSpeech('mic-off');return;}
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
qiitaSearch.onclick=()=>{
 const t=words.value.trim();
 if(!t){words.focus();setNote('Qiitaで調べたい技術名を入力してください。');return;}
 if(composing||turnBusy||asrBusy)return;
 words.value='';
 if(voiceOn.checked)void audioContext().catch(()=>{});
 void talk(t,{forceQiita:true});
};
for(const el of document.querySelectorAll('[data-prompt]'))el.onclick=()=>{
 if(turnBusy||asrBusy)return;
 words.value=el.dataset.prompt;
 form.requestSubmit();
};
window.addEventListener('pagehide',()=>{cancelSpeech('page');if(stream||micState==='starting')stopMic()});
