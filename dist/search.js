'use strict';
// Name search only. Stall letters have independent, case- and script-sensitive meanings.
const kanaRomaji=Object.create(null);
for(const [kana,latin] of [
  ['あいうえお','a i u e o'],['かきくけこ','ka ki ku ke ko'],['がぎぐげご','ga gi gu ge go'],
  ['さしすせそ','sa shi su se so'],['ざじずぜぞ','za ji zu ze zo'],['たちつてと','ta chi tsu te to'],
  ['だぢづでど','da ji zu de do'],['なにぬねの','na ni nu ne no'],['はひふへほ','ha hi fu he ho'],
  ['ばびぶべぼ','ba bi bu be bo'],['ぱぴぷぺぽ','pa pi pu pe po'],['まみむめも','ma mi mu me mo'],
  ['やゆよ','ya yu yo'],['らりるれろ','ra ri ru re ro'],['わゐゑをん','wa i e wo n'],
  ['ぁぃぅぇぉゃゅょゎゔゕゖ','a i u e o ya yu yo wa vu ka ke']
]){
  const parts=latin.split(' ');
  Array.from(kana).forEach((ch,i)=>kanaRomaji[ch]=parts[i]);
}
for(const [ch,start] of Object.entries({き:'ky',ぎ:'gy',し:'sh',じ:'j',ち:'ch',ぢ:'j',に:'ny',ひ:'hy',び:'by',ぴ:'py',み:'my',り:'ry'})){
  for(const [v,end] of Object.entries({ゃ:'a',ゅ:'u',ょ:'o',ぇ:'e'}))kanaRomaji[ch+v]=start+end;
}
Object.assign(kanaRomaji,{
  いぇ:'ye',うぃ:'wi',うぇ:'we',うぉ:'wo',うぁ:'wa',うゅ:'wyu',
  くぁ:'kwa',くぃ:'kwi',くぇ:'kwe',くぉ:'kwo',くゎ:'kwa',ぐぁ:'gwa',ぐゎ:'gwa',
  すぃ:'si',ずぃ:'zi',つぁ:'tsa',つぃ:'tsi',つぇ:'tse',つぉ:'tso',
  てぃ:'ti',てゅ:'tyu',とぅ:'tu',でぃ:'di',でゅ:'dyu',どぅ:'du',
  ふぁ:'fa',ふぃ:'fi',ふぇ:'fe',ふぉ:'fo',ふゅ:'fyu',ふゃ:'fya',ふょ:'fyo',
  ゔぁ:'va',ゔぃ:'vi',ゔぇ:'ve',ゔぉ:'vo',ゔゅ:'vyu'
});
function romanize(kana){
  let out='',double=false;
  for(let i=0;i<kana.length;i++){
    const ch=kana[i];
    if(ch==='っ'){double=true;continue}
    if(ch==='ー'){
      const tail=out.slice(-1);
      if(/[aeiou]/.test(tail))out+=tail;
      continue;
    }
    const pair=kanaRomaji[kana.slice(i,i+2)];
    const part=pair||kanaRomaji[ch]||ch;
    if(pair)i++;
    if(double&&/^[bcdfghjklmnpqrstvwxyz]/.test(part))out+=part[0];
    double=false;out+=part;
  }
  return out;
}
// Accept Hepburn, keyboard spellings and omitted vowel length in both directions.
function spelling(s){
  return s.replace(/tch/g,'cch').replace(/sy([auoe])/g,'sh$1')
    .replace(/(?:cy|ty)([auoe])/g,'ch$1').replace(/(?:zy|jy|dy)([auoe])/g,'j$1')
    .replace(/shi/g,'si').replace(/chi/g,'ti').replace(/tsu/g,'tu').replace(/fu/g,'hu')
    .replace(/(?:zi|di)/g,'ji').replace(/dzu|du/g,'zu').replace(/m(?=[bp])/g,'n');
}
function shortVowels(s){
  return s.replace(/([aiueo])\1+/g,'$1').replace(/ou/g,'o').replace(/ei/g,'e');
}
const nameCache=new Map();
function nameKey(value){
  const str=String(value??'');
  if(nameCache.has(str))return nameCache.get(str);
  const literal=normalize(str).toLowerCase()
    .replace(/[ァ-ヶヽヾ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60))
    .replace(/[・･/'’_‒–—~〜]/g,'')
    .replace(/[āīūēōâîûêô]/g,c=>c.normalize('NFD')[0].repeat(2));
  const roman=romanize(literal),folded=spelling(roman);
  const key={literal,roman,folded,short:shortVowels(folded),kana:/[ぁ-ゖー]/.test(literal)};
  if(nameCache.size>=8192)nameCache.clear();
  if(str.length<=256)nameCache.set(str,key);
  return key;
}
function searchNames(q,fields){
  const query=nameKey(q);
  if(!query.literal)return true;
  return fields.some(value=>value&&matchesNameKey(query,nameKey(value)));
}
function matchesNameKey(query,target){
  if(target.literal.includes(query.literal))return true;
  if(!(query.kana||target.kana)||!query.roman||!query.short)return false;
  // A single kana vowel should not match every syllable ending in that vowel.
  if(query.kana&&query.literal.length===1)return false;
  return target.roman.includes(query.roman)||target.folded.includes(query.folded)||
    (query.short.length>=3&&target.short.includes(query.short));
}
// The names of some brands use an English spelling or contain kanji.
const companyReadings={
  1111:'ヨースター Yostar',1133:'ディーエルサイト',1141:'カドカワ 角川',
  1171:'タイプムーン 型月',1222:'とらのあな ファンティア',1231:'めろんぶっくす',
  1271:'キー ビジュアルアーツ Visual Arts',1322:'アクアプラス Aquaplus',
  2221:'アニプレックス Aniplex まほうつかいのよる',2222:'ユーフォーテーブル ufotable',
  2242:'にじげんこすぱ cospa',2243:'ジーストア',2311:'ブシロード Bushiroad',
  2411:'ホロライブ hololive',2421:'ミューズダッシュ',2422:'エンターグラム Entergram',
  2641:'しょうりのめがみ ニケ'
};
function companyTerms(code){
  const c=CORPORATE.entries[code];
  return [c?.name,c?.alias,c?.handle,!GUIDE.demo&&companyReadings[code]];
}
