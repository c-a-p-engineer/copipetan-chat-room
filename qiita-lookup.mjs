import {normalizeTechnicalSpeech,technologyKeywords,isTechnicalTopicList,termGroups} from './qiita-terms.mjs?v=2';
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
const PAGE_SIZE=24, SOURCE_LIMIT=3, SCAN_LIMIT=22000, EXCERPT_LIMIT=540;
const languages=new Set(termGroups.language.map(v=>v.toLowerCase()));
const frameworkLanguage=new Map([
  ['laravel','php'],['symfony','php'],['cakephp','php'],
  ['django','python'],['fastapi','python'],['flask','python'],
]);
const adjunctLanguages=new Set(['javascript','typescript','sql','html','css']);
function articleUrl(value){
  try{
    const url=new URL(value);
    const path=/^\/([\w-]+)\/items\/([\da-f]+)\/?$/i.exec(url.pathname);
    return url.origin==='https://qiita.com'&&path ?
      {url:url.origin+'/'+path[1]+'/items/'+path[2].toLowerCase(),id:path[2].toLowerCase()} : null;
  }catch{return null}
}
const escape=s=>s.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,'\\$&');
function queryTerms(query){
  const recognized=technologyKeywords(query).map(t=>t.toLowerCase());
  const words=query.toLowerCase().split(/\s+/).filter(Boolean);
  const parts=new Set(recognized.flatMap(t=>t.split(/\s+/)));
  return [...new Set([...recognized,...words.filter(t=>!parts.has(t))])].slice(0,10).map(text=>{
    const known=recognized.includes(text), latin=/^[a-z0-9 ]/i.test(text);
    const pattern=new RegExp(latin?'(?:^|[^a-z0-9])'+escape(text)+'(?![a-z0-9])':escape(text),'iu');
    return {text,pattern,anchor:known&&latin,specific:known&&latin&&!languages.has(text)};
  });
}
function cleanBody(body){
  return clean(String(body||'').slice(0,SCAN_LIMIT)
    .replace(/```[\s\S]*?```|~~~[\s\S]*?~~~|<[^>]+>/g,' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)|https?:\/\/\S+/g,'$1')
    .replace(/[#*|]/g,' '),SCAN_LIMIT);
}
function evidenceExcerpt(body,terms){
  if(body.length<=EXCERPT_LIMIT)return body;
  const starts=new Set([0]);
  for(const {pattern} of terms){
    const at=body.search(pattern);
    if(at>=0)starts.add(Math.max(0,at-80));
  }
  let best='', bestScore=-1;
  for(const start of starts){
    const value=body.slice(start,start+EXCERPT_LIMIT-4);
    const score=terms.reduce((n,t)=>n+(t.pattern.test(value)?(t.anchor?2:1):0),0);
    if(score>bestScore){
      best=(start?'…':'')+value.trim()+(start+value.length<body.length?'…':'');
      bestScore=score;
    }
  }
  return best;
}
function candidate(row,terms){
  const address=articleUrl(row.url), title=clean(row.title,120), body=cleanBody(row.body);
  if(!address||!title||!body)return null;
  const tags=(Array.isArray(row.tags)?row.tags:[]).map(t=>clean(t?.name,40));
  const matches=terms.map(t=>{
    const inTitle=t.pattern.test(title), inTags=tags.some(tag=>t.pattern.test(tag));
    return {...t,inTitle,inTags,metadata:inTitle||inTags,body:t.pattern.test(body)};
  });
  const anchors=matches.filter(t=>t.anchor);
  // A framework's separately named port is not its original stack (e.g.
  // "Laravel Go" is a Go library even when the article tags the original PHP).
  const lowerTitle=title.toLowerCase();
  const distinctPort=anchors.some(framework=>{
    const native=frameworkLanguage.get(framework.text);
    const requested=anchors.find(t=>t.text===native);
    if(!native||!requested||requested.inTitle)return false;
    return [...languages].some(lang=>lang!==native&&!adjunctLanguages.has(lang)
      &&new RegExp('(?:^|[^a-z0-9])'+escape(framework.text)+'[ -]+'+escape(lang)+'(?![a-z0-9])','u').test(lowerTitle));
  });
  if(distinctPort)return null;
  // A technology should be a subject, not merely named in a roundup. For
  // a PHP + Laravel query, for instance, favor the framework in title/tags.
  const primary=anchors.some(t=>t.specific)?anchors.filter(t=>t.specific):anchors.length?anchors:matches;
  const focalLanguages=new Set(technologyKeywords([title,...tags].join(' ')).map(t=>t.toLowerCase())
    .filter(t=>languages.has(t)&&!adjunctLanguages.has(t)));
  const implied=t=>languages.has(t.text)
    &&!([...focalLanguages].some(lang=>lang!==t.text))
    &&anchors.some(framework=>framework.metadata&&frameworkLanguage.get(framework.text)===t.text);
  if(!primary.some(t=>t.metadata)||anchors.some(t=>!t.metadata&&!t.body&&!implied(t)))return null;
  const qualifiers=matches.filter(t=>!t.anchor);
  if(anchors.length&&qualifiers.length&&!qualifiers.some(t=>t.metadata||t.body))return null;
  const score=matches.reduce((total,t)=>total+
    (t.metadata?(t.anchor?32:18):0)+(t.inTitle?9:0)+(t.inTags?8:0)+(t.body?2:0),0);
  return {...address,title,summary:evidenceExcerpt(body,terms),score};
}
export async function searchQiita(query,{fetchImpl=globalThis.fetch}={}){
  const u=new URL('https://qiita.com/api/v2/items');
  u.search=new URLSearchParams({page:'1',per_page:String(PAGE_SIZE),query});
  const res=await fetchImpl(u,{method:'GET',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(7000)});
  if(!res.ok)throw Error(res.status===429?'rate-limit':'unavailable');
  const rows=await res.json();
  if(!Array.isArray(rows))throw Error('unavailable');
  const terms=queryTerms(query);
  const ranked=rows.slice(0,PAGE_SIZE).filter(r=>r&&r.private!==true).map(r=>candidate(r,terms))
    .filter(Boolean).sort((a,b)=>b.score-a.score);
  const seen=new Set(), out=[];
  for(const row of ranked){
    if(seen.has(row.id))continue;
    seen.add(row.id);
    out.push({url:row.url,title:row.title,summary:row.summary});
    if(out.length===SOURCE_LIMIT)break;
  }
  return out;
}
