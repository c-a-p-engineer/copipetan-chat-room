// Ruby's source has independent face primitive groups. Prefer original VRoid
// expressions. For older GLBs, derive only local brow/lip deltas; keep the mesh
// and existing blink, mouth, and skeletal animation intact.
const clamp=(n,lo=0,hi=1)=>Math.min(hi,Math.max(lo,n));
const normalize=name=>String(name).toLowerCase().replace(/[^a-z0-9]/g,'');
const bump=v=>{v=clamp(v);return v*v*(3-2*v);};
const aliases={
 joy:['joy','Fcl_ALL_Joy','smile','happy'],
 angry:['angry','Fcl_ALL_Angry','anger'],
 sorrow:['sorrow','Fcl_ALL_Sorrow','sad'],
 fun:['fun','Fcl_ALL_Fun'],
};
function faces(root,keys){
 const desired=keys.map(normalize), out=[];
 root.traverse(mesh=>{
   const dict=mesh.morphTargetDictionary, weights=mesh.morphTargetInfluences;
   if(!dict||!weights)return;
   for(const key of desired){
     const name=Object.keys(dict).find(n=>normalize(n)===key);
     if(name!==undefined){out.push([weights,dict[name],weights[dict[name]]??0]);break;}
   }
 });
 return out;
}
function procedural(root){
 const patches=[];
 root.traverse(mesh=>{
   if(!mesh.isMesh||!mesh.geometry?.attributes.position)return;
   const name=normalize(mesh.material?.name);
   const brow=name.includes('facebrow'), mouth=name.includes('facemouth'), skin=name.includes('face00skin');
   if(!brow&&!mouth&&!skin)return;
   mesh.geometry=mesh.geometry.clone();
   const attr=mesh.geometry.attributes.position, ix=mesh.geometry.index?.array;
   const data=[];
   for(const i of ix ? new Set(ix) : Array.from({length:attr.count},(_,i)=>i)){
     const x=attr.getX(i), y=attr.getY(i), z=attr.getZ(i), abs=Math.abs(x-.00048);
     const inner=1-clamp((abs-.020)/.051);
     let a=0,s=0,dz=0;
     if(brow){
       a=.012-.032*inner; s=-.008+.035*inner; dz=-.003;
     }else{
       // Smooth falloff avoids hard cut lines against the surrounding skin.
       const weight=bump((.032-Math.abs(y-1.507))/.022)*bump((.040-abs)/.013)
        *(skin?bump((-.048-z)/.035)*.64:1);
       const corner=bump((abs-.009)/.016);
       a=weight*((.004-.016*corner)); s=weight*(.007-.020*corner);
       if(!weight)continue;
     }
     data.push({i,y,z,a,s,dz});
   }
   if(data.length)patches.push({attr,data});
 });
 let oldA=0,oldS=0;
 return {available:patches.length>0,frame(a,s){
   if(Math.abs(a-oldA)<.0015&&Math.abs(s-oldS)<.0015)return;
   oldA=a;oldS=s;
   for(const {attr,data} of patches){
     for(const d of data){attr.setY(d.i,d.y+d.a*a+d.s*s);attr.setZ(d.i,d.z+d.dz*Math.max(a,s));}
     attr.needsUpdate=true;
   }
 }};
}
export function bindFaceExpressions(root){
 const channels=Object.fromEntries(Object.entries(aliases).map(([name,keys])=>[name,faces(root,keys)]));
 const fallback=channels.angry.length&&channels.sorrow.length?null:procedural(root);
 const completeness=channels.angry.length&&channels.sorrow.length&&channels.fun.length;
 return {completeness,faceFallback:fallback?.available===true,
 frame({joy=0,angry=0,sorrow=0,fun=0}={}){
   for(const [key,arr] of Object.entries(channels)){
     const value=key==='joy'&&!channels.fun.length?Math.max(joy,fun*.94):({joy,angry,sorrow,fun})[key];
     for(const [weights,index,base] of arr)weights[index]=clamp(base+value*(1-base));
   }
   fallback?.frame(channels.angry.length?0:angry,channels.sorrow.length?0:sorrow);
 }};
}
