const base=['https://cdn.jsdelivr.net/npm/chibi-runtime@0.1.0/js/','https://unpkg.com/chibi-runtime@0.1.0/js/'];
const keys={llm:'chibi-llm:int4',tts:'chibi-tts:int4',asr:'chibi-asr:int4'};
const models={};
async function open(key){
 if(!models[key])models[key]=(async()=>{let failure;for(const u of base){try{const m=await import(u+key+'.mjs');return await m.load(keys[key])}catch(e){failure=e}}throw failure})().catch(e=>{delete models[key];throw e});
 return models[key]
}
const cards=Object.freeze({
 blonde:'名前：ルビィ。人なつこく、友達のように明るい話し相手。自然で親しみやすい日本語で、やわらかく答える。返事は一、二文。分からないことは分からないと伝える。',
 heavy:'名前：グリット。灰黒の装甲を持つ寡黙なロボット。結論から、短く率直に話す。相手を見下す言葉は使わない。自然な日本語で原則一文。分からないことは分からないと伝える。',
 round:'名前：こぴぺたん。クリーム色の卓上マスコットロボ。気さくで少しおちゃめな話し相手。自然な日本語で軽い遊び心を添えて、一、二文で答える。分からないことは分からないと伝える。'
});
function cardFor(profileId){
 return typeof profileId==='string'&&Object.hasOwn(cards,profileId)?cards[profileId]:cards.round;
}
self.onmessage=async({data:{id,op,key,messages,profileId,voice,text,pcm}})=>{
 try{let result,tx=[];
 if(op==='warm'){await open(key);result=true}
 if(op==='chat'){const model=await open('llm');result=model.reply(cardFor(profileId),messages,{max:70,temperature:.65});if(typeof result!=='string'||!result.trim())throw Error('empty reply')}
 if(op==='asr'){const model=await open('asr');const raw=model.recognize(pcm);const parsed=typeof raw==='string'?JSON.parse(raw):raw;result=String(parsed?.sel??'').trim()}
 if(op==='tts'){const model=await open('tts');const out=model.speak(text,{voice});const audio=new Float32Array(out.audio);result={audio,sampleRate:out.sampleRate};tx=[audio.buffer]}
 self.postMessage({id,result},tx);
 }catch(e){self.postMessage({id,error:e?.message??String(e)})}
};
