// Page & Pencil — ext-sync 의 '읽는 부분' (순수 함수, 2026-11-28)
// 네트워크·시크릿·Deno 를 쓰지 않는다. 같은 파일을 node 검사(tests/verify_ext_sync.js)가 그대로 불러 쓴다.
// 기대한 칸을 못 찾으면 ExtError('changed') 를 던진다 — 사이트 꼴이 바뀌었다는 뜻이다.

export class ExtError extends Error {
  constructor(code, source) { super(code); this.code = code; this.source = source || ''; }
}

// ── 공통 ─────────────────────────────────────────────
const attrsOf = (tag) => {
  const o = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let m;
  while ((m = re.exec(tag))) o[m[1].toLowerCase()] = m[3] !== undefined ? m[3] : (m[4] !== undefined ? m[4] : m[5]);
  return o;
};
const hasClass = (a, c) => String(a.class || '').split(/\s+/).includes(c);
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

// from~to 에 걸친 달의 첫날들 'YYYY-MM-01'
export function monthsBetween(from, to) {
  if (!isDate(from) || !isDate(to) || from > to) return [];
  const out = [];
  let y = +from.slice(0, 4), m = +from.slice(5, 7);
  const ey = +to.slice(0, 4), em = +to.slice(5, 7);
  while ((y < ey || (y === ey && m <= em)) && out.length < 25) {
    out.push(y + '-' + String(m).padStart(2, '0') + '-01');
    m++; if (m > 12) { m = 1; y++; }
  }
  return out;
}

