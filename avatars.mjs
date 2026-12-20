// Avatar preference is independent of the conversation, the model assets and sound on/off.
export const profiles=Object.freeze({
 blonde:Object.freeze({label:'ルビィ', option:'ルビィ', kind:'human', glb:'./blonde.glb?v=6', poster:'./blonde.png?v=6', voice:'mio', welcome:true}),
 heavy:Object.freeze({label:'グリット', option:'グリット', kind:'heavy', glb:'./heavy.glb?v=6', poster:'./heavy.png?v=6', voice:'yamato', welcome:true}),
 round:Object.freeze({label:'マスコットロボ', option:'マスコットロボ（これまでの姿）', kind:'round', glb:'./Chibi-Copipetan.glb?v=3', poster:'./chibi-angle.png?v=3', voice:'mio', welcome:false})
});
const listeners=new Set(), voices=new Map();
const avatarKey='mascot-avatar-v6';
const choiceKey=id=>'mascot-voice-v6:'+id;
const valid=id=>typeof id==='string'&&Object.hasOwn(profiles,id);
const validVoice=v=>v==='mio'||v==='yamato';
function read(key){try{return globalThis.localStorage?.getItem(key)??null}catch{return null}}
function save(key,value){try{globalThis.localStorage?.setItem(key,value)}catch{}}
const query=new URLSearchParams(globalThis.location?.search??'').get('avatar');
const saved=read(avatarKey);
let id=valid(query)?query:valid(saved)?saved:'blonde';

export const selectedAvatar=()=>id;
export function selectAvatar(next,{persist=true}={}){
 if(!valid(next))return false;
 if(persist)save(avatarKey,next);
 if(next===id)return true;
 id=next;
 for(const listener of listeners)listener(id);
 return true;
}
export function listenAvatar(listener){
 listeners.add(listener);
 return ()=>listeners.delete(listener);
}
export function voiceFor(avatar=id){
 if(!valid(avatar))avatar='blonde';
 const existing=voices.get(avatar)??read(choiceKey(avatar))??(avatar==='round'?read('mascot-voice'):null);
 return validVoice(existing)?existing:profiles[avatar].voice;
}
export function setAvatarVoice(voice, avatar=id){
 if(!valid(avatar)||!validVoice(voice))return false;
 voices.set(avatar,voice);
 save(choiceKey(avatar),voice);
 return true;
}
