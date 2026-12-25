import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceEmotion,fromClassifier,inspectTurn,neutral} from '../avatar-emotion.mjs';
import {poseFor} from '../mascot-motion.mjs';

test('明確な会話に、挨拶・喜び・楽しさ・いたわり・真剣さを選ぶ',()=>{
 for(const [q,a] of [['こんにちは','wave'],['合格した！','happy'],['面白い！','fun'],['試験に落ちた','soft'],['腹が立つ','firm'],['びっくりした','surprise']]){
  assert.equal(inspectTurn(q,'了解').action,a);
 }
 assert.equal(inspectTurn('AWS','手順',{technical:true}).action,'none');
});
test('ダンスの話題や否定では踊らず、明示したときだけ踊る',()=>{
 for(const q of ['踊って','ダンスを見せて','dance please'])assert.equal(inspectTurn(q,'了解').action,'dance');
 for(const q of ['踊らないで','ダンスの作り方','ダンスしてはいけない','「踊って」と書いた'])assert.notEqual(inspectTurn(q,'了解')?.action,'dance');
 assert.equal(inspectTurn('何もしないで','了解').action,'none');
 assert.equal(fromClassifier('dance').action,'none');
 assert.equal(fromClassifier('wave; alert()').action,'none');
});
test('喜怒哀楽は加減とデルタを描画でき、選ばなければ維持',()=>{
 let s=neutral();
 for(const [action,key] of [['happy','joy'],['firm','anger'],['soft','sadness'],['fun','fun']]){
   const next=advanceEmotion(s,{action});
   assert.ok(next.delta[key]>0); assert.equal(next.now[key]-s[key],next.delta[key]);
   assert.ok(Object.values(next.now).every(v=>v>=0&&v<=100));s=next.now;
 }
 const same=advanceEmotion(s,{action:'none'});
 assert.deepEqual(same.now,s);assert.deepEqual(same.delta,neutral());
});
test('ダンスは左右・屈伸があり、4.4秒で待機ポーズへ戻る',()=>{
 const start=poseFor('dance',0), end=poseFor('dance',4.4);
 assert.deepEqual(start,end);assert.deepEqual(poseFor('none',.5),end);
 const poses=Array.from({length:71},(_,i)=>poseFor('dance',.42+i*.05));
 assert.ok(poses.some(p=>p.steps>.10)&&poses.some(p=>p.steps<-.10));
 assert.ok(poses.some(p=>p.wave>1)&&poses.some(p=>p.otherArm>1));
 assert.ok(poses.some(p=>p.knee>.1)&&poses.some(p=>p.smile>.7));
 assert.ok(poses.flatMap(Object.values).every(Number.isFinite));
});

test('表情を試す直接指示と日本語の変換揺れを拾う',async()=>{
 const {requestPerformance}=await import('../avatar-emotion.mjs');
 for(const [text,expected] of [['喜んでみて','happy'],['怒ってみ','firm'],['起こってみ','firm'],['起こってみて','firm'],['怒った顔を見せて','firm'],['悲しんで','soft'],['泣いて','soft'],['楽しそうに','fun'],['笑ってみて','fun'],['手を振って','wave']]){
   const result=requestPerformance(text);
   assert.equal(result?.action,expected,text);assert.equal(result.hold,true);
 }
 for(const text of ['起こって','朝7時に起こして','イベントが起こってみて分かった','怒ってみないで','怒ってる？','喜怒哀楽とは？','Qiitaで調べたい'])assert.equal(requestPerformance(text),null,text);
});
