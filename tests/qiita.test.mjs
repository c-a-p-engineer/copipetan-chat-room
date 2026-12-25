import test from 'node:test';
import assert from 'node:assert/strict';
import {searchPlan,searchQiita} from '../qiita-lookup.mjs';
import {makeQiitaGraph} from '../qiita-graph.mjs';
const article={title:'LangGraphの承認待ち',url:'https://qiita.com/example/items/a123',tags:[{name:'LangGraph'}],body:'# 承認待ちの実装\ninterruptで停止。'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status});
test('雑談は検索しない。技術・明示・直前参照を区別',()=>{
 assert.deepEqual(searchPlan('おはよう！'),{route:'chat'});
 assert.deepEqual(searchPlan('Python最高'),{route:'chat'});
 assert.equal(searchPlan('LangGraphで承認待ちってどう作る？').query,'LangGraph 承認待ち');
 assert.equal(searchPlan('テスト駆動開発',{force:true}).query,'テスト駆動開発');
 assert.equal(searchPlan('Qiitaで調べて LangGraph').query,'LangGraph');
 assert.equal(searchPlan('Pythonだと？',{previous:['LangGraph','承認待ち']}).query,'LangGraph 承認待ち Python');
});
test('技術質問の個人文脈は送らず、明らかな秘密情報を含む明示検索は停止',()=>{
 assert.equal(searchPlan('うちの田中さん向けの LangGraph はどう使う？').query,'LangGraph');
 assert.equal(searchPlan('LangGraph taro@example.com',{force:true}).route,'blocked');
 assert.equal(searchPlan('https://example.test/a',{force:true}).route,'blocked');
});
test('APIから関係のある公開Qiita記事だけを取得。cookie送信なし',async()=>{
 let calls=0;
 const rows=await searchQiita('LangGraph',{fetchImpl:async(url,opts)=>{
  calls++;assert.equal(url.origin,'https://qiita.com');assert.equal(url.searchParams.get('query'),'LangGraph');
  assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer');
  return json([article,{...article,url:'https://evil.test/test'},{...article,url:'https://qiita.com/x/items/aa',private:true},{...article},{title:'別の話題',url:'https://qiita.com/x/items/ab',body:'おはよう'}]);
 }});
 assert.equal(calls,1);assert.equal(rows.length,1);assert.equal(rows[0].url,article.url);
});
test('実ライブラリのworkflowで検索→根拠つき回答',async()=>{
 const steps=[];
 const graph=makeQiitaGraph({fetchImpl:async()=>json([article]),onStep:s=>steps.push(s),summarize:async(q,sources)=>{assert.equal(sources[0].url,article.url);return 'interruptで停止します。'}});
 const result=await graph.invoke({query:'LangGraph',question:'仕組みは？',sources:[]});
 assert.deepEqual(steps,['search','answer']);assert.equal(result.outcome,'answered');assert.equal(result.answer,'interruptで停止します。');
});
for(const status of [200,429,401]){
 test(`空またはHTTP ${status}では生成しない`,async()=>{
  const graph=makeQiitaGraph({fetchImpl:async()=>json([],status),summarize:()=>assert.fail('no evidence')});
  const result=await graph.invoke({query:'LangGraph',question:'仕組みは？',sources:[]});
  assert.equal(result.outcome,status===200?'empty':status===429?'rate-limit':'unavailable');
  assert.ok(result.answer);
 });
}
test('生成エラーでも出典を残す',async()=>{
 const graph=makeQiitaGraph({fetchImpl:async()=>json([article]),summarize:()=>{throw Error('model unavailable')}});
 const result=await graph.invoke({query:'LangGraph',question:'仕組みは？',sources:[]});
 assert.equal(result.outcome,'links-only');assert.equal(result.sources[0].url,article.url);
});

test('AWS単体は自動検索、OFFでは明示したときだけ検索',()=>{
 assert.equal(searchPlan('AWS').query,'AWS');
 assert.equal(searchPlan('AWS').manual,false);
 assert.equal(searchPlan('AWS',{auto:false}).route,'chat');
 assert.equal(searchPlan('AWS',{auto:false,force:true}).manual,true);
 assert.equal(searchPlan('AWSをQiitaで調べて',{auto:false}).manual,true);
 assert.equal(searchPlan('。').route,'chat');
 assert.equal(searchPlan('go').route,'chat');
});

test('カタカナの音声表記を正式名に揃える',()=>{
 assert.equal(searchPlan('キータで調べて エーダブリューエス',{auto:false}).query,'AWS');
 assert.equal(searchPlan('きーたで検索して ドッカー').query,'Docker');
 assert.equal(searchPlan('ラングチェインで何できる？').query,'LangChain');
 assert.equal(searchPlan('キータ').route,'missing');
 assert.equal(searchPlan('シープラスプラス').route,'chat');
});

test('PHP Laravelと辞書語だけの組み合わせを正規化して自動検索する',()=>{
 for(const text of ['PHP Laravel','php laravel','ＰＨＰ　ＬＡＲＡＶＥＬ！','PHP／Laravel','PHP + Laravel','PHPとLaravel','PHP and Laravel','PHP・Laravel','PHP、Laravel','PHPララベル','ピーエイチピーララヴェル']){
   assert.equal(searchPlan(text).query,'PHP Laravel',text);
 }
 assert.equal(searchPlan('Laravel').query,'Laravel');
 assert.equal(searchPlan('ＡＷＳ').query,'AWS');
 assert.equal(searchPlan('C++ / C#').query,'C++ C#');
 assert.equal(searchPlan('Laravel PHP AWS MySQL Docker').query,'Laravel PHP AWS MySQL');
 assert.equal(searchPlan('PHP/Laravel',{auto:false,force:true}).query,'PHP Laravel');
});
test('会話との区別、個人文脈除去、技術的な質問と明示検索',()=>{
 for(const text of ['PHP Laravel最高','PHPとLaravelが好き？','PHPと','担当は田中さん PHP Laravel','昨日はPHP Laravelやった','I go PHP Laravel','PHP go Laravel','朝に起こして','「PHP Laravel」','PHP Laravel taro@example.test']){
   assert.equal(searchPlan(text).route,'chat',text);
 }
 assert.equal(searchPlan('田中さん向けに PHP Laravel の違いを教えて').query,'PHP Laravel');
 assert.equal(searchPlan('How do I go from PHP to Laravel?').query,'PHP Laravel');
 assert.equal(searchPlan('PHP Laravel',{auto:false}).route,'chat');
 assert.equal(searchPlan('Qiitaで調べて PHP Laravel',{auto:false}).query,'PHP Laravel');
 assert.equal(searchPlan('PHP Laravel taro@example.test',{force:true}).route,'blocked');
});
