// Two-bone wave IK points the actual wrist toward an eye-relative target and
// swings the palm about wrist direction. Purely local and proportional to the rig.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
export function bindFaceWave(T,{arm,fore,wrist,finger,index,little,leftEye,rightEye,head}){
 if(!arm?.isBone||!fore?.isBone||!wrist?.isBone||!finger||!head||!leftEye||!rightEye)return null;
 const rests=[arm,fore,wrist].map(x=>x.quaternion.clone());
 let active=false;
 function reset(){
   if(!active)return;
   [arm,fore,wrist].forEach((b,i)=>b.quaternion.copy(rests[i]));
   arm.updateWorldMatrix(true,true);
   active=false;
 }
 function aim(bone,child,target,weight){
   bone.updateWorldMatrix(true,true);
   const origin=bone.getWorldPosition(new T.Vector3());
   const from=child.getWorldPosition(new T.Vector3()).sub(origin).normalize();
   const to=target.clone().sub(origin).normalize();
   const q=new T.Quaternion().setFromUnitVectors(from,to).multiply(bone.getWorldQuaternion(new T.Quaternion()));
   const local=bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q);
   bone.quaternion.slerp(local,weight);
   bone.updateWorldMatrix(false,true);
 }
 return {reset,frame(t,strength){
   if(t<=0||t>=2.55){reset();return false;}
   [arm,fore,wrist].forEach((b,i)=>b.quaternion.copy(rests[i]));
   arm.updateWorldMatrix(true,true);
   active=true;
   const L=leftEye.getWorldPosition(new T.Vector3()), R=rightEye.getWorldPosition(new T.Vector3());
   const eye=L.clone().add(R).multiplyScalar(.5), width=L.distanceTo(R);
   if(width<.01)return false;
   const shoulder=arm.getWorldPosition(new T.Vector3()), oldElbow=fore.getWorldPosition(new T.Vector3()), oldWrist=wrist.getWorldPosition(new T.Vector3());
   const side=Math.sign(shoulder.x-eye.x)||-1, upper=shoulder.distanceTo(oldElbow), lower=oldElbow.distanceTo(oldWrist);
   const phase=13*t, wave=Math.sin(phase);
   const goal=eye.clone().add(new T.Vector3(side*width*(3.64+.11*wave),-width*.50,width*.94));
   const delta=goal.clone().sub(shoulder), dir=delta.clone().normalize(), d=clamp(delta.length(),Math.abs(upper-lower)+1e-4,upper+lower-1e-4);
   const guide=new T.Vector3(side,-.30,-.46);guide.addScaledVector(dir,-guide.dot(dir)).normalize();
   const along=(upper*upper-lower*lower+d*d)/(2*d);
   const up=Math.sqrt(Math.max(0,upper*upper-along*along));
   const elbow=shoulder.clone().addScaledVector(dir,along).addScaledVector(guide,up);
   const amount=ease(t/.31)*ease((2.55-t)/.40)*clamp(strength+.13,0,1);
   aim(arm,fore,elbow,amount);aim(fore,wrist,goal,amount);
   const palm=wrist.getWorldPosition(new T.Vector3()).add(new T.Vector3(side*(.17+.59*wave),.94,.12));
   aim(wrist,finger,palm,amount);
   if(index&&little){
     const center=wrist.getWorldPosition(new T.Vector3());
     const long=finger.getWorldPosition(new T.Vector3()).sub(center).normalize();
     const across=little.getWorldPosition(new T.Vector3()).sub(index.getWorldPosition(new T.Vector3()));
     const normal=new T.Vector3().crossVectors(across,long).normalize();
     const cameraFacing=new T.Vector3(0,0,1);cameraFacing.addScaledVector(long,-cameraFacing.dot(long)).normalize();
     if(normal.dot(cameraFacing)<0)normal.negate();
     const twist=Math.atan2(long.dot(normal.clone().cross(cameraFacing)),normal.dot(cameraFacing));
     const q=new T.Quaternion().setFromAxisAngle(long,twist*amount).multiply(wrist.getWorldQuaternion(new T.Quaternion()));
     wrist.quaternion.copy(wrist.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));
     wrist.updateWorldMatrix(false,true);
   }
   return true;
 }};
}
