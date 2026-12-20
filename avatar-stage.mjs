import {profiles,selectedAvatar,selectAvatar,listenAvatar} from './avatars.mjs?v=6';
import {bindAvatar} from './avatar-motion.mjs?v=6';

const $=id=>document.getElementById(id);
const stage=$('stage'), status=$('stageStatus'), badge=$('avatarLabel'), poster=$('poster');
const placeholder=$('avatarPlaceholder'), selection=$('avatar'), wave=$('wave');
let serial=0,active,enginePromise;
const resources=new Map();

function showPoster(profile,token){
 poster.hidden=true;
 placeholder.hidden=false;
 const picture=new Image();
 picture.onload=()=>{
   if(token!==serial||active)return;
   poster.src=picture.src;poster.alt=profile.label+'の静止画';
   placeholder.hidden=true;poster.hidden=false;
 };
 picture.onerror=()=>{
   if(token!==serial||active)return;
   placeholder.textContent=profile.label+'の画像を表示できません';
 };
 placeholder.textContent=profile.label;
 picture.src=profile.poster;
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
 const engine={T,r,scene,cam,controls,loader:new GLTFLoader(),lost:false,lastAspect:0};
 function resize(){
   const {width,height}=stage.getBoundingClientRect();if(width<=0||height<=0)return;
   const previous=cam.aspect;
   cam.aspect=width/height;r.setSize(width,height,false);
   if(active&&active.kind!=='round'&&Math.abs(previous-cam.aspect)>.28)setCamera(engine,active,false);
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
function cameraDistance(T,cam,bounds,kind){
 const size=bounds.getSize(new T.Vector3()), factor=kind==='human' ? .64:.79;
 const f=Math.tan(T.MathUtils.degToRad(cam.fov*.5));
 const portraitH=size.y*factor, portraitW=Math.min(size.x,size.y*(kind==='human' ? .52:.85));
 return (Math.max(portraitH*.5/f,portraitW*.5/(f*Math.max(.35,cam.aspect)))+.13*size.z)*1.08;
}
function setCamera(engine,asset,reset){
 const {T,cam,controls}=engine;
 if(asset.kind==='round'){
  cam.position.set(3.1,2.35,5.9);controls.target.set(0,1.36,0);
  cam.near=.05;cam.far=100;controls.minDistance=3.4;controls.maxDistance=11;
 }else{
  const size=asset.bounds.getSize(new T.Vector3());
  const center=asset.bounds.getCenter(new T.Vector3());
  center.y=asset.bounds.min.y+size.y*(asset.kind==='human' ? .71:.66);
  const defaultDirection=new T.Vector3(asset.kind==='human' ? .10:.34,.08,1).normalize();
  const dir=reset?defaultDirection:cam.position.clone().sub(controls.target).normalize();
  const d=cameraDistance(T,cam,asset.bounds,asset.kind);
  cam.position.copy(center).addScaledVector(dir,d);
  controls.target.copy(center);
  cam.near=Math.max(.001,size.y*.012);cam.far=Math.max(30,size.y*25);
  controls.minDistance=d*.61;controls.maxDistance=d*2.7;
 }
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
   return {container,bounds,motion,kind:profile.kind};
 }).catch(e=>{resources.delete(id);throw e});
 resources.set(id,pending);return pending;
}
function detach(){
 if(active){active.container.removeFromParent();active=null;}
 window.voxelMotion=undefined;
 const canvas=stage.querySelector('canvas');
 if(canvas)canvas.hidden=true;
}
async function showAvatar(id){
 const p=profiles[id],token=++serial;
 detach(); badge.textContent=p.label;stage.setAttribute('aria-label',p.label+'の表示');
 selection.value=id;
 wave.textContent='手を振る';
 showPoster(p,token);
 status.textContent='3Dを読み込み中';
 try{
   enginePromise??=boot();
   const engine=await enginePromise;
   if(token!==serial)return;
   if(engine.lost){status.textContent='静止画表示 · 3D接続の復帰待ち';return;}
   const model=await load(engine,id,p);
   if(token!==serial||engine.lost)return;
   active=model;engine.scene.add(model.container);setCamera(engine,model,true);
   engine.r.domElement.hidden=false;poster.hidden=true;placeholder.hidden=true;
   window.voxelMotion=t=>{if(active===model)model.motion.play(t);};
   status.textContent='3D · ドラッグで回転';
 }catch(e){
   if(token!==serial)return;
   console.warn('Avatar 3D is unavailable',e);
   status.textContent='静止画表示 · 3Dを利用できません';
 }
}
selection.addEventListener('change',()=>selectAvatar(selection.value));
listenAvatar(showAvatar);
void showAvatar(selectedAvatar());
