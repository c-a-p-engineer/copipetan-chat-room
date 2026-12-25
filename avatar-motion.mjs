import {bindFaceExpressions} from './face-rig.mjs?v=1';
import {bindFaceWave} from './greeting-wave.mjs?v=2';
import {bindMascot,poseFor} from './mascot-motion.mjs?v=11';

const norm=name=>String(name).toLowerCase().replace(/[^a-z0-9]/g,'');
const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
function findNamed(root,names){
 const keys=new Set(names.map(norm));
 let result=null;
 root.traverse(object=>{if(!result&&keys.has(norm(object.name)))result=object;});
 return result;
}
function channels(root,aliases){
 const keys=new Set(aliases.map(norm)), result=[];
 root.traverse(mesh=>{
  if(!mesh.morphTargetDictionary||!mesh.morphTargetInfluences)return;
  const hit=Object.keys(mesh.morphTargetDictionary).find(name=>keys.has(norm(name)));
  if(hit!==undefined){const i=mesh.morphTargetDictionary[hit];result.push([mesh.morphTargetInfluences,i,mesh.morphTargetInfluences[i]??0]);}
 });
 return result;
}
function setChannels(c,level){for(const [weights,i,base] of c)weights[i]=clamp(base+level*(1-base));}

export function bindAvatar(T,glb,container,kind){
 const root=glb.scene;
 if(kind==='round')return bindMascot(T,root);

 const human=kind==='human';
 // Lower a T-shaped public rest pose on the actual upper-arm bones. Use
 // its world horizontal sign and convert the swing axis into each bone.
 if(human)for(const side of ['L','R']){
  const upper=findNamed(root,['J_Bip_'+side+'_UpperArm',side==='L'?'LeftUpperArm':'RightUpperArm']);
  const lower=findNamed(root,['J_Bip_'+side+'_LowerArm',side==='L'?'LeftLowerArm':'RightLowerArm']);
  if(!upper?.isBone||!lower?.isBone)continue;
  const d=lower.getWorldPosition(new T.Vector3()).sub(upper.getWorldPosition(new T.Vector3()));
  if(d.lengthSq()<1e-7||Math.abs(d.x)<.01)continue;
  const current=Math.atan2(d.y,Math.hypot(d.x,d.z));
  const lowerBy=clamp(current+.74,0,.82);
  const world=new T.Vector3(0,0,d.x<0?-1:1);
  const local=world.applyQuaternion(upper.getWorldQuaternion(new T.Quaternion()).invert()).normalize();
  upper.quaternion.multiply(new T.Quaternion().setFromAxisAngle(local,-lowerBy));
  upper.updateWorldMatrix(false,true);
 }
 const head=human?findNamed(root,['J_Bip_C_Head','Head','head']):findNamed(root,['Head']);
 const jaw=human?null:findNamed(root,['Jaw']);
 const arm=human?findNamed(root,['J_Bip_R_UpperArm','RightUpperArm']):findNamed(root,['Shoulder_R']);
 const fore=human?findNamed(root,['J_Bip_R_LowerArm','RightLowerArm']):null;
 const foreRest=fore?.quaternion.clone(),armRest=arm?.quaternion.clone();
 const otherArm=human?findNamed(root,['J_Bip_L_UpperArm','LeftUpperArm']):findNamed(root,['Shoulder_L']);
 const otherFore=human?findNamed(root,['J_Bip_L_LowerArm','LeftLowerArm']):null;
 const otherArmRest=otherArm?.quaternion.clone(),otherForeRest=otherFore?.quaternion.clone();
 const legs=['R','L'].map(side=>({
   hip:findNamed(root,human?['J_Bip_'+side+'_UpperLeg']:['Hip_'+side]),
   knee:findNamed(root,human?['J_Bip_'+side+'_LowerLeg']:['Knee_'+side]),
 })).map(({hip,knee})=>({hip,knee,hipRest:hip?.quaternion.clone(),kneeRest:knee?.quaternion.clone()}));
 const bodyRest=container.position.clone(),rotationRest=container.rotation.clone();
 const headRest=head?.quaternion.clone(),jawRest=jaw?.quaternion.clone();
 const rigMouth=channels(root,['aa','A','vrc.v_aa','mouthOpen','Mouth_A','Fcl_MTH_A']);
 const expression=human?bindFaceExpressions(root):null;
 const faceWave=human?bindFaceWave(T,{arm,fore,head,
   wrist:findNamed(root,['J_Bip_R_Hand','RightHand']),
   finger:findNamed(root,['J_Bip_R_Middle3_end','RightMiddleTip','J_Bip_R_Middle1']),
   index:findNamed(root,['J_Bip_R_Index1','RightIndex1']),little:findNamed(root,['J_Bip_R_Little1','RightLittle1']),
   leftEye:findNamed(root,['J_Adj_L_FaceEye','LeftEye']),
   rightEye:findNamed(root,['J_Adj_R_FaceEye','RightEye']),
 }):null;
 const blinkAll=channels(root,['blink','eyeBlink']);
 const blinkLeft=channels(root,['blinkLeft','eyeBlinkLeft','Fcl_EYE_Close_L']);
 const blinkRight=channels(root,['blinkRight','eyeBlinkRight','Fcl_EYE_Close_R']);
 const visors=new Map();
 if(!human)for(const signal of [findNamed(root,['Visor']),jaw]){
  signal?.traverse(o=>{
   for(const m of (Array.isArray(o.material)?o.material:[o.material])){
    if(m?.emissive&&m.emissive.getHex()!==0)visors.set(m,m.emissiveIntensity);
   }
  });
 }
 root.updateWorldMatrix(true,true);
 const quat=new T.Quaternion(),axisX=new T.Vector3(1,0,0),axisZ=new T.Vector3(0,0,1);
 function localWorldAxis(bone){
  if(!bone)return axisZ;
  const x=bone.getWorldPosition(new T.Vector3()).x-root.getWorldPosition(new T.Vector3()).x;
  return new T.Vector3(0,0,x<0?-1:1).applyQuaternion(bone.getWorldQuaternion(new T.Quaternion()).invert()).normalize();
 }
 const armAxis=localWorldAxis(arm),foreAxis=localWorldAxis(fore),otherArmAxis=localWorldAxis(otherArm),otherForeAxis=localWorldAxis(otherFore);
 const reduce=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
 let mouth=0,start=-10000,mode='nod',last=0,gain=1,holdFace=false;
 const clips=glb.animations??[];
 const mixer=clips.length?new T.AnimationMixer(root):null;
 const idle=clips.find(c=>/idle|breath/.test(norm(c.name)));
 if(mixer&&idle)mixer.clipAction(idle).play();
 let lastAction=null,usingWaveClip=false;
 const blinkPeriod=4570;
 return {
  capabilities:human?(expression?.completeness?'ルビィ：喜怒哀楽の表情モーフ・腕と手首・口パク。':'ルビィ：既存表情と眉・口元の補助変形。')+' 手は顔の横へ。'
    :'グリット：肩・脚・首・顎、発光。顔の表情モーフなし。',
  play(g,strength=1,{hold=false}={}){
   faceWave?.reset();mode=g;holdFace=hold;start=performance.now();gain=clamp(Number.isFinite(strength)?strength:1,0,1.3);
   const clip=clips.find(c=>norm(c.name)===norm(g));
   if(!mixer||!clip){usingWaveClip=false;return;}
   lastAction?.fadeOut(.18);
   lastAction=mixer.clipAction(clip).reset().setLoop(T.LoopOnce,1).fadeIn(.14).play();
   usingWaveClip=g==='wave'&&!faceWave;
  },
  frame(now,level,speaking){
   const dt=clamp(now-last,0,60);last=now;
   mouth+=(clamp(level)-mouth)*(1-Math.exp(-dt/(level>mouth?39:98)));
   mixer?.update(dt/1000);
   const elapsed=(now-start)/1000,p=poseFor(mode,elapsed),m=(reduce ? .3 : 1)*gain;
   const breath=reduce?0:Math.sin(now*.0015)*.004;
   container.position.x=bodyRest.x+p.shift*(human ? .75 : 1)*m;
   container.position.y=bodyRest.y+(human ? .18 : .30)*p.hop*m;
   container.rotation.y=rotationRest.y+p.turn*m;
   container.rotation.z=rotationRest.z+(mode==='dance' ? .40 : head?.isBone ? 0 : .28)*p.roll*m;
   if(head&&headRest&&(head.isBone||!human)){
    head.quaternion.copy(headRest)
      .multiply(quat.setFromAxisAngle(axisX,(breath+.62*p.nod)*m))
      .multiply(quat.setFromAxisAngle(axisZ,-p.roll*.55*m));
   }else container.rotation.x=rotationRest.x+p.nod*.42*m;
   const waving=mode==='wave'&&faceWave?.frame(elapsed,m);
   if(!waving&&arm&&armRest&&(!usingWaveClip||elapsed>2))arm.quaternion.copy(armRest).multiply(quat.setFromAxisAngle(armAxis,p.wave*(human ? .32 : .20)*m));
   if(!waving&&fore&&foreRest&&(!usingWaveClip||elapsed>2))fore.quaternion.copy(foreRest).multiply(quat.setFromAxisAngle(foreAxis,.10*p.wave*Math.sin(elapsed*13)*m));
   if(otherArm&&otherArmRest)otherArm.quaternion.copy(otherArmRest).multiply(quat.setFromAxisAngle(otherArmAxis,p.otherArm*(human ? .34 : .22)*m));
   if(otherFore&&otherForeRest)otherFore.quaternion.copy(otherForeRest).multiply(quat.setFromAxisAngle(otherForeAxis,.13*p.otherArm*m));
   for(const [i,{hip,knee,hipRest,kneeRest}] of legs.entries()){
    if(hip&&hipRest)hip.quaternion.copy(hipRest).multiply(quat.setFromAxisAngle(axisX,p.steps*(i===0?1:-1)*m));
    if(knee&&kneeRest)knee.quaternion.copy(kneeRest).multiply(quat.setFromAxisAngle(axisX,p.knee*(i===0 ? .94 : .76)*m));
   }
   if(jaw&&jawRest)jaw.quaternion.copy(jawRest).multiply(quat.setFromAxisAngle(axisX,(speaking?mouth:0)*.082));
   setChannels(rigMouth,speaking?mouth*.92:0);
   const facialDuration=holdFace?3.55:mode==='happy'?1.65:2.0;
   const envelope=clamp(elapsed/.18)*clamp((facialDuration-elapsed)/.40);
   const channel=clamp(envelope*gain*(holdFace?1.20:.88));
   const joy=mode==='happy'?channel:mode==='dance'?clamp(p.smile*gain):0;
   const fun=mode==='fun'?channel:0;
   const angry=mode==='firm'?channel:0;
   const sorrow=mode==='soft'?channel:0;
   const surprise=mode==='surprise'?clamp((p.eye-1)*4):0;
   expression?.frame({joy,angry,sorrow,fun});
   // A small head tilt also conveys delight on rigid models without morphs.
   if(joy>0&&head&&headRest&&(head.isBone||!human))head.quaternion.multiply(quat.setFromAxisAngle(axisZ,-joy*.092*m));
   const blink=Math.max(angry*.26,sorrow*(expression?.completeness ? .10 : .30),joy*.05,fun*(expression?.completeness ? .06 : .40),Math.max(0,1-Math.abs((now%blinkPeriod)-3880)/110));
   if(blinkAll.length)setChannels(blinkAll,blink);
   else{setChannels(blinkLeft,blink);setChannels(blinkRight,blink);}
   for(const [material,baseline] of visors)material.emissiveIntensity=baseline*(1+(speaking?mouth*.70:0)+joy*.52+fun*.42+surprise*.43-sorrow*.24+angry*.28);
  }
 };
}
