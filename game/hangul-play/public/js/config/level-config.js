/* 단계별 듣기 속도와 문장 기준. 5~8은 저장된 난이도 코드이므로 프로필 나이와 구분합니다. */
/*
 * 난이도별 낱말 범위와 낱말 듣기 속도. 내부 난이도 값 5~8은 기존 진도와 호환되는 코드다.
 * 프로필의 실제 나이인 playerAge와 기본 난이도 childAge, 이번 회차의 난이도 roundAge는 각각 다른 값이다.
 */
const ageProfiles = {
  5: {guide:'받침 없는 두세 글자 낱말', rate:0.85},
  6: {guide:'쉬운 홑받침이 들어간 낱말', rate:0.89, sentenceLength:[2,3]},
  7: {guide:'어려운 받침과 된소리가 들어간 낱말', rate:0.93, sentenceLength:[3,5]},
  8: {guide:'모든 그림 낱말', rate:0.97, sentenceLength:[5,Infinity]}
};