// ── 클래스5 ──────────────────────────────────────────
// 로그인 화면이 다시 왔는지 (세션이 풀렸거나 로그인 실패)
export function c5IsLoginPage(html) {
  return /name\s*=\s*["']?login_pwd/i.test(String(html || ''));
}
// GET /login 의 숨은 칸 sess_key
export function c5SessKey(html) {
  const tags = String(html || '').match(/<input\b[^>]*>/gi) || [];
  for (const t of tags) {
    const a = attrsOf(t);
    if (a.name === 'sess_key' && a.value) return a.value;
  }
  throw new ExtError('changed', 'class5');
}
// POST /login/proc 의 응답 — {result:'ok'} 이면 성공
export function c5LoginOk(text) {
  try { const j = typeof text === 'string' ? JSON.parse(text) : text; return !!j && String(j.result || '').toLowerCase() === 'ok'; }
  catch (e) { return false; }
}
// 과제 달력 GET /homeworks?d=YYYY-MM-01
//   a.btn-std[data-idx=학생번호][data-date] 안의 .hw-item[data-idx=과제번호][data-acnt][data-ecnt]
//   → 그 학생의 [{date, hwIdx, acnt, ecnt}]
//   그 학생 칸이 없는 달은 빈 배열(그달 과제 없음). 아무에게도 과제가 없는 달은 칸(btn-std)이 하나도 없지만
//   달력 틀(div.cal-row)은 있다 — 그것도 빈 배열. 틀도 칸도 없으면 'changed'(사이트 화면이 바뀜).
export function parseC5Calendar(html, studentIdx) {
  const s = String(html || '');
  if (c5IsLoginPage(s)) throw new ExtError('login', 'class5');
  const sid = String(studentIdx);
  const out = [];
  const re = /<a\b[^>]*>/gi;
  let m, cells = 0;
  while ((m = re.exec(s))) {
    const a = attrsOf(m[0]);
    if (!hasClass(a, 'btn-std')) continue;
    cells++;
    if (String(a['data-idx']) !== sid || !isDate(a['data-date'])) continue;
    const end = s.indexOf('</a>', re.lastIndex);
    const inner = s.slice(re.lastIndex, end < 0 ? s.length : end);
    const tags = inner.match(/<[a-z][^>]*>/gi) || [];
    for (const t of tags) {
      const h = attrsOf(t);
      if (!hasClass(h, 'hw-item')) continue;
      if (!h['data-idx']) throw new ExtError('changed', 'class5');
      out.push({ date: a['data-date'], hwIdx: String(h['data-idx']), acnt: +h['data-acnt'] || 0, ecnt: +h['data-ecnt'] || 0 });
    }
  }
  // 과제가 하나도 없는 달은 칸(btn-std)이 없다 — 달력 틀(cal-row)이 있으면 빈 달이다 (2026-11-28 실제 화면 확인)
  if (!cells && !/\bcal-row\b/.test(s)) throw new ExtError('changed', 'class5');
  return out;
}
// 'var user_hw_list = [...]' 의 배열을 그대로 떼어 낸다 (문자열 안의 괄호는 센다에서 뺀다)
function sliceJsonArray(s, at) {
  let i = s.indexOf('[', at);
  if (i < 0) return null;
  let depth = 0, inStr = false, q = '', esc = false;
  for (let k = i; k < s.length; k++) {
    const ch = s[k];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === q) inStr = false;
      continue;
    }
    if (ch === '"' || ch === "'") { inStr = true; q = ch; continue; }
    if (ch === '[') depth++;
    else if (ch === ']') { depth--; if (depth === 0) return s.slice(i, k + 1); }
  }
  return null;
}
const truthy = (v) => v === true || v === 1 || /^(1|y|yes|true|clear)$/i.test(String(v == null ? '' : v));
// 하루 상세 GET /movie/reportHomework/{학생번호}/{YYYY-MM-DD}
//   → [{date, hwIdx, book, unit, progress, clear, lastAt, endDate}]  (하루에 둘인 날이 있다)
export function parseC5Detail(html, date) {
  const s = String(html || '');
  if (c5IsLoginPage(s)) throw new ExtError('login', 'class5');
  const at = s.search(/user_hw_list\s*=/);
  if (at < 0) throw new ExtError('changed', 'class5');
  const raw = sliceJsonArray(s, at);
  let arr;
  try { arr = JSON.parse(raw); } catch (e) { throw new ExtError('changed', 'class5'); }
  if (!Array.isArray(arr)) throw new ExtError('changed', 'class5');
  return arr.map((x) => {
    if (!x || x.hw_idx == null) throw new ExtError('changed', 'class5');
    const progress = parseInt(x.progress, 10) || 0;
    return {
      date: isDate(date) ? date : String(x.end_date || '').slice(0, 10),
      hwIdx: String(x.hw_idx),
      book: String(x.book_title || '').trim(),
      unit: String(x.title || '').trim(),
      progress,
      clear: truthy(x.is_clear) || progress >= 100,
      lastAt: String(x.last_submit_date || ''),
      endDate: String(x.end_date || '').slice(0, 10),
    };
  });
}
// 달력과 known({hwIdx: ecnt}) 을 견주어 상세를 읽을 날을 고른다
//   · 처음 보는 과제가 있거나 끝낸 수(ecnt)가 달라진 날만
//   · 한 번에 limit 날까지 — 넘으면 more:true · next = 이어 받을 첫 날짜
//   · gone = known 에 있는데 달력(읽은 달 전체)에서 사라진 과제
export function planC5(cal, known, from, to, limit) {
  const k = known || {};
  const lim = limit > 0 ? limit : 60;
  const inRange = (cal || []).filter((r) => r.date >= from && r.date <= to);
  const need = new Set();
  inRange.forEach((r) => {
    const was = Object.prototype.hasOwnProperty.call(k, r.hwIdx) ? +k[r.hwIdx] : null;
    if (was === null || was !== r.ecnt) need.add(r.date);
  });
  const dates = [...need].sort();
  const seen = new Set((cal || []).map((r) => r.hwIdx));
  const gone = Object.keys(k).filter((h) => !seen.has(h));
  return { dates: dates.slice(0, lim), more: dates.length > lim, next: dates.length > lim ? dates[lim] : '', gone };
}

