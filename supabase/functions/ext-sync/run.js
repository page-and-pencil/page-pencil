// Page & Pencil — ext-sync 의 run 모드: 서버에서 읽고 합쳐 쓴다 (2026-12-06 feat/ext-auto)
//
// 왜: 맞추기가 선생님이 앱을 열 때만 돌아, 열지 않은 날(11/28~12/3)에는 학생·학부모 화면에 완료가 들어오지 않았다.
//     하루 두 번(pg_cron) 또는 선생님 단추로 이 함수가 두 사이트를 읽고, merge.js(앱과 같은 규칙)로 합쳐 DB 에 쓴다.
//
// 이 파일은 node 검사에서도 돈다 — DB·바깥 사이트·시계는 밖에서 받는다(deps). Deno 전용 글자를 쓰지 않는다.
// 비밀값·쿠키·accessKey·학생 이름은 응답과 로그에 넣지 않는다.
import './merge.js';
const M = globalThis.ppExtMerge;

const DAY = 864e5;
const kstDay = (ms) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
const shift = (ds, n) => { const d = new Date(ds + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const ym = (ds) => ds.slice(0, 7);
const uidLike = (now, p) => p + Math.floor(now).toString(36) + Math.random().toString(36).slice(2, 7);
export const EXT_BACK_DAYS = 14, EXT_AHEAD_DAYS = 330, EXT_FULL_BACK = 180, LOG_KEEP = 30;

// from~to 를 13달 이하 구간으로 (앱 _extParts 와 같다)
export function extParts(from, to) {
  const out = []; let st = from, g = 0;
  while (st <= to && g++ < 6) {
    const y = +st.slice(0, 4), mo = +st.slice(5, 7) + 12;
    const ey = y + Math.floor((mo - 1) / 12), em = ((mo - 1) % 12) + 1;
    const last = new Date(Date.UTC(ey, em, 0)).toISOString().slice(0, 10);
    const en = last < to ? last : to;
    out.push([st, en]); st = shift(en, 1);
  }
  return out;
}
// 그 학생의 클래스5 숙제 한 줄 — 맞추기로 만든 것(syncedFrom) 먼저, 없으면 마감이 가장 늦은 것 (앱 _extC5Assign 과 같다)
function c5AssignOf(list) {
  const l = list.filter((a) => a && !a._deleted && (a.type === 'class5' || a.category === 'class5'));
  return l.find((a) => a.syncedFrom === 'class5') || l.sort((x, y) => String(y.due || '').localeCompare(String(x.due || '')))[0] || null;
}
const codeOf = (e) => (e && e.code) || 'changed';

// 쓰기 직전에 그 줄을 다시 읽어 합친다. 처음 읽은 뒤 updated_at 이 바뀌었으면 새로 읽은 줄로 한 번 더 합친다
// (선생님이 그사이 체크한 것을 덮지 않는다). compute(cur) → {row, changed} | null
async function writeMerged(db, table, id, sid, compute) {
  const r1 = id ? await db.get(table, id) : null;
  let m = compute(r1 ? r1.data : null);
  if (!m || !m.changed) return m;
  if (id && r1) {
    const r2 = await db.get(table, id);
    if (r2 && r2.updated_at !== r1.updated_at) { m = compute(r2.data); if (!m || !m.changed) return m; }
  }
  await db.upsert(table, m.row.id, m.row, sid);
  return m;
}

// 한 번 돌기. 돌려주는 값 {ok, by, res, errors, words?}
//   ctx: {db, site:{class5(body), readingn(body)}, now(), by:'cron'|'teacher', full, budgetMs}
export async function runSync(ctx) {
  const { db, site, by } = ctx;
  const now = ctx.now || Date.now;
  const t0 = now(), today = kstDay(t0), at = new Date(t0).toISOString();
  const budget = +ctx.budgetMs || 85000;
  const res = { c5done: 0, newHw: 0, moved: 0, removed: 0, renamed: 0, rnBooks: 0, newLib: 0, other: [] };
  const errors = [];
  let cfg = {};
  try { cfg = (await db.getSetting('extSyncAt')) || {}; } catch (e) { cfg = {}; }
  if (typeof cfg !== 'object' || !cfg) cfg = {};
  const stus = (await db.select('students', 'select=id,data')).map((r) => r.data).filter((s) => s && !s._deleted && !s.inactive && s.ext);
  // ── 클래스5 — 지난번에 시간이 모자라 멈춘 학생부터 ──
  const c5 = stus.filter((s) => /^\d+$/.test(String(s.ext.class5Idx || '')));
  let start = (cfg.resume && +cfg.resume.c5) || 0; if (start >= c5.length) start = 0;
  let resume = null;
  for (let k = 0; k < c5.length; k++) {
    const i = (start + k) % c5.length, s = c5[i];
    if (now() - t0 > budget) { resume = { c5: i }; errors.push({ source: 'class5', code: 'later' }); break; }
    try {
      const list = (await db.select('assignments', 'select=id,data,updated_at&sid=eq.' + encodeURIComponent(s.id))).map((r) => r.data);
      const old = c5AssignOf(list);
      const from = shift(today, -(ctx.full ? EXT_FULL_BACK : EXT_BACK_DAYS)), to = shift(today, EXT_AHEAD_DAYS);
      const lines = (old && old.schedule) || [];
      let rows = [], gone = [], complete = true;
      for (const [pf, pt] of extParts(from, to)) {
        // full 이면 known 을 비운다 — 앞날 과제를 통째로 다시 읽어 같은 hwIdx 의 이름 바뀜도 잡는다
        const known = {};
        if (!ctx.full) lines.forEach((x) => { if (x && x.hwIdx && x.date >= pf && x.date <= pt) known[x.hwIdx] = (x.c5e == null ? -1 : x.c5e); });
        let f = pf, guard = 0, first = true, more = false;
        while (guard++ < 30) {
          if (now() - t0 > budget) { more = true; break; }
          const kn = {}; Object.keys(known).forEach((h) => { const ln = lines.find((x) => String(x.hwIdx) === h); if (!ln || ln.date >= f) kn[h] = known[h]; });
          const d = await site.class5({ studentIdx: String(s.ext.class5Idx), from: f, to: pt, known: kn });
          rows = rows.concat(d.rows || []);
          if (first) { gone = gone.concat(d.gone || []); first = false; }
          more = !!(d.more && d.next);
          if (!more) break;
          f = d.next;
        }
        if (more) complete = false;
      }
      let merged = null;
      const m = await writeMerged(db, 'assignments', old && old.id, s.id, (cur) => {
        const mm = M.ppExtMergeClass5(cur || { sid: s.id }, rows, gone, today, { from, to, complete });
        const a = mm.assign;
        if (mm.created) { a.id = (old && old.id) || uidLike(now(), 'c5'); a.sid = s.id; }
        // 새로 끝난 줄 — 단어는 서버에서 쌓지 않는다. 앱이 열릴 때 그 몫만 쌓도록 표시만 (vocabAt 은 비워 둔다)
        const ids = new Set(mm.newlyDone.map((x) => String(x.hwIdx)));
        a.schedule.forEach((x) => { if (ids.has(String(x.hwIdx)) && !x.vocabAt) x.vocabNew = true; });
        merged = mm;
        return { row: a, changed: mm.changed, mm };
      });
      if (merged) {
        res.c5done += merged.stats.done; res.newHw += merged.stats.newHw; res.moved += merged.stats.moved;
        res.removed += merged.stats.removed; res.renamed += merged.stats.renamed || 0;
        merged.other.forEach((o) => res.other.push({ date: o.date, book: o.book, unit: o.unit, why: o.why }));
        // 교재 목록(textbooks via class5)
        const a = (m && m.row) || merged.assign;
        const tbs = (await db.select('textbooks', 'select=id,data,updated_at&sid=eq.' + encodeURIComponent(s.id))).map((r) => r.data);
        for (const tb of M.ppExtC5Books(tbs, a, s.id, null, today)) {
          if (!tb.bookId) {
            const g = await db.select('global_textbooks', 'select=id,title:data->>title,type:data->>type&data->>title=eq.' + encodeURIComponent(tb.title) + '&limit=3');
            const hit = g.find((x) => x && x.type !== 'library');
            if (hit) tb.bookId = hit.id;
          }
          if (!tb.id) tb.id = uidLike(now(), 'tb');
          await db.upsert('textbooks', tb.id, tb, s.id);
        }
      }
    } catch (e) { errors.push({ source: 'class5', code: codeOf(e) }); }
  }
  // ── 리딩앤 (계정 하나 = 학생 한 명) ──
  const rn = stus.find((s) => s.ext.readingn === true);
  let words;
  if (rn && !(now() - t0 > budget)) {
    try {
      const reads = (await db.select('readings', 'select=id,data,updated_at&sid=eq.' + encodeURIComponent(rn.id))).map((r) => r.data).filter((x) => x && !x._deleted);
      // 평소: 지난 31일이 걸친 달 · 전체: 가장 이른 리딩앤 기록 달부터 13달씩
      let firstMonth = ym(shift(today, -31));
      if (ctx.full) { const e = reads.filter((r) => r.via === 'readingn' && r.date).map((r) => r.date).sort()[0]; firstMonth = ym(e || shift(today, -EXT_FULL_BACK)); }
      const months = []; let cur = firstMonth + '-01';
      while (ym(cur) <= ym(today) && months.length < 60) { months.push(ym(cur)); cur = shift(cur, 32).slice(0, 8) + '01'; }
      const since = +cfg.rnWordsSince || 0;
      let days = [], wl = [];
      for (let i = 0; i < months.length; i += 13) {
        const d = await site.readingn({ months: months.slice(i, i + 13), wordsSince: since });
        days = days.concat(d.days || []); if (!i) wl = d.words || [];
      }
      // 원서 DB — 읽은 책과 맞는 줄만 (rnId·제목). 제목은 느슨하게 견주므로 원서 줄의 이름·시리즈만 받아 와 합친다
      const lib = (await db.select('global_textbooks', 'select=id,title:data->>title,series:data->>series,subSeries:data->>subSeries,rnId:data->>rnId,wordCount:data->>wordCount,coverUrl:data->>coverUrl,del:data->>_deleted&data->>type=eq.library'))
        .filter((x) => x && x.title && x.del !== 'true').map((x) => ({ id: x.id, title: x.title, series: x.series || '', subSeries: x.subSeries || '', rnId: x.rnId || '', wordCount: +x.wordCount || 0, coverUrl: x.coverUrl || '' }));
      const tbs = (await db.select('textbooks', 'select=id,data,updated_at&sid=eq.' + encodeURIComponent(rn.id))).map((r) => r.data);
      const asg = (await db.select('assignments', 'select=id,data,updated_at&sid=eq.' + encodeURIComponent(rn.id))).map((r) => r.data);
      const m = M.ppExtMergeReadingn({ sid: rn.id, readings: reads, textbooks: tbs, library: lib, assigns: asg, cards: [] }, days, [], today);
      for (const L of m.library) await db.upsert('global_textbooks', L.id, L, null);
      // 이미 있는 원서 줄은 비어 있는 rnId · wordCount · coverUrl 만 — 다른 칸은 덮지 않는다
      for (const L of m.libraryUpd) {
        const full = await db.get('global_textbooks', L.id); if (!full || !full.data) continue;
        const d0 = full.data, next = { ...d0 }; let ch = false;
        ['rnId', 'wordCount', 'coverUrl'].forEach((k) => { if (!d0[k] && L[k]) { next[k] = L[k]; ch = true; } });
        if (ch) await db.upsert('global_textbooks', L.id, next, null);
      }
      for (const r of m.readings) { r.id = r.id || uidLike(now(), 'rd'); await db.upsert('readings', r.id, r, rn.id); }
      for (const r of m.readingsUpd) await db.upsert('readings', r.id, r, rn.id);
      for (const t of m.textbooks) { t.id = t.id || uidLike(now(), 'tb'); await db.upsert('textbooks', t.id, t, rn.id); }
      for (const t of m.textbooksUpd) await db.upsert('textbooks', t.id, t, rn.id);
      // 리딩앤 숙제 줄 — 그 줄을 다시 읽어 합친다
      for (const a of m.assigns) {
        await writeMerged(db, 'assignments', a.id, rn.id, (cur) => {
          if (!cur) return null;
          const mm = M.ppExtMergeReadingn({ sid: rn.id, readings: [], textbooks: [], library: [], assigns: [cur], cards: [] }, days, [], today);
          return mm.assigns.length ? { row: mm.assigns[0], changed: true } : null;
        });
      }
      res.rnBooks += m.stats.books; res.newLib += m.stats.newLib;
      // 단어는 쌓지 않는다 — 선생님 단추로 돌 때만 응답에 실어 보내 앱이 쌓는다 (rnWordsSince 는 앱이 고친다)
      if (by === 'teacher') words = wl.filter((w) => +w.registeredAt > since);
    } catch (e) { errors.push({ source: 'readingn', code: codeOf(e) }); }
  }
  const ok = !errors.filter((e) => e.code !== 'later').length;
  // 기록 — logs 에 type 'extsync' 한 줄 · 최근 30개만 (넘는 줄은 휴지통으로)
  try {
    const id = uidLike(t0, 'xs');
    await db.upsert('logs', id, { id, sid: '_ext', type: 'extsync', at, by, res: { ...res, other: res.other.length }, errors }, '_ext');
    const old = (await db.select('logs', 'select=id,data,updated_at&data->>type=eq.extsync&order=updated_at.desc&limit=200'))
      .map((r) => r.data).filter((x) => x && !x._deleted).sort((x, y) => String(y.at || '').localeCompare(String(x.at || '')));
    for (const x of old.slice(LOG_KEEP)) await db.upsert('logs', x.id, { ...x, _deleted: true, deletedAt: at }, '_ext');
  } catch (e) { /* 기록이 안 돼도 맞춘 것은 그대로 */ }
  try {
    let latest = cfg; try { latest = (await db.getSetting('extSyncAt')) || cfg; } catch (e) { latest = cfg; }
    const next = { ...latest, by, tried: at, ok, failStreak: ok ? 0 : (+latest.failStreak || 0) + 1, rnWordsSince: latest.rnWordsSince };
    if (ok) next.at = at;
    if (resume) next.resume = resume; else delete next.resume;
    if (!ok) next.why = (errors.find((e) => e.code !== 'later') || {}).code || '';
    else delete next.why;
    await db.setSetting('extSyncAt', next);
  } catch (e) { /* 다음 실행이 다시 적는다 */ }
  const out = { ok, by, res, errors };
  if (words) out.words = words;
  return out;
}

// 요청 한 건 — {run:true}(선생님 토큰) · {cron:true}(헤더 x-cron-secret = 시크릿 EXT_CRON_SECRET)
//   deps: {checkTeacher() → {ok,status}, db, site, now, budgetMs}
export async function handleRun(body, header, env, deps) {
  const b = body || {};
  let by;
  if (b.cron === true) {
    const sec = String((env && env.EXT_CRON_SECRET) || '');
    const got = String(header('x-cron-secret') || '');
    if (!sec || got.length !== sec.length || got !== sec) return { status: 401, body: { error: 'auth' } };
    by = 'cron';
  } else if (b.run === true) {
    const who = await deps.checkTeacher();
    if (!who || !who.ok) return { status: (who && who.status) || 401, body: { error: 'auth' } };
    by = 'teacher';
  } else return { status: 400, body: { error: 'bad' } };
  if (!deps.db) return { status: 200, body: { ok: false, by, error: 'nosecret' } };
  const out = await runSync({ db: deps.db, site: deps.site, now: deps.now, by, full: b.full === true, budgetMs: deps.budgetMs });
  return { status: 200, body: out };
}

// 서비스 키로 PostgREST 를 부르는 DB (함수 안에서만). 키는 이 안에서만 쓴다.
export function restDb(url, key, fetchFn) {
  const base = String(url || '').replace(/\/+$/, '') + '/rest/v1/';
  const H = { apikey: key, Authorization: 'Bearer ' + key };
  const call = async (path, init) => {
    const r = await fetchFn(base + path, { ...(init || {}), headers: { ...H, ...((init && init.headers) || {}) } });
    if (!r.ok) { const e = new Error('db ' + r.status); e.code = 'db'; throw e; }
    const t = await r.text();
    return t ? JSON.parse(t) : null;
  };
  return {
    select: async (table, q) => (await call(table + '?' + q)) || [],
    get: async (table, id) => ((await call(table + '?select=id,data,updated_at&id=eq.' + encodeURIComponent(id) + '&limit=1')) || [])[0] || null,
    upsert: async (table, id, data, sid) => {
      const row = { id, data, updated_at: new Date().toISOString() };
      if (sid) row.sid = sid;
      await call(table, { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(row) });
    },
    getSetting: async (k) => { const d = (await call('settings?key=eq.' + encodeURIComponent(k) + '&select=value&limit=1')) || []; return d[0] ? d[0].value : null; },
    setSetting: async (k, value) => {
      await call('settings', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: k, value, updated_at: new Date().toISOString() }) });
    },
  };
}
