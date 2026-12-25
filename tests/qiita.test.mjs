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

const mixedSearchRows=()=>{
 const relevant=(id,title,body='PHP LaravelではキューとDB接続を設定する。')=>({title,url:`https://qiita.com/dev/items/${id}`,tags:[{name:'PHP'},{name:'Laravel'}],body});
 const irrelevant=Array.from({length:7},(_,i)=>({title:'AWSの話 '+i,body:'PHP Laravelはこの記事の対象ではない。',tags:[{name:'AWS'}],url:`https://qiita.com/irrelevant/items/99${i}`}));
 return [
  relevant('110','PHP Laravelでキューを使う'),
  ...irrelevant,
  {title:'PHPの話',body:'Laravelはこの記事の対象ではない。',tags:[{name:'PHP'}],url:'https://qiita.com/dev/items/d00'},
  relevant('111','LaravelのDB設定','はじめに。'.repeat(150)+'PHP LaravelのDB接続を調整する方法。'.repeat(12)),
  {...relevant('110','別の著者名に見える同じ記事'),url:'https://qiita.com/renamed/items/110/?utm_source=test'},
  ...irrelevant.slice(1,5),
  relevant('112','LaravelでPHPの認証を試す'),
  {...relevant('113','非公開項目'),private:true},
  {...relevant('114','別ドメイン'),url:'https://example.test/dev/items/114'},
 ];
};
test('旧8件では1記事、新しい候補上限なら関連する別記事を1回のGETで3件',async()=>{
 const rows=mixedSearchRows();
 const old=await searchQiita('PHP Laravel',{fetchImpl:async()=>json(rows.slice(0,8))});
 assert.equal(old.length,1);
 let requests=0;
 const result=await searchQiita('PHP Laravel',{fetchImpl:async(url,opts)=>{
   requests++;assert.equal(url.searchParams.get('per_page'),'24');assert.equal(url.searchParams.get('query'),'PHP Laravel');
   assert.equal(opts.credentials,'omit');return json(rows);
 }});
 assert.equal(requests,1);
 assert.deepEqual(result.map(x=>x.url).sort(),['110','111','112'].map(id=>'https://qiita.com/dev/items/'+id));
 assert.match(result.find(x=>x.url.endsWith('/111')).summary,/PHP LaravelのDB接続/);
});
test('同じ記事の別URLと無関係な件数の水増しを避ける',async()=>{
 const data=[
  {title:'LaravelのPHP設定',body:'PHP Laravelの設定を説明。',url:'https://qiita.com/dev/items/110/'},
  {title:'LaravelのPHP設定',body:'PHP Laravelの設定を説明。',url:'https://qiita.com/othername/items/110?share=true'},
  {title:'PHPの型',body:'Laravelにも言及。PHPの型を解説。',tags:[{name:'PHP'}],url:'https://qiita.com/dev/items/111'},
  {title:'LaravelとGo',body:'Go用の実装を解説。',tags:[{name:'Laravel'}],url:'https://qiita.com/dev/items/112'},
 ];
 const result=await searchQiita('PHP Laravel',{fetchImpl:async()=>json(data)});
 assert.equal(result.length,1);
 assert.equal(result[0].url,'https://qiita.com/dev/items/110');
});
test('記事が3件ある場合は回答生成が終わる前に検索結果を渡す',async()=>{
 let resume, got;
 const gate=new Promise(r=>{resume=r}), announced=new Promise(r=>{got=r});
 const graph=makeQiitaGraph({fetchImpl:async()=>json(mixedSearchRows()),onSources:got,
    summarize:async()=>{await gate;return '答えです';}});
 const pending=graph.invoke({query:'PHP Laravel',question:'PHP Laravel',sources:[]});
 const sources=await announced;assert.equal(sources.length,3);
 resume();
 assert.equal((await pending).answer,'答えです');
});

test('同じフレームワークの記事は言語名の省略を許すが、別言語版は混ぜない',async()=>{
 const rows=[
   {title:'Laravelのページ分割',body:'Laravelでページを切り替える手順。',url:'https://qiita.com/dev/items/121'},
   {title:'PHP LaravelのWebページ',body:'PHP Laravelでページを実装します。',url:'https://qiita.com/dev/items/122'},
   {title:'Go版のLaravel',tags:[{name:'Go'}],body:'Goの実装です。',url:'https://qiita.com/dev/items/123'},
   {title:'Laravel Go 0.5で言語設定',tags:[{name:'Go'},{name:'PHP'},{name:'Laravel'}],body:'Go実装。元のPHP Laravelと比較。',url:'https://qiita.com/dev/items/124'},
 ];
 const data=await searchQiita('PHP Laravel',{fetchImpl:async()=>json(rows)});
 assert.deepEqual(data.map(r=>r.url.slice(-3)),['122','121']);
});
