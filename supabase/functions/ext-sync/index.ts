// Page & Pencil — 클래스5·리딩앤 기록 읽기 (2026-11-28)
//
// 왜: 두 사이트 모두 공개 API 가 없고, 앱 화면(github.io)에서는 다른 출처·로그인 쿠키 때문에 직접 부를 수 없다.
//     이 함수가 선생님 대신 로그인해서 '읽기만' 하고, 합치기·저장은 앱(utils.js ppExtMerge*)이 한다.
//     이 함수는 DB 에 아무것도 쓰지 않는다.
//
// 시크릿 (함수 시크릿으로만 — 저장소·settings 표·화면·로그·응답 어디에도 넣지 않는다):
//   C5_ID, C5_PW   클래스5 선생님 계정
//   RN_ID, RN_PW   리딩앤 계정 (계정 하나 = 학생 한 명)
//   C5_BASE        (선택) 클래스5 선생님 사이트 주소. 기본값은 아래 DEFAULT_C5_BASE (www 없는 주소 — 쿠키가 따로다)
//   EXT_ALLOWED_ORIGINS (선택) 쉼표 구분. 기본 https://page-and-pencil.github.io
//   SUPABASE_URL / SUPABASE_ANON_KEY — 플랫폼이 넣어 준다 (선생님 토큰 확인에 쓴다)
//   SUPABASE_SERVICE_ROLE_KEY — 플랫폼이 넣어 준다 (run 모드에서 DB 를 읽고 쓴다 · 2026-12-06)
//   EXT_CRON_SECRET — 새 시크릿 (하루 두 번 pg_cron 이 헤더 x-cron-secret 으로 보낸다 · 2026-12-06)
// 쿠키·accessKey 는 함수 안에서만 쓰고 응답·로그에 넣지 않는다.
//
// 부를 수 있는 사람: 선생님으로 로그인한 토큰만 (auth.js). anon 키만으로는 401.
//
// 입력 (POST JSON):
//   {probe:true}  → {ok:true, class5:bool, readingn:bool}  (시크릿이 있는지만 — 바깥 사이트를 부르지 않는다)
//   {source:'class5', studentIdx, from, to, known}
//       → {rows:[{date,hwIdx,book,unit,progress,clear,lastAt,acnt,ecnt}], gone:[hwIdx…], more, next}
//   {source:'readingn', months:['YYYY-MM',…], wordsSince}
//       → {days:[{date,books:[{title,series,level,stages,completed}]}], words:[{word,registeredAt}]}
//   실패: {error:'login'|'changed'|'blocked'|'timeout'|'bad'|'nosecret', source}
//   {run:true[, full:true]}  선생님 토큰 · {cron:true[, full:true]} + 헤더 x-cron-secret (2026-12-06 feat/ext-auto)
//       → 두 사이트를 읽고 merge.js 로 합쳐 DB 에 쓴다 (run.js)
//       → {ok, by:'cron'|'teacher', res:{c5done,newHw,moved,removed,renamed,rnBooks,newLib,other:[…]}, errors:[{source,code}], words?}
//       cron 시크릿이 없거나 다르면 401

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { checkTeacher } from "./auth.js";
import { handleRun, restDb } from "./run.js";
import {
  ExtError, monthsBetween, c5SessKey, c5LoginOk, c5IsLoginPage, parseC5Calendar, parseC5Detail, planC5,
  rnAccessKey, parseRnHistory, parseRnWords,
} from "./parse.js";

const DEFAULT_ORIGINS = ["https://page-and-pencil.github.io"];
const DEFAULT_C5_BASE = "https://class5.co.kr";            // 2026-11-28 Aside 확인 (www 도 열리지만 쿠키가 따로다)
const RN_API = "https://api.readingn.com/api/v2";
const DETAIL_MAX = 60;          // 한 번에 상세 60날까지
const GAP_MS = 150;             // 요청 사이 150ms
const TIMEOUT_MS = 15000;
const UA = "Mozilla/5.0 (PagePencil ext-sync)";

