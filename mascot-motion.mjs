// Lightweight, time-based choreography for the C++ mascot rig.
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const ease=(v)=>{v=clamp(v);return v*v*(3-2*v)};
export function poseFor(g,t){
 const duration={wave:1.55,happy:1.05,tilt:1.55,soft:1.85,nod:0.82,think:2.0,surprise:1.25}[g]??.8;
 if(t<0||t>=duration)return {wave:0,nod:0,roll:0,hop:0,eye:1,wide:1};
 const w=ease(t/.26)*ease((duration-t)/.29);
 const p={wave:0,nod:0,roll:0,hop:0,eye:1,wide:1};
 if(g==='wave'){p.wave=w*(1.92+.32*Math.sin(18*t));p.roll=-.085*w;p.eye=1-.16*w;}
 if(g==='happy'){p.hop=.15*w*Math.abs(Math.sin(7*t));p.eye=1-.50*w;p.wide=1+.12*w;}
 if(g==='tilt'||g==='think'){p.roll=(g==='think'?.051:.13)*w;p.eye=1-.12*w;p.wide=1+.10*w;}
 if(g==='soft'){p.nod=.17*w;p.roll=.045*w;p.eye=1-.29*w;}
 if(g==='surprise'){p.nod=-.17*w;p.hop=.045*w;p.eye=1+.14*w;p.wide=1+.10*w;}
 if(g==='nod'){p.nod=.12*w*Math.sin(11*t);}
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
 const shoulder=match(/^Right_Shoulder_Hinge(?:$|[_.])/);
 const armParts=match(/^Right_Flipper(?:$|[_.])/);
 const arm=armParts.length?pivot(armParts,middle(shoulder.length?shoulder:armParts)):null;
 let speakingMouth;
 if(smile){
   const center=root.worldToLocal(middle([smile]));
   speakingMouth=new T.Mesh(new T.SphereGeometry(.086,24,16),new T.MeshStandardMaterial({color:0xff93ae,roughness:.48,emissive:0x54172c,emissiveIntensity:.75}));
   speakingMouth.name='Visor_Speaking_Mouth';speakingMouth.position.copy(center);speakingMouth.position.z+=.012;speakingMouth.visible=false;root.add(speakingMouth);
 }
 const restY=root.position.y;
 const reduce=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
 let start=-10000,mode='nod',mouth=0,last=0;
 return {
  play(g){mode=g;start=performance.now();},
  frame(now,level,speaking){
   const dt=Math.min(60,Math.max(0,now-last));last=now;
   mouth+=(clamp(level)-mouth)*(1-Math.exp(-dt/(level>mouth?38:90)));
   const p=poseFor(mode,(now-start)/1000), m=reduce ? .30:1;
   root.rotation.x=p.nod*m;root.rotation.z=p.roll*m;root.position.y=restY+p.hop*m;
   if(arm)arm.rotation.z=p.wave*(reduce ? .60:1);
   const blink=Math.max(0,1-Math.abs((now%4570)-3880)/115);
   for(const eye of eyes)if(eye){eye.scale.y=Math.max(.09,p.eye*(1-.88*blink));eye.scale.x=p.wide;}
   if(smile&&speakingMouth){const open=speaking&&mouth>.065;smile.visible=!open;speakingMouth.visible=open;if(open)speakingMouth.scale.set(1-mouth*.18,.20+mouth*.72,.17);}
   if(core&&coreBase)core.scale.copy(coreBase).multiplyScalar(1+(speaking?mouth*.12:.028*Math.sin(now*.004)));
  }
 };
}