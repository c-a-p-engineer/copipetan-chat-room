import {profiles,selectedAvatar,selectAvatar,listenAvatar,displayNameFor,listenAvatarName} from './avatars.mjs?v=10';
import {bindAvatar} from './avatar-motion.mjs?v=11';
import {cameraPresets,initialPreset,savePreset,posterFor,framing,framingDistance} from './camera-presets.mjs?v=8';

const $=id=>document.getElementById(id);
const stage=$('stage'), status=$('stageStatus'), badge=$('avatarLabel'), poster=$('poster');
const placeholder=$('avatarPlaceholder'), selection=$('avatar');
let serial=0,posterSerial=0,active,enginePromise,currentEngine,mode='loading',photoResult='loading';
let storage;
try{storage=window.localStorage}catch{}
let view=initialPreset(storage);
const controlsUI=$('cameraPresets');
const cameraButtons=[...controlsUI.querySelectorAll('button[data-view]')];
const resources=new Map();
function syncCameraControls(){
 for(const button of cameraButtons)button.setAttribute('aria-pressed',String(button.dataset.view===view));
}
function describe(){
 const name=cameraPresets[view].label;
 if(mode==='3d'){status.textContent='3D · ドラッグで回転';return;}
 if(mode==='loading'){status.textContent='3Dを読み込み中';return;}
 if(photoResult==='error'){status.textContent='モデル画像を表示できません';return;}
 if(photoResult==='original'){status.textContent=name+'画像なし · 通常の静止画を表示';return;}
 if(photoResult==='loading'){status.textContent='静止画を読み込み中';return;}
 status.textContent='静止画 · '+name;
}

