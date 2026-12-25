import {normalizeTechnicalSpeech,technologyKeywords,isTechnicalTopicList} from './qiita-terms.mjs?v=2';
const QUESTION = /[?？]|とは|どう|教えて|知りたい|調べ|検索|違い|使い方|手順|設定|方法|できる|出来る|書き方|直し方|なに|何|どっち|エラー/;
const EXPLICIT = /^\s*(?:Qiita(?:で|から)(?:調べて|調べる|検索して|検索する|検索)[：:\s、]*|\/qiita(?:\s+|$))/i;
const FOLLOWUP = /^(?:.{0,18}(?:だと[？?]?|の場合[？?]?|だったら[？?]?)|それは[？?]?|どう書く[？?]?)$/;
const SECRET = /https?:\/\/|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:sk-|gh[opsu]_)[\w-]{8,}|(?:access[_ -]?token|api[_ -]?key|パスワード)\s*[:=：]/i;
const clean = (v, n) => String(v??'').normalize('NFKC').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
export function searchPlan(raw,{force=false,previous=[],auto=true}={}){
  const t=normalizeTechnicalSpeech(clean(raw,300)), explicit=force||/^Qiita[。！？?!]*$/i.test(t)||EXPLICIT.test(t)||/Qiita(?:で|から).{0,18}(?:検索|調べ)/i.test(t);
  if(!auto&&!explicit)return {route:'chat'};
  const input=t.replace(/^Qiita[。！？?!]*$/i,'').replace(EXPLICIT,'').replace(/\[.*?\]|\(.*?\)|「[^」]*」/g,' ');
  if(SECRET.test(t))return explicit?{route:'blocked'}:{route:'chat'};
  const words=technologyKeywords(input);
  const namedTopic=isTechnicalTopicList(input);
  // Pure preferences stay in chat instead of mistaking a question mark for a
  // request for documentation. A concrete ask (such as "違いを教えて") still routes.
  const preference=/^(.+?)[はがも\s、,]*(?:好き(?:なの|ですか)?|嫌い(?:なの|ですか)?|最高|いいね)[\s。!！?？]*$/u.exec(input);
  const social=preference&&isTechnicalTopicList(preference[1]);
  if(!explicit&&(social||!((words.length&&QUESTION.test(t))||namedTopic||(previous.length&&FOLLOWUP.test(t)))))return {route:'chat'};
  if(FOLLOWUP.test(t)&&previous.length)words.unshift(...previous.slice(0,2));
  const dedup=[...new Map(words.filter(x=>x.toLowerCase()!=='qiita').map(x=>[x.toLowerCase(),x])).values()].slice(0,4);
  // Explicit search intentionally sends the supplied terms, after dropping control characters and common query operators.
  const manual=clean(input.replace(/[^\p{L}\p{N}\s.+#_-]+/gu,' '),75);
  const query=explicit&&force&&!namedTopic?manual:(dedup.join(' ')||(explicit?manual:''));
  return query ? {route:'search',query,keywords:dedup,manual:explicit} : {route:'missing'};
}
function articleUrl(value){
  try{const url=new URL(value);return url.origin==='https://qiita.com'&&/^\/[\w-]+\/items\/[\da-f]+\/?$/i.test(url.pathname)?url.origin+url.pathname:null}catch{return null}
}
function excerpt(body){
  return String(body||'').slice(0,12000).replace(/```[\s\S]*?```|~~~[\s\S]*?~~~|<[^>]+>/g,' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)|https?:\/\/\S+/g,'$1')
    .replace(/[\r\n]+/g,' ').replace(/[#*|]/g,' ').replace(/\s+/g,' ').trim().slice(0,540);
}
export async function searchQiita(query,{fetchImpl=globalThis.fetch}={}){
  const u=new URL('https://qiita.com/api/v2/items');
  u.search=new URLSearchParams({page:'1',per_page:'8',query});
  const res=await fetchImpl(u,{method:'GET',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(7000)});
  if(!res.ok)throw Error(res.status===429?'rate-limit':'unavailable');
  const rows=await res.json();
  if(!Array.isArray(rows))throw Error('unavailable');
  const terms=query.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter(r=>r&&r.private!==true).map(r=>{
    const url=articleUrl(r.url), title=clean(r.title,95), summary=excerpt(r.body);
    const tags=(Array.isArray(r.tags)?r.tags:[]).map(t=>clean(t?.name,25)).join(' ').toLowerCase();
    const relevant=terms.some(t=>title.toLowerCase().includes(t)||tags.includes(t));
    const score=terms.reduce((n,t)=>n+(title.toLowerCase().includes(t)?4:0)+(tags.includes(t)?3:0)+(summary.toLowerCase().includes(t)?1:0),0);
    return {url,title,summary,score,relevant};
  }).filter(r=>r.url&&r.title&&r.summary&&r.relevant).sort((a,b)=>b.score-a.score)
    .filter((r,i,arr)=>arr.findIndex(s=>s.url===r.url)===i).slice(0,3).map(({score,relevant,...row})=>row);
}