// ── 리딩앤 ───────────────────────────────────────────
// 로그인 응답에서 accessKey 를 찾는다.
// ⚠️ 짐작: 응답의 어느 칸인지 아직 실제 응답으로 확인하지 못했다 — 이름이 accessKey 인 칸을 깊이 우선으로 찾고,
//          없으면 accessToken · token 순으로 본다. Aside 가 실제 응답을 본 뒤 RN_KEY_PATHS 를 확정한다.
export const RN_KEY_PATHS = [['data', 'accessKey'], ['accessKey'], ['data', 'user', 'accessKey'], ['data', 'token', 'accessKey']];
export function rnAccessKey(json) {
  let j = json;
  if (typeof j === 'string') { try { j = JSON.parse(j); } catch (e) { return ''; } }
  if (!j || typeof j !== 'object') return '';
  for (const p of RN_KEY_PATHS) {
    let v = j; for (const k of p) v = v && typeof v === 'object' ? v[k] : undefined;
    if (typeof v === 'string' && v) return v;
  }
  const find = (o, re, d) => {
    if (!o || typeof o !== 'object' || d > 5) return '';
    for (const [k, v] of Object.entries(o)) if (re.test(k) && typeof v === 'string' && v) return v;
    for (const v of Object.values(o)) { const r = find(v, re, d + 1); if (r) return r; }
    return '';
  };
  return find(j, /^access_?key$/i, 0) || find(j, /^access_?token$/i, 0) || find(j, /^token$/i, 0);
}
const dataArr = (json) => {
  let j = json;
  if (typeof j === 'string') { try { j = JSON.parse(j); } catch (e) { throw new ExtError('changed', 'readingn'); } }
  const d = j && Array.isArray(j.data) ? j.data : (Array.isArray(j) ? j : null);
  if (!d) throw new ExtError('changed', 'readingn');
  return d;
};
// 끝낸 단계 수 0~5 — stageCompleted 가 {stage1:true…} · [true,…] · 숫자 어느 꼴이어도
// ⚠️ 짐작: 실제 응답의 꼴을 아직 다 보지 못했다 — 객체면 stage1~5 의 참 값 수, 배열이면 참 값 수, 숫자면 0~5 로 자른다.
function stagesDone(v) {
  if (v == null) return 0;
  if (Array.isArray(v)) return Math.min(5, v.filter(truthy).length);
  if (typeof v === 'object') return Math.min(5, [1, 2, 3, 4, 5].filter((i) => truthy(v['stage' + i])).length);
  const n = +v; return isFinite(n) ? Math.max(0, Math.min(5, Math.round(n))) : 0;
}
// GET /api/v2/statistics/reading/history/{년}/{월}
//   data[].date(일) · books[].book.title · category.title · series.title · level.title · study.stageCompleted · study.mdrCompleted
//   ⚠️ 짐작: completed = mdrCompleted 가 참 (끝까지 읽음). stages = stageCompleted 값 그대로.
export function parseRnHistory(json, year, month) {
  const ym = year + '-' + String(month).padStart(2, '0');
  return dataArr(json).map((d) => {
    if (!d || d.date == null || !Array.isArray(d.books)) throw new ExtError('changed', 'readingn');
    const day = String(d.date).length <= 2 ? ym + '-' + String(d.date).padStart(2, '0') : String(d.date).slice(0, 10);
    return {
      date: day,
      books: d.books.map((b) => {
        const bk = (b && b.book) || {};
        const t = (x) => String((x && x.title) || '').trim();
        const study = (b && b.study) || {};
        if (!t(bk)) throw new ExtError('changed', 'readingn');
        const lv = (b && b.level) || bk.level || {};
        const str = (v) => (v == null ? '' : String(v).trim());
        const num = (v) => { const n = +v; return isFinite(n) && n > 0 ? n : 0; };
        return { title: t(bk), series: t(b.series || bk.series), level: t(b.level || bk.level), category: t(b.category || bk.category),
          stages: study.stageCompleted == null ? null : study.stageCompleted, completed: truthy(study.mdrCompleted),
          // 2026-12-06 feat/ext-auto — 지금까지 버리던 값. 칸이 없으면 빈 값 (던지지 않는다)
          rnId: str(bk.id), author: str(bk.author), words: num(bk.wordCount), cover: str(bk.coverImage),
          rnLevelNo: str(lv && typeof lv === 'object' ? lv.readingnLevel : ''), cefr: str(lv && typeof lv === 'object' ? lv.cefr : ''),
          stagesDone: stagesDone(study.stageCompleted), reads: num(study.readingCompleteCount) };
      }),
    };
  }).filter((d) => d.books.length);
}
// GET /api/v2/user/word → data[].word · registerdTime(ms, 철자 그대로) · remembered
export function parseRnWords(json, sinceMs) {
  const since = +sinceMs || 0;
  return dataArr(json).map((w) => {
    if (!w || typeof w.word !== 'string') throw new ExtError('changed', 'readingn');
    return { word: w.word.trim(), registeredAt: +w.registerdTime || 0 };
  }).filter((w) => w.word && w.registeredAt > since);
}
