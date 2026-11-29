// 줄이 넘어가는 자리 고르기(SPEC_WRAP.md, K04 A197): 한 문장 안에서 끊기면 지저분한 곳을 한 덩어리로 묶는다. DOM · 시계를 모른다.
// 모듈 글은 기호 · 수 · 영문 뒤 조사를 띄어 쓴다('∠APB 의', '36° 이다') — 그 띄어쓰기는 글자 그대로 두고, 덩어리를 '끊지 않는 상자'로 감싸는 것은 그리는 쪽(ui/dom.js)이 한다.
// 그래서 보이는 글자와 textContent 는 바뀌지 않는다(시험과 기록이 원문 글자로 견준다). 덩어리는 공백 뺀 12자 이하일 때만 묶는다 — 긴 덩어리가 상자를 뚫지 않게. 12 · 규칙의 범위는 제작 판단(근거 없음).

export const MAX_GLUE = 12;

const PARTICLES = new Set(['의', '와', '과', '를', '을', '는', '은', '가', '이', '도', '에', '로', '만', '이다', '이고', '이며', '이므로', '이라', '이라고', '입니다', '에서', '으로', '보다', '부터', '까지', '에게', '인', '인지']);
const DETERMINERS = new Set(['한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열', '몇', '첫']);
const COUNT_UNITS = ['문단', '문장', '장면', '단계', '가지', '군데', '자리', '번째', '개', '배', '번', '칸', '쪽', '명', '곳', '줄', '째', '점'];
const UNIT_TAIL = /^(이다|입니다|이고|이며|이므로|씩|이|은|는|을|를|의|로|으로|만|도|에|에서|가|와|과|인|보다)?[.,!?]*$/;
const OPERATORS = new Set(['=', '+', '−', '×', '÷']);
const HANGUL = /[가-힣]/;
const SENTENCE_PUNCT = /[.,;:!?…]$/;

const nonSpace = (tokens, from, to) => tokens.slice(from, to + 1).reduce((n, t) => n + t.t.length, 0);
const isSymbol = (t) => !HANGUL.test(t) && /[A-Za-z0-9∠°△]/.test(t);
const isParticle = (t) => PARTICLES.has(t.replace(/[.,!?)]+$/, ''));
const isCountUnit = (t) => COUNT_UNITS.some((u) => t.startsWith(u) && UNIT_TAIL.test(t.slice(u.length)));
// 띄어 쓰지 않은 기호 + 한글('[3]에', '36°이다', '2개'): 기호와 한글 사이도 줄이 넘어갈 수 있어 낱말 하나를 한 덩어리로 둔다
const SYMBOL_THEN_HANGUL = /^[^가-힣\s]*[A-Za-z0-9∠°△\])][가-힣]{1,6}[.,!?)]*$/;
const isOperand = (t) => !HANGUL.test(t) && !OPERATORS.has(t);

// 글을 [{ text, nb }] 조각으로 가른다 — nb 인 조각은 끊지 않는다. 조각을 이으면 text 와 같다.
export function glueSegments(text) {
  const tokens = [...text.matchAll(/\S+/g)].map((m) => ({ t: m[0], s: m.index, e: m.index + m[0].length }));
  const single = (i) => text.slice(tokens[i].e, tokens[i + 1].s) === ' '; // 다음 낱말과 이어지는 틈이 공백 하나일 때만
  const cands = [];
  tokens.forEach((tok, i) => { if (SYMBOL_THEN_HANGUL.test(tok.t)) cands.push([i, i]); });
  for (let i = 0; i + 1 < tokens.length; i += 1) {
    if (!single(i)) continue;
    const a = tokens[i].t; const b = tokens[i + 1].t;
    if (isSymbol(a) && !SENTENCE_PUNCT.test(a) && isParticle(b)) cands.push([i, i + 1]);
    else if (DETERMINERS.has(a) && isCountUnit(b)) cands.push([i, i + 1]);
  }
  // 식: 연산 기호 양쪽 수를 한 줄로 이은 낱말들. 12자를 넘으면 '=' 앞에서만 끊을 수 있게 '=' 로 시작하는 토막으로 나눈다.
  for (let k = 1; k + 1 < tokens.length;) {
    if (!OPERATORS.has(tokens[k].t) || !isOperand(tokens[k - 1].t)) { k += 1; continue; }
    let end = k + 1;
    let ok = isOperand(tokens[end].t) && single(k - 1) && single(k);
    while (ok && end + 2 < tokens.length && OPERATORS.has(tokens[end + 1].t) && isOperand(tokens[end + 2].t) && !SENTENCE_PUNCT.test(tokens[end].t) && single(end) && single(end + 1)) end += 2;
    if (!ok) { k += 1; continue; }
    const start = k - 1;
    if (nonSpace(tokens, start, end) <= MAX_GLUE) cands.push([start, end]);
    else {
      let from = start;
      for (let j = start + 1; j <= end; j += 1) {
        if (tokens[j].t === '=' || j === end) {
          const to = tokens[j].t === '=' && j !== end ? j - 1 : j;
          if (to > from) cands.push([from, to]);
          from = j;
        }
      }
    }
    k = end + 1;
  }
  cands.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const kept = [];
  for (const c of cands) {
    const last = kept[kept.length - 1];
    if (last && c[0] <= last[1]) { // 겹치면 합치되 12자를 넘으면 뒤의 것을 버린다
      const merged = [last[0], Math.max(last[1], c[1])];
      if (nonSpace(tokens, merged[0], merged[1]) <= MAX_GLUE) kept[kept.length - 1] = merged;
    } else if (nonSpace(tokens, c[0], c[1]) <= MAX_GLUE) kept.push(c);
  }
  const out = [];
  let at = 0;
  for (const [i, j] of kept) {
    if (tokens[i].s > at) out.push({ text: text.slice(at, tokens[i].s), nb: false });
    out.push({ text: text.slice(tokens[i].s, tokens[j].e), nb: true });
    at = tokens[j].e;
  }
  if (at < text.length || out.length === 0) out.push({ text: text.slice(at), nb: false });
  return out;
}
