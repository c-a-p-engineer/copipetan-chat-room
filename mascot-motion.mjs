// Lightweight, time-based choreography for the C++ mascot rig.
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const ease=(v)=>{v=clamp(v);return v*v*(3-2*v)};
const rest=()=>({wave:0,otherArm:0,nod:0,roll:0,hop:0,eye:1,wide:1,shift:0,turn:0,steps:0,knee:0,smile:0});
export function poseFor(g,t){
 const duration={wave:2.55,happy:1.25,fun:1.75,firm:1.3,tilt:1.55,soft:1.85,nod:.82,think:2,surprise:1.25,dance:4.4}[g]??0;
 const p=rest();
 if(t<0||t>=duration)return p;
 const w=ease(t/.27)*ease((duration-t)/.38);
 if(g==='wave'){p.wave=w*(1.92+.32*Math.sin(18*t));p.roll=-.085*w;p.eye=1-.16*w;}
 if(g==='happy'){p.hop=.18*w*Math.abs(Math.sin(7*t));p.eye=1-.50*w;p.wide=1+.12*w;p.smile=.84*w;p.otherArm=.45*w;}
 if(g==='fun'){p.roll=.14*w*Math.sin(11*t);p.hop=.15*w*Math.abs(Math.sin(11*t));p.smile=.65*w;p.otherArm=.42*w;}
 if(g==='firm'){p.nod=.18*w;p.roll=-.035*w;p.eye=1-.33*w;p.wide=.91;}
 if(g==='tilt'||g==='think'){p.roll=(g==='think'?.051:.13)*w;p.eye=1-.12*w;p.wide=1+.10*w;}
 if(g==='soft'){p.nod=.17*w;p.roll=.045*w;p.eye=1-.29*w;}
 if(g==='surprise'){p.nod=-.17*w;p.hop=.045*w;p.eye=1+.14*w;p.wide=1+.10*w;}
 if(g==='nod'){p.nod=.12*w*Math.sin(11*t);}
 // Deliberate side-to-side dance: different arm heights,
 // shallow steps, one small two-foot hop and a clean blend to the idle pose.
 if(g==='dance'){
   const beat=2*Math.PI*t/.68, swing=Math.sin(beat*.5), back=Math.cos(beat*.5);
   p.wave=w*(.70+.48*swing);p.otherArm=w*(.70-.48*swing);
   p.roll=.12*w*swing;p.nod=.065*w*Math.sin(beat);
   p.shift=.17*w*swing;p.turn=.20*w*back;
   p.hop=w*(.12*Math.abs(Math.sin(beat))+.15*Math.exp(-((t-2.72)**2)/.032));
   p.steps=.14*w*swing;p.knee=.14*w*Math.abs(Math.sin(beat));
   p.eye=1-.18*w;p.smile=.82*w;
 }
 return p;
}
export function bindMascot(T,root){
 const match=(rule)=>{const list=[];root.traverse(o=>{if(o.isMesh&&rule.test(o.name))list.push(o)});return list};
 const middle=(list)=>{const b=new T.Box3();for(const mesh of list)b.expandByObject(mesh);return b.getCenter(new T.Vector3());};
 function pivot(parts,point){if(!parts.length)return null;const p=new T.Group();p.position.copy(root.worldToLocal(point.clone()));root.add(p);for(const o of parts)p.attach(o);return p;}
 const eyes=['Left','Right'].map(side=>{const a=match(new RegExp('^'+side+'_(Led_Eye|Eye_Glint)'));return a.length?pivot(a,middle(a)):null});
 const smile=match(/^Smile_Display(?:$|[_.])/)[0];
 const core=match(/^Pulse_Core(?:$|[_.])/)[0];
 const coreBase=core?.scale.clone();
 const flipper=side=>{
  const shoulder=match(new RegExp('^'+side+'_Shoulder_Hinge(?:$|[_.])'));
  const parts=match(new RegExp('^'+side+'_Flipper(?:_Tip)?(?:$|[_.])'));
  return parts.length?pivot(parts,middle(shoulder.length?shoulder:parts)):null;
 };
 const arm=flipper('Right'), otherArm=flipper('Left');
 let speakingMouth;
 if(smile){
   const center=root.worldToLocal(middle([smile]));
   speakingMouth=new T.Mesh(new T.SphereGeometry(.086,24,16),new T.MeshStandardMaterial({color:0xff93ae,roughness:.48,emissive:0x54172c,emissiveIntensity:.75}));
   speakingMouth.name='Visor_Speaking_Mouth';speakingMouth.position.copy(center);speakingMouth.position.z+=.012;speakingMouth.visible=false;root.add(speakingMouth);
 }
 const restPosition=root.position.clone(), restRotation=root.rotation.clone();
 const reduce=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
 let start=-10000,mode='nod',mouth=0,last=0,gain=1,holdFace=false;
 return {
  capabilities:'ロボ：左右フリッパー・胴体・LED目。顔のモーフと脚の関節なし。',
  play(g,strength=1,{hold=false}={}){mode=g;holdFace=hold;start=performance.now();gain=clamp(Number.isFinite(strength)?strength:1,0,1.3);},
  frame(now,level,speaking){
   const dt=Math.min(60,Math.max(0,now-last));last=now;
   mouth+=(clamp(level)-mouth)*(1-Math.exp(-dt/(level>mouth?38:90)));
   const elapsed=(now-start)/1000;
   const p=poseFor(mode,holdFace&&['happy','firm','soft','fun'].includes(mode)&&elapsed>.55&&elapsed<3.15?.55:elapsed), m=(reduce ? .30:1)*gain;
   root.rotation.x=restRotation.x+p.nod*m;root.rotation.z=restRotation.z+p.roll*m;root.rotation.y=restRotation.y+p.turn*m;
   root.position.x=restPosition.x+p.shift*m;root.position.y=restPosition.y+p.hop*m;
   if(arm)arm.rotation.z=p.wave*m;
   if(otherArm)otherArm.rotation.z=-p.otherArm*m;
   const blink=Math.max(0,1-Math.abs((now%4570)-3880)/115);
   for(const eye of eyes)if(eye){eye.scale.y=Math.max(.09,p.eye*(1-.88*blink));eye.scale.x=p.wide;}
   if(smile&&speakingMouth){const open=speaking&&mouth>.065;smile.visible=!open;speakingMouth.visible=open;if(open)speakingMouth.scale.set(1-mouth*.18,.20+mouth*.72,.17);}
   if(core&&coreBase)core.scale.copy(coreBase).multiplyScalar(1+(speaking?mouth*.12:.028*Math.sin(now*.004)));
  }
 };
}
