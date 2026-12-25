import {axes,actionLabels,neutral} from './avatar-emotion.mjs?v=2';
const vertices=(values)=>axes.map(([name],i)=>{
 const r=51*(values[name]??0)/100,a=(-90+90*i)*Math.PI/180;
 return `${(80+Math.cos(a)*r).toFixed(1)},${(74+Math.sin(a)*r).toFixed(1)}`;
}).join(' ');
export function bindEmotionPanel({toggle,panel,row,selected,getCapabilities,preview}){
 const point=panel.querySelector('[data-emotion-shape]'), detail=panel.querySelector('[data-emotion-detail]'), rig=panel.querySelector('[data-motion-rig]');
 const records=new Map();
 let open=false;
 try{open=localStorage.getItem('mascot-emotion-debug')==='on'}catch{}
 function draw(){
   panel.hidden=!open;row.classList.toggle('debug-open',open);toggle.setAttribute('aria-expanded',String(open));
   const data=records.get(selected()), now=data?.now??neutral(), delta=data?.delta??neutral();
   point.setAttribute('points',vertices(now));
   for(const [k,j] of axes){
     const value=panel.querySelector(`[data-emotion="${k}"]`);
     const diff=delta[k];value.textContent=`${j} ${now[k]}（${diff>0?'+':''}${diff}）`;
   }
   const faceLabel=data?.hold?({happy:'喜の顔',firm:'怒の顔',soft:'哀の顔',fun:'楽の顔'})[data.action]:null;
   detail.textContent=data?`${faceLabel??actionLabels[data.action]} · ${data.reason}（${data.source}）`:'変化なし · まだ会話していません';
   rig.textContent=getCapabilities()??'静止画または読み込み中：選んだ動きはまだ再生できません';
 }
 toggle.addEventListener('click',()=>{
   open=!open;try{localStorage.setItem('mascot-emotion-debug',open?'on':'off')}catch{}
   draw();
 });
 panel.querySelectorAll('[data-face-preview]').forEach(button=>button.addEventListener('click',()=>preview(button.dataset.facePreview)));
 draw();
 return {draw,current:id=>records.get(id)?.now??neutral(),record(id,next){records.set(id,next);draw()}};
}