function showPoster(profile,id,token){
 const posterRequest=++posterSerial, preset=view;
 const target=posterFor(id,preset,profile.poster);
 const stillCurrent=()=>token===serial&&posterRequest===posterSerial&&!active;
 photoResult='loading';describe();
 placeholder.textContent=displayNameFor(id);
 if(poster.hidden)placeholder.hidden=false;
 function fetch(path,fallback){
  const picture=new Image();
  picture.onload=()=>{
    if(!stillCurrent())return;
    poster.src=picture.src;
    poster.alt=displayNameFor(id)+'の'+(fallback?'通常':cameraPresets[preset].label)+'の静止画';
    placeholder.hidden=true;poster.hidden=false;
    photoResult=fallback?'original':'matched';describe();
  };
  picture.onerror=()=>{
    if(!stillCurrent())return;
    if(!fallback&&path!==profile.poster){fetch(profile.poster,true);return;}
    poster.hidden=true;placeholder.hidden=false;
    placeholder.textContent=profile.label+'の画像を表示できません';
    photoResult='error';describe();
  };
  picture.src=path;
 }
 fetch(target,false);
}
async function boot(){
 const [T,{GLTFLoader},{OrbitControls}]=await Promise.all([
   import('three'),import('three/addons/loaders/GLTFLoader.js'),import('three/addons/controls/OrbitControls.js')
 ]);
 const r=new T.WebGLRenderer({alpha:true,antialias:true});
 r.setPixelRatio(Math.min(2,devicePixelRatio));r.setClearColor(0,0);
 r.domElement.hidden=true;r.domElement.setAttribute('aria-hidden','true');stage.insertBefore(r.domElement,status);
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(35,1,.05,100);
 const controls=new OrbitControls(cam,r.domElement);
 controls.enableDamping=true;controls.enablePan=false;
 scene.add(new T.HemisphereLight(0xfff1e5,0x8a7dd0,2.5));
 const sun=new T.DirectionalLight(0xffe5c8,2);sun.position.set(-3,6,4);scene.add(sun);
 const engine={T,r,scene,cam,controls,loader:new GLTFLoader(),lost:false,lastFit:0};
 function resize(){
   const {width,height}=stage.getBoundingClientRect();if(width<=0||height<=0)return;
   const previous=cam.aspect;
   cam.aspect=width/height;r.setSize(width,height,false);
   if(active&&Math.abs(previous-cam.aspect)>.10)setCamera(engine,active,view,false);
   cam.updateProjectionMatrix();
 }
 new ResizeObserver(resize).observe(stage);resize();
 r.domElement.addEventListener('webglcontextlost',e=>{
   e.preventDefault();engine.lost=true;
   void showAvatar(selectedAvatar());
 });
 r.domElement.addEventListener('webglcontextrestored',()=>{
   engine.lost=false;void showAvatar(selectedAvatar());
 });
 function frame(now){
   if(active&&!engine.lost){
    controls.update();active.motion.frame(now,window.mascotMouthLevel?.()??0,!!window.voxelSpeaking);
    r.render(scene,cam);
   }
   requestAnimationFrame(frame);
 }
 requestAnimationFrame(frame);
 return engine;
}
function setCamera(engine,asset,preset,reset){
 const {T,cam,controls}=engine;
 const box=framing(asset.bounds,asset.kind,preset,asset.head);
 const center=new T.Vector3(...box.center);
 const oldDistance=cam.position.distanceTo(controls.target), oldFit=engine.lastFit;
 const dir=reset?new T.Vector3(...box.direction).normalize():cam.position.clone().sub(controls.target).normalize();
 const direction=[dir.x,dir.y,dir.z];
 const fit=framingDistance(box,direction,cam.fov,cam.aspect,{margin:preset==='full'?1.14:1.05});
 const ratio=reset||oldFit<=0?1:T.MathUtils.clamp(oldDistance/oldFit,.68,2.7);
 cam.position.copy(center).addScaledVector(dir,fit*ratio);
 controls.target.copy(center);controls.minDistance=fit*.64;controls.maxDistance=fit*2.85;
 cam.near=Math.max(.001,box.height*.009);cam.far=Math.max(30,box.height*25);
 engine.lastFit=fit;
 cam.updateProjectionMatrix();controls.update();
}
function load(engine,id,profile){
 if(resources.has(id))return resources.get(id);
 const pending=engine.loader.loadAsync(profile.glb).then(glb=>{
   const {T}=engine, container=new T.Group();
   container.name='AvatarViewportRoot';
   container.add(glb.scene);
   // Victoria Rubin's source VRM faces -Z; use the same +Z view as the robots.
   if(profile.kind==='human')container.rotation.y=Math.PI;
   container.updateWorldMatrix(true,true);
   const bounds=new T.Box3().setFromObject(container);
   if(bounds.isEmpty()||!Number.isFinite(bounds.min.y)||bounds.max.y-bounds.min.y<1e-5)throw Error('model bounds missing');
   const motion=bindAvatar(T,glb,container,profile.kind);
   container.updateWorldMatrix(true,true);
   const headNode=profile.kind==='human'?glb.scene.getObjectByName('J_Bip_C_Head')
     :profile.kind==='heavy'?glb.scene.getObjectByName('Head'):null;
   const head=headNode?.getWorldPosition(new T.Vector3());
   return {container,bounds,motion,head,kind:profile.kind};
 }).catch(e=>{resources.delete(id);throw e});
 resources.set(id,pending);return pending;
}
function detach(){
 if(active){active.container.removeFromParent();active=null;}
 window.voxelMotion=undefined;window.voxelMotionCapabilities=undefined;
 window.dispatchEvent(new Event('mascot-motion-state'));
 const canvas=stage.querySelector('canvas');
 if(canvas)canvas.hidden=true;
}
function syncName(id){
 const name=displayNameFor(id);
 badge.textContent=placeholder.textContent=name;
 poster.alt=name+'の静止画';
 stage.setAttribute('aria-label',name+'の表示');
}
async function showAvatar(id){
 const p=profiles[id],token=++serial;
 detach();syncName(id);
 selection.value=id;
 mode='loading';poster.hidden=true;
 showPoster(p,id,token);
 const fullButton=$('fullView');
 fullButton.title='モデルの全身を表示';
 fullButton.setAttribute('aria-label','全身');
 try{
   enginePromise??=boot();
   const engine=await enginePromise;
   if(token!==serial)return;
   if(engine.lost){mode='poster';describe();return;}
   const model=await load(engine,id,p);
   if(token!==serial||engine.lost)return;
   active=model;currentEngine=engine;engine.scene.add(model.container);setCamera(engine,model,view,true);
   engine.r.domElement.hidden=false;poster.hidden=true;placeholder.hidden=true;
   window.voxelMotion=(action,strength,options)=>{if(active===model)model.motion.play(action,strength,options);};
   window.voxelMotionCapabilities=model.motion.capabilities;
   window.dispatchEvent(new Event('mascot-motion-state'));
   mode='3d';describe();
 }catch(e){
   if(token!==serial)return;
   console.warn('Avatar 3D is unavailable',e);
   mode='poster';describe();
 }
}
for(const button of cameraButtons)button.addEventListener('click',()=>{
 const next=button.dataset.view;
 if(!savePreset(storage,next))return;
 view=next;syncCameraControls();
 if(active&&currentEngine){setCamera(currentEngine,active,view,true);return;}
 const id=selectedAvatar();
 showPoster(profiles[id],id,serial);
});
syncCameraControls();
selection.addEventListener('change',()=>selectAvatar(selection.value));
listenAvatar(showAvatar);
listenAvatarName(id=>{if(id===selectedAvatar())syncName(id)});
void showAvatar(selectedAvatar());
