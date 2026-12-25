// Local, per-avatar portrayal state. Values are animation parameters, not a
// judgment of the person speaking and never sent with a Qiita request.
export const axes=[['joy','喜'],['anger','怒'],['sadness','哀'],['fun','楽']];
export const actionLabels={none:'変化なし',wave:'手を振る',happy:'笑顔・喜ぶ',fun:'楽しく体を揺らす',firm:'真剣に反応',soft:'静かにうなずく',tilt:'首をかしげる',nod:'うなずく',surprise:'驚く',dance:'ダンス'};
export const neutral=()=>({joy:0,anger:0,sadness:0,fun:0});
const plan=(action,reason,source='会話条件')=>({action,reason,source});
export const facePreviews=Object.freeze({
 happy:{action:'happy',reason:'喜の表情をプレビュー',source:'デバッグ操作',hold:true},
 firm:{action:'firm',reason:'怒の表情をプレビュー',source:'デバッグ操作',hold:true},
 soft:{action:'soft',reason:'哀の表情をプレビュー',source:'デバッグ操作',hold:true},
 fun:{action:'fun',reason:'楽の表情をプレビュー',source:'デバッグ操作',hold:true},
});
const directPoses=[
 ['happy',/^(?:喜んで|よろこんで|嬉しそうに|喜びの表情(?:を見せて)?|喜の顔(?:を見せて)?)(?:みて?|ください|よ|ね)?$/],
 ['firm',/^(?:怒って|起こって|おこって)(?:みて?|ください|よ|ね)$|^(?:怒って|怒りの表情(?:を見せて)?|怒った顔(?:を見せて)?|怒の顔(?:を見せて)?)$/],
 ['soft',/^(?:悲しんで|かなしんで|泣いて|ないて|悲しそうに|悲しい顔(?:を見せて)?|哀の顔(?:を見せて)?)(?:みて?|ください|よ|ね)?$/],
 ['fun',/^(?:楽しそうに(?:して)?|楽しんで|楽の顔(?:を見せて)?|笑って)(?:みて?|ください|よ|ね)?$/],
];
export function requestPerformance(input){
 const q=String(input).normalize('NFKC').trim().replace(/[。.!！?？\s]+$/u,'').replace(/^(?:ねえ[、, ]*)/u,'');
 for(const [action,pattern] of directPoses){
   if(pattern.test(q))return {...facePreviews[action],reason:'表情を指定された',source:'ユーザーの指示'};
 }
 if(/^(?:手(?:を)?振って|手(?:を)?ふって|手振りして)(?:みて?|ください|よ|ね)?$/u.test(q))return {...plan('wave','手を振るよう指定','ユーザーの指示'),hold:true};
 return null;
}
export function inspectTurn(input,reply,{technical=false}={}){
 const q=String(input).normalize('NFKC').trim(), a=String(reply).normalize('NFKC').trim();
 const direct=requestPerformance(q);if(direct)return direct;
 const no=/^(?:何もしないで|表情(?:や動き)?は変えないで|動かないで|じっとして|そのままで)[。!！\s]*$/;
 if(no.test(q))return plan('none','動かさないよう指定');
 const dance=/^(?:ねえ[、,\s]*)?(?:(?:ダンスを?(?:して|見せて|踊って)|踊って)(?:ください|ほしい|みて|くれる|よ|ね)?|dance(?: please)?)[。!！?？\s]*$/i;
 if(dance.test(q))return plan('dance','踊るよう明示された');
 const sad=/落ちた|失敗した|しんどい|つらい|辛い|悲しい|寂しい|さみしい|疲れた|不安|悔しい|へこん|できなかった|困って/;
 if(sad.test(q)&&!technical)return plan('soft','つらさや困りごとには静かに応じる');
 if(!technical&&/^(?:やあ|こんにちは|こんばんは|おはよう(?:ございます)?|はじめまして|またね|ばいばい|バイバイ)[。!！\s]*$/i.test(q))return plan('wave','挨拶や別れの言葉');
 if(!technical&&/合格した|受かった|成功した|完成した|おめでとう|お祝い|嬉しい|うれしい|🎉/.test(q)&&!/(?:なかった|しなかった|じゃない|ではない)/.test(q))return plan('happy','喜びや達成を伝えた');
 if(!technical&&/面白い|楽しい|たのしい|わくわく|笑った|爆笑|🤣/.test(q)&&!/(?:くない|なかった)/.test(q))return plan('fun','面白さや楽しさを伝えた');
 if(!technical&&/腹が立|むかつ|ムカつ|怒って|許せない/.test(q))return plan('firm','苛立ちには強く煽らず真剣に応じる');
 if(!technical&&/まさか|びっくり|驚いた|なんと/.test(q))return plan('surprise','驚きを伝えた');
 if(technical)return plan('none','技術検索の説明では感情を変えない');
 if(/(?:無理しないで|それは大変だった|つらかったね)/.test(a))return plan('soft','返答がいたわりを示す');
 return null; // uncertain: inspect a bounded classifier result or stay still
}
const inferred=Object.freeze({none:'感情の変化を示す根拠なし',wave:'挨拶と分類',happy:'喜びと分類',soft:'いたわりと分類',fun:'楽しさと分類',firm:'真剣さと分類',tilt:'疑問・興味と分類',nod:'軽い相づちと分類',surprise:'驚きと分類'});
export function fromClassifier(raw){
 const key=/^\[?(none|wave|happy|soft|fun|firm|tilt|nod|surprise)\]?\s*[.。]?$/i.exec(String(raw??'').trim())?.[1].toLowerCase();
 return key&&Object.hasOwn(inferred,key)?plan(key,inferred[key],'端末内の分類'):plan('none','根拠が弱い、または分類できなかった','既定');
}
const target={happy:{joy:68,fun:23},fun:{joy:30,fun:68},soft:{sadness:52},firm:{anger:44},surprise:{joy:20},dance:{joy:25,fun:65}};
export function advanceEmotion(before,decision){
 const now={...before},delta=neutral(), goal=target[decision.action];
 if(goal)for(const [k] of axes){
   now[k]=Math.min(100,Math.max(0,Math.round(before[k]*(decision.hold ? .28 : .53)+(goal[k]??0)*(decision.hold ? .72 : .47))));
   delta[k]=now[k]-before[k];
 }
 const level=goal?Math.max(...Object.keys(goal).map(k=>now[k])):0;
 return {...decision,now,delta,strength:goal ? .70+level*.006 : 1};
}
