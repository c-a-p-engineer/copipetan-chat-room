// Framing presets do not alter the avatar, its animation, or the conversation.
export const cameraPresets=Object.freeze({
 face:Object.freeze({label:'顔アップ'}),
 upper:Object.freeze({label:'上半身'}),
 full:Object.freeze({label:'全身'})
});
const key='mascot-camera-v7';
const valid=value=>typeof value==='string'&&Object.hasOwn(cameraPresets,value);
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
export function initialPreset(storage){
 try{
  const v=storage?.getItem(key);
  if(valid(v))return v;
 }catch{}
 return 'upper';
}
export function savePreset(storage,value){
 if(!valid(value))return false;
 try{storage?.setItem(key,value)}catch{}
 return true;
}
export function posterFor(id,view,base){
 return ['blonde','heavy','round'].includes(id)&&['face','full'].includes(view)
   ? './views/'+id+'-'+view+'.webp?v='+(id==='heavy'?8:7)
   : base;
}
const settings={
 human:{faceY:.91,faceH:.255,faceW:.33,upperY:.71,upperH:.65,upperW:.60,angle:.10},
 heavy:{faceY:.87,faceH:.27,faceW:.42,upperY:.70,upperH:.65,upperW:.88,angle:.34},
 round:{faceY:.68,faceH:.43,faceW:.64,upperY:.61,upperH:.86,upperW:.99,angle:.48}
};
function tuple(v){return [v.x,v.y,v.z];}
export function framing(bounds,kind,preset,headPosition){
 const min=tuple(bounds.min),max=tuple(bounds.max),h=max[1]-min[1];
 if(h<=0||!min.concat(max).every(Number.isFinite))throw Error('Camera bounds are invalid');
 const center=min.map((v,i)=>(v+max[i])*.5);
 const profile=settings[kind]??settings.round;
 const width=max[0]-min[0],depth=max[2]-min[2];
 let low,high;
 if(preset==='face'){
  center[1]=min[1]+h*profile.faceY;
  if(headPosition&&[headPosition.x,headPosition.y,headPosition.z].every(Number.isFinite)){
   center[0]=clamp(headPosition.x,min[0]+.25*width,max[0]-.25*width);
   center[1]=clamp(headPosition.y+h*(kind==='human' ? .045 : .015),min[1]+.63*h,max[1]-.065*h);
   center[2]=clamp(headPosition.z,min[2],max[2]);
  }
  const radius=[h*profile.faceW*.5,h*profile.faceH*.5,Math.max(.055*h,Math.min(depth*.33,.12*h))];
  low=center.map((v,i)=>v-radius[i]);high=center.map((v,i)=>v+radius[i]);
 }else if(preset==='full'){
  low=min.slice();high=max.slice();
 }else{
  center[1]=min[1]+h*profile.upperY;
  const radius=[Math.max(.11*h,Math.min(width,profile.upperW*h)*.5),h*profile.upperH*.5,Math.max(.07*h,Math.min(depth*.43,.32*h))];
  low=center.map((v,i)=>v-radius[i]);high=center.map((v,i)=>v+radius[i]);
 }
 return {center,low,high,height:h,direction:[preset==='face'?profile.angle*.4:profile.angle,preset==='face' ? .025 : .075,1]};
}
function normalize(v){
 const n=Math.hypot(...v);
 return n>1e-9?v.map(x=>x/n):[0,0,1];
}
function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
export function framingDistance(frame,direction,verticalFov,aspect,{margin=1.10,fitHorizontal=true}={}){
 const axis=normalize(direction),referenceUp=Math.abs(axis[1])>.995?[0,0,1]:[0,1,0];
 const right=normalize(cross(referenceUp,axis));
 const up=normalize(cross(axis,right));
 const tv=Math.tan(clamp(verticalFov,10,100)*Math.PI/360);
 const th=tv*Math.max(.12,aspect);
 let d=0;
 for(let i=0;i<8;i++){
   const p=frame.center.map((v,k)=>((i&(1<<k))?frame.high[k]:frame.low[k])-v);
   const screenRadius=Math.max(fitHorizontal?Math.abs(dot(p,right))/th:0,Math.abs(dot(p,up))/tv);
   d=Math.max(d,dot(p,axis)+screenRadius*margin);
 }
 return Math.max(d,frame.height*.16);
}
