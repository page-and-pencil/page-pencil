-- Page & Pencil — 클래스5·리딩앤 하루 두 번 저절로 맞추기 (2026-12-06 feat/ext-auto)
-- 실행: Aside 가 SQL Editor 에서. 앱 저장소의 다른 코드는 이 파일을 읽지 않는다.
--
-- 매일 22:30 · 06:30 (한국 시각) 에 함수 ext-sync 에 {cron:true} 를 보낸다. 일요일 22:30 은 {cron:true, full:true}.
-- pg_cron 은 UTC 로 돈다 — 22:30 KST = 13:30 UTC (같은 날) · 06:30 KST = 21:30 UTC (전날).
--
-- 비밀값은 이 파일에 적지 않는다. 실행하기 전에 아래 자리표시 두 개를 바꿔 넣는다 (바꾼 글은 저장소에 올리지 않는다):
--   <<EXT_CRON_SECRET>>  함수 시크릿 EXT_CRON_SECRET 과 같은 값 (supabase secrets set EXT_CRON_SECRET=...)
--   <<ANON_KEY>>         프로젝트 anon(공개) 키 — 함수의 JWT 확인(verify_jwt)을 지나기 위한 것.
--                        ⚠️ 짐작: 함수를 --no-verify-jwt 로 올렸다면 Authorization 줄은 없어도 된다.
-- 함수는 x-cron-secret 이 없거나 다르면 401 을 준다.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 같은 이름의 일정이 있으면 먼저 지운다 (다시 실행해도 하나씩만)
select cron.unschedule(jobid) from cron.job where jobname in ('ext-sync-night','ext-sync-night-full','ext-sync-morning');

-- 월~토 22:30 KST — 평소
select cron.schedule('ext-sync-night', '30 13 * * 1-6', $job$
  select net.http_post(
    url := 'https://pznpcewwdsbxwibpnapn.supabase.co/functions/v1/ext-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', '<<EXT_CRON_SECRET>>',
      'Authorization', 'Bearer <<ANON_KEY>>',
      'apikey', '<<ANON_KEY>>'),
    body := '{"cron":true}'::jsonb,
    timeout_milliseconds := 120000);
$job$);

-- 일요일 22:30 KST — 전체 다시 맞추기 (클래스5 앞날 과제를 통째로 다시 읽고, 리딩앤은 가장 이른 기록 달부터)
select cron.schedule('ext-sync-night-full', '30 13 * * 0', $job$
  select net.http_post(
    url := 'https://pznpcewwdsbxwibpnapn.supabase.co/functions/v1/ext-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', '<<EXT_CRON_SECRET>>',
      'Authorization', 'Bearer <<ANON_KEY>>',
      'apikey', '<<ANON_KEY>>'),
    body := '{"cron":true,"full":true}'::jsonb,
    timeout_milliseconds := 120000);
$job$);

-- 매일 06:30 KST (= 전날 21:30 UTC) — 평소
select cron.schedule('ext-sync-morning', '30 21 * * *', $job$
  select net.http_post(
    url := 'https://pznpcewwdsbxwibpnapn.supabase.co/functions/v1/ext-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', '<<EXT_CRON_SECRET>>',
      'Authorization', 'Bearer <<ANON_KEY>>',
      'apikey', '<<ANON_KEY>>'),
    body := '{"cron":true}'::jsonb,
    timeout_milliseconds := 120000);
$job$);

-- ── 일정 보기 ──
-- select jobid, jobname, schedule, active from cron.job where jobname like 'ext-sync%';
-- 최근 실행 결과 (pg_net 응답):
-- select id, status_code, left(content::text, 200) as body, created from net._http_response order by created desc limit 10;
-- 앱 쪽 기록: select data->>'at', data->>'by', data->'res', data->'errors' from logs where data->>'type' = 'extsync' order by updated_at desc limit 10;

-- ── 끄기 ──
-- select cron.unschedule('ext-sync-night');
-- select cron.unschedule('ext-sync-night-full');
-- select cron.unschedule('ext-sync-morning');
