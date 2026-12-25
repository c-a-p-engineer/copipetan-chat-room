// Local routing dictionary. Search queries use the public technical name,
// not the original voice transcript or unrelated conversation text.
export const termGroups=Object.freeze({
 cloud:['AWS','Amazon Web Services','S3','EC2','Lambda','ECS','Bedrock','CloudFormation','CloudFront','IAM','VPC','SQS','SNS','Route 53','Azure','GCP','Google Cloud','Terraform'],
 agent:['LangChain','LangGraph','OpenAI','Gemini','Claude','Ollama','RAG','LLM','MCP','ベクトル検索','承認待ち','チェックポイント','ストリーミング'],
 language:['TypeScript','JavaScript','Python','Rust','Java','Ruby','Go','PHP','C++','C#','SQL','HTML','CSS'],
 web:['React Native','React','Next.js','Node.js','Vue','Angular','FastAPI','Django','Flask','REST','API','OAuth','GraphQL','HTTP','CORS','JSON','WebGPU','WebAssembly','WASM'],
 dev:['GitHub Actions','GitHub','Git','Docker','Kubernetes','Linux','Bun','Deno','VS Code','npm','pip','テスト','型定義','仮想環境','デプロイ'],
 data:['PostgreSQL','MySQL','SQLite','Redis','データベース'],
 general:['正規表現','ライブラリ','環境構築','非同期','並列処理','エラーハンドリング','ルーティング','認証','認可','関数','配列','クラス']
});
const aliases=[
 ['エーダブリューエス','AWS'],['エーダブルユーエス','AWS'],['えーだぶりゅーえす','AWS'],
 ['アマゾンウェブサービス','AWS'],['Amazon Web Services','AWS'],['エススリー','S3'],['イーシーツー','EC2'],['エルエルエム','LLM'],
 ['ラムダ','Lambda'],['ベッドロック','Bedrock'],['ジーシーピー','GCP'],['アジュール','Azure'],
 ['ラングチェーン','LangChain'],['ラングチェイン','LangChain'],['ランググラフ','LangGraph'],['エムシーピー','MCP'],
 ['タイプスクリプト','TypeScript'],['ジャバスクリプト','JavaScript'],['ジャヴァスクリプト','JavaScript'],['パイソン','Python'],
 ['リアクトネイティブ','React Native'],['リアクト','React'],['ネクストジェイエス','Next.js'],['ノードジェイエス','Node.js'],
 ['ファストエーピーアイ','FastAPI'],['ドッカー','Docker'],['クバネティス','Kubernetes'],['クーバネティス','Kubernetes'],
 ['ギットハブアクションズ','GitHub Actions'],['ギットハブ','GitHub'],['ギット','Git'],['エーピーアイ','API'],
 ['ポストグレス','PostgreSQL'],['マイエスキューエル','MySQL'],['エスキューエル','SQL'],
 ['キータ','Qiita'],['きーた','Qiita']
].sort((a,b)=>b[0].length-a[0].length);
const escaped=s=>s.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,'\\$&');
const terms=Object.values(termGroups).flat().sort((a,b)=>b.length-a.length);
const lookup=new Map(terms.map(t=>[t.toLowerCase(),t]));
const technicalScan=new RegExp(terms.map(t=>/^[a-z]/i.test(t)?'(?<![\\w])'+escaped(t)+'(?![\\w])':escaped(t)).join('|'),'giu');
export function normalizeTechnicalSpeech(text){
 for(const [alias,term] of aliases)text=text.replaceAll(alias,term);
 return text;
}
export function technologyKeywords(text){
 return [...new Set([...text.matchAll(technicalScan)].map(m=>lookup.get(m[0].toLowerCase())))];
}