const env = (k: string) => Deno.env.get(k) || "";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const cors = (origin: string) => ({
  "Access-Control-Allow-Origin": origin || "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (o: unknown, status: number, origin: string) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors(origin), "Content-Type": "application/json" } });

// ── 바깥 요청 한 겹 — 시간 초과·막힘을 까닭으로 나눈다 ──
async function get(url: string, init: RequestInit, source: string): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(url, { ...init, redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    const n = String((e && (e as Error).name) || "");
    throw new ExtError(/Timeout|Abort/i.test(n) ? "timeout" : "blocked", source);
  }
  if (r.status === 403 || r.status === 429 || r.status >= 500) throw new ExtError("blocked", source);
  return r;
}

// 쿠키 한 통 (함수 안에서만 — 응답에 넣지 않는다)
class Jar {
  m = new Map<string, string>();
  take(r: Response) {
    // Deno 의 Headers 는 getSetCookie 를 준다
    // deno-lint-ignore no-explicit-any
    const list: string[] = (r.headers as any).getSetCookie ? (r.headers as any).getSetCookie() : [r.headers.get("set-cookie") || ""];
    list.filter(Boolean).forEach((c) => {
      const kv = c.split(";")[0]; const i = kv.indexOf("=");
      if (i > 0) this.m.set(kv.slice(0, i).trim(), kv.slice(i + 1).trim());
    });
  }
  header() { return [...this.m].map(([k, v]) => k + "=" + v).join("; "); }
}

// ── 클래스5 ──
async function class5(body: Record<string, unknown>) {
  const ID = env("C5_ID"), PW = env("C5_PW");
  if (!ID || !PW) throw new ExtError("nosecret", "class5");
  const base = (env("C5_BASE") || DEFAULT_C5_BASE).replace(/\/+$/, "");
  const sidx = String(body.studentIdx || "");
  const from = String(body.from || ""), to = String(body.to || "");
  if (!/^\d{1,12}$/.test(sidx) || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) throw new ExtError("bad", "class5");
  const months = monthsBetween(from, to);
  if (!months.length || months.length > 13) throw new ExtError("bad", "class5");
  const known: Record<string, number> = {};
  const kin = (body.known && typeof body.known === "object") ? body.known as Record<string, unknown> : {};
  Object.keys(kin).slice(0, 2000).forEach((k) => { known[String(k)] = +(kin[k] as number) || 0; });

  const jar = new Jar();
  const H = () => ({ "User-Agent": UA, Cookie: jar.header() });
  // 1) 로그인 — GET /login 의 sess_key 와 쿠키 → POST /login/proc
  const g = await get(base + "/login", { headers: H() }, "class5");
  jar.take(g);
  const sess = c5SessKey(await g.text());
  await sleep(GAP_MS);
  const form = new URLSearchParams({ sess_key: sess, redirect: "", login_id: ID, login_pwd: PW });
  const p = await get(base + "/login/proc", {
    method: "POST", body: form.toString(),
    headers: { ...H(), "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest" },
  }, "class5");
  jar.take(p);
  if (!c5LoginOk(await p.text())) throw new ExtError("login", "class5");
  // 2) 달력 — 걸친 달마다
  const cal: { date: string; hwIdx: string; acnt: number; ecnt: number }[] = [];
  for (const m of months) {
    await sleep(GAP_MS);
    const r = await get(base + "/homeworks?d=" + m, { headers: H() }, "class5");
    if (r.status >= 300 && r.status < 400) throw new ExtError("login", "class5");
    cal.push(...parseC5Calendar(await r.text(), sidx));
  }
  // 3) 바뀐 날만 상세
  const plan = planC5(cal, known, from, to, DETAIL_MAX);
  const cnt = new Map(cal.map((c) => [c.date + "|" + c.hwIdx, c]));
  const rows = [];
  for (const d of plan.dates) {
    await sleep(GAP_MS);
    const r = await get(base + "/movie/reportHomework/" + sidx + "/" + d, { headers: H() }, "class5");
    const html = await r.text();
    if (c5IsLoginPage(html)) throw new ExtError("login", "class5");
    for (const x of parseC5Detail(html, d)) {
      const c = cnt.get(d + "|" + x.hwIdx);
      rows.push({ ...x, acnt: c ? c.acnt : 0, ecnt: c ? c.ecnt : 0 });
    }
  }
  return { rows, gone: plan.gone, more: plan.more, next: plan.next };
}

// ── 리딩앤 ──
async function readingn(body: Record<string, unknown>) {
  const ID = env("RN_ID"), PW = env("RN_PW");
  if (!ID || !PW) throw new ExtError("nosecret", "readingn");
  const months = (Array.isArray(body.months) ? body.months : []).map(String).filter((m) => /^\d{4}-\d{2}$/.test(m)).slice(0, 13);
  if (!months.length) throw new ExtError("bad", "readingn");
  const since = +(body.wordsSince as number) || 0;
  const l = await get(RN_API + "/user/login", {
    method: "POST",
    headers: { "User-Agent": UA, "Content-Type": "application/json" },
    body: JSON.stringify({ userId: ID, password: PW, encrypted: false, deviceId: "tapas_portal_web", model: "web", os: "web" }),
  }, "readingn");
  const lj = await l.json().catch(() => null);
  const key = rnAccessKey(lj);
  if (!l.ok || !key) throw new ExtError("login", "readingn");
  const H = { "User-Agent": UA, accessKey: key };
  const days = [];
  for (const m of months) {
    await sleep(GAP_MS);
    const [y, mo] = m.split("-");
    const r = await get(RN_API + "/statistics/reading/history/" + y + "/" + (+mo), { headers: H }, "readingn");
    if (r.status === 401) throw new ExtError("login", "readingn");
    days.push(...parseRnHistory(await r.json().catch(() => null), +y, +mo));
  }
  await sleep(GAP_MS);
  const w = await get(RN_API + "/user/word", { headers: H }, "readingn");
  if (w.status === 401) throw new ExtError("login", "readingn");
  const words = parseRnWords(await w.json().catch(() => null), since);
  return { days, words };
}

serve(async (req) => {
  const originRaw = req.headers.get("origin") || "";
  const origin = originRaw === "null" ? "" : originRaw;
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return json({ error: "bad" }, 405, origin);
  const allowed = (env("EXT_ALLOWED_ORIGINS").split(",").map((s) => s.trim()).filter(Boolean));
  const allow = allowed.length ? allowed : DEFAULT_ORIGINS;
  if (!allow.includes("*") && origin && !allow.includes(origin)) return json({ error: "blocked" }, 403, origin);

  let body: Record<string, unknown>;
  try { const raw = await req.text(); if (raw.length > 64 * 1024) return json({ error: "bad" }, 413, origin); body = JSON.parse(raw || "{}"); }
  catch { return json({ error: "bad" }, 400, origin); }
  const teacher = () => checkTeacher(req.headers.get("authorization"), { url: env("SUPABASE_URL"), anonKey: env("SUPABASE_ANON_KEY") }, fetch);

  // run · cron — 서버에서 맞추고 쓴다 (선생님 토큰 또는 cron 시크릿)
  if (body.run === true || body.cron === true) {
    const svc = env("SUPABASE_SERVICE_ROLE_KEY");
    try {
      const out = await handleRun(body, (k: string) => req.headers.get(k), { EXT_CRON_SECRET: env("EXT_CRON_SECRET") }, {
        checkTeacher: teacher,
        db: svc ? restDb(env("SUPABASE_URL"), svc, fetch) : null,
        site: { class5, readingn },
        now: Date.now,
        budgetMs: 85000,
      });
      return json(out.body, out.status, origin);
    } catch (e) {
      // 로그에는 까닭 이름만
      console.log("ext-sync run fail", e instanceof ExtError ? e.code : "changed");
      return json({ ok: false, error: "changed" }, 200, origin);
    }
  }

  const who = await teacher();
  if (!who.ok) return json({ error: "auth" }, who.status, origin);

  if (body.probe === true) {
    return json({ ok: true, class5: !!(env("C5_ID") && env("C5_PW")), readingn: !!(env("RN_ID") && env("RN_PW")) }, 200, origin);
  }
  const source = body.source === "readingn" ? "readingn" : (body.source === "class5" ? "class5" : "");
  if (!source) return json({ error: "bad", source: "" }, 400, origin);
  try {
    const out = source === "class5" ? await class5(body) : await readingn(body);
    return json(out, 200, origin);
  } catch (e) {
    const code = e instanceof ExtError ? e.code : "changed";
    // 로그에는 까닭 이름만 — 응답 본문·쿠키·키를 남기지 않는다
    console.log("ext-sync fail", source, code);
    return json({ error: code, source }, 200, origin);
  }
});
