// The classifier may choose a cue, never executable code or arbitrary motion.
const cues = new Set(['wave','happy','soft','tilt','nod','surprise']);
export function parseReaction(raw){
 if(typeof raw!=='string')return null;
 const match=raw.trim().match(/^\[?(wave|happy|soft|tilt|nod|surprise)\]?\s*[.。]?$/i);
 const cue=match?.[1].toLowerCase();
 return cues.has(cue)?cue:null;
}
const concern=/落ちた|失敗|しんど|つら|辛い|悲し|寂し|さみし|疲れ|怖|不安|心配|残念|悔し|へこ|凹|つかれ|うまくいかな|大変だった|無理だった|困って/;
const denial=/嬉しくな|うれしくな|楽しくな|よくなかった|良くなかった|できなかった|できなかっ/;
const success=/合格|受かった|成功した|完成した|できた[！!！。\s]*$|取れた|うまくいった|やった[！!]+|わくわく|嬉し|うれし|おめでとう|お祝い|🎉/;
export function fallbackReaction(input,reply){
 const q=String(input).trim().normalize('NFKC'), a=String(reply).trim().normalize('NFKC');
 if(concern.test(q)||denial.test(q))return 'soft';
 if(/^(やあ|こんにちは|こんばんは|おはよう(?:ございます)?|はじめまして|またね|ばいばい|バイバイ)[！!。\s]*$/i.test(q))return 'wave';
 if(success.test(q))return 'happy';
 if(/(?:まさか|びっくり|驚いた|えっ[!？?]|なんと)/.test(q))return 'surprise';
 if(/つらかった|大変だった|残念だった|それは心配|無理しないで/.test(a))return 'soft';
 if(/おめでとう|やったね|すばらしい|🎉/.test(a))return 'happy';
 if(/[？?]/.test(a))return 'tilt';
 return 'nod';
}
