/* 낱말 JSON과 그림 연결. loadPictureWords는 사전과 난이도별 후보를 구성하므로 저장 기록 복원보다 먼저 완료해야 합니다. */
/*
 * 공통 그림 낱말 목록의 각 항목에는 낱말(word), OpenMoji 코드(openMoji), 범주(category)가 들어 있다.
 * 한국어기초사전과 Unicode CLDR 한국어 이름, OpenMoji 그림(CC BY-SA 4.0)을 대조해 정리한 자료다.
 * 목록을 한 번 불러와 그림 코드와 낱말의 중복을 거르고, 난이도별 출제 범위와 SVG 주소를 만든다.
 */
const OPENMOJI_SVG_BASE = 'https://openmoji.org/data/color/svg/';
// OpenMoji 사이트에 아직 공개되지 않은 도안은 같은 프로젝트의 확인된 리비전에서 읽는다.
const OPENMOJI_UPSTREAM_SVG_BASE = 'https://raw.githubusercontent.com/hfg-gmuend/openmoji/122132b88b586f31f75e50794908a81c9718314e/color/svg/';
const OPENMOJI_UPSTREAM_CODES = new Set(["1FADD","1FA8C","1F6D9"]);
function openmojiUrl(hex) {
  const code = hex.toUpperCase();
  const base = OPENMOJI_UPSTREAM_CODES.has(code) ? OPENMOJI_UPSTREAM_SVG_BASE : OPENMOJI_SVG_BASE;
  return `${base}${code}.svg`;
}

function hexToEmoji(hex) {
  try {
    return String.fromCodePoint(...hex.split('-').map(h => parseInt(h, 16)));
  } catch (_) {
    return '🖼️';
  }
}

function isPureKoreanWord(text) {
  return typeof text === 'string' && /^[가-힣\s]+$/.test(text.trim()) && /[가-힣]/.test(text);
}

const WORD_PLAY_DATA_URL = './resources/word-play.json';
let directory = new Map();
const agePools = {};

async function loadPictureWords() {
  const response = await fetch(WORD_PLAY_DATA_URL,{signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw new Error('그림 낱말 목록 응답 오류');
  const rows = await response.json();
  if(!Array.isArray(rows)||!rows.length)throw new Error('그림 낱말 목록이 비어 있어요.');

  const words = new Map();
  const seenHex = new Set();
  const seenWord = new Set();
  for(const row of rows){
    const word = row?.word?.trim?.();
    const hex = row?.openMoji?.toUpperCase?.();
    const category = row?.category?.trim?.();
    if(!isPureKoreanWord(word)||!hex||!/^[0-9A-F]{4,6}(?:-[0-9A-F]{4,6})*$/.test(hex)||!category){
      throw new Error('그림 낱말 목록 형식 오류');
    }
    const wordKey = word.replace(/\s+/g,'');
    if(seenHex.has(hex)||seenWord.has(wordKey))continue;
    seenHex.add(hex);
    seenWord.add(wordKey);
    words.set(word,{hex,word,category,image:openmojiUrl(hex),
      fallbackEmoji:OPENMOJI_UPSTREAM_CODES.has(hex)?'🖼️':hexToEmoji(hex)});
  }

  directory = words;
  const all = [...words.values()];
  for(const age of Object.keys(ageProfiles).map(Number)){
    agePools[age] = all.filter(item=>fitsAge(item.word,age));
  }
}

// 기본 자음 14개 × 기본 모음 10개, 받침 없는 글자
/*
 * 예전 가나다 놀이 데이터. 받침 없는 140글자 배열은 예전 회차와 백업을 검증하는 데 필요하다.
 * 현재 홈 메뉴에는 진입 버튼이 없고 openMode는 낱말 모드만 허용한다. writing 분기와 books는 저장 형식 호환을 위해 남아 있다.
 */
const writingLetters = [
  '가갸거겨고교구규그기',
  '나냐너녀노뇨누뉴느니',
  '다댜더뎌도됴두듀드디',
  '라랴러려로료루류르리',
  '마먀머며모묘무뮤므미',
  '바뱌버벼보뵤부뷰브비',
  '사샤서셔소쇼수슈스시',
  '아야어여오요우유으이',
  '자쟈저져조죠주쥬즈지',
  '차챠처쳐초쵸추츄츠치',
  '카캬커켜코쿄쿠큐크키',
  '타탸터텨토툐투튜트티',
  '파퍄퍼펴포표푸퓨프피',
  '하햐허혀호효후휴흐히'
].join('').split('');
const vowels = ['ㅏ','ㅑ','ㅓ','ㅕ','ㅗ','ㅛ','ㅜ','ㅠ','ㅡ','ㅣ'];

const jamoAliases = {
  'ㄱ': ['ㄱ', '기역', '그', '거'],
  'ㄴ': ['ㄴ', '니은', '느', '너'],
  'ㄷ': ['ㄷ', '디귿', '드', '더'],
  'ㄹ': ['ㄹ', '리을', '르', '러'],
  'ㅁ': ['ㅁ', '미음', '므', '머'],
  'ㅂ': ['ㅂ', '비읍', '브', '버'],
  'ㅅ': ['ㅅ', '시옷', '스', '서'],
  'ㅇ': ['ㅇ', '이응', '응'],
  'ㅈ': ['ㅈ', '지읒', '즈', '저'],
  'ㅊ': ['ㅊ', '치읓', '츠', '처'],
  'ㅋ': ['ㅋ', '키읔', '크', '커'],
  'ㅌ': ['ㅌ', '티읕', '트', '터'],
  'ㅍ': ['ㅍ', '피읖', '프', '퍼'],
  'ㅎ': ['ㅎ', '히읗', '흐', '허'],
  'ㅏ': ['ㅏ', '아'],
  'ㅑ': ['ㅑ', '야'],
  'ㅓ': ['ㅓ', '어'],
  'ㅕ': ['ㅕ', '여'],
  'ㅗ': ['ㅗ', '오'],
  'ㅛ': ['ㅛ', '요'],
  'ㅜ': ['ㅜ', '우'],
  'ㅠ': ['ㅠ', '유'],
  'ㅡ': ['ㅡ', '으'],
  'ㅣ': ['ㅣ', '이']
};

