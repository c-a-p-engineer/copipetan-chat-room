import {Annotation, StateGraph, START, END} from '@langchain/langgraph/web';
import {tool} from '@langchain/core/tools';
import {z} from 'zod';
import {searchQiita} from './qiita-lookup.mjs';

const State=Annotation.Root({
  query:Annotation(),
  question:Annotation(),
  sources:Annotation(),
  answer:Annotation(),
  outcome:Annotation(),
});

export function makeQiitaGraph({fetchImpl,summarize,onStep=()=>{},onSources=()=>{}}){
  const qiita=tool(async({query})=>JSON.stringify(await searchQiita(query,{fetchImpl})),{
    name:'search_qiita',description:'Search public Qiita articles by technical keywords.',
    schema:z.object({query:z.string().min(1).max(100)}),
  });
  return new StateGraph(State)
    .addNode('search',async({query})=>{
      onStep('search');
      try{
        const sources=JSON.parse(await qiita.invoke({query}));
        onSources(sources);
        return {sources,outcome:sources.length?'found':'empty'};
      }catch(error){return {sources:[],outcome:error?.message==='rate-limit'?'rate-limit':'unavailable'}}
    })
    .addNode('summarize',async({question,query,sources})=>{
      onStep('answer');
      try{
        const answer=(await summarize(question,sources,query))?.replace(/https?:\/\/[^\s<>()]+/gi,'').trim();
        if(!answer?.trim())throw Error('empty answer');
        return {answer,outcome:'answered'};
      }catch{return {answer:'関連記事は見つかりましたが、回答を生成できませんでした。下のリンクから記事を確認できます。',outcome:'links-only'}}
    })
    .addNode('no_sources',({outcome})=>({answer:outcome==='empty'
      ?'Qiitaでは関連する記事が見つかりませんでした。技術名を変えて、もう一度調べてみてください。'
      :outcome==='rate-limit'?'Qiitaの検索上限に達しました。時間をおいて再試行してください。'
      :'Qiitaにつながりませんでした。時間をおいてもう一度試してください。'}))
    .addEdge(START,'search')
    .addConditionalEdges('search',s=>s.outcome==='found'?'summarize':'no_sources',['summarize','no_sources'])
    .addEdge('summarize',END).addEdge('no_sources',END).compile();
}
