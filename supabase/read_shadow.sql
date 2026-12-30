-- Page & Pencil — 청독과 섀도잉 (feat/read-shadow, 2026-12-30)
-- 실행: Todd 승인 뒤 Aside 가 Supabase 대시보드 → SQL Editor 에 통째로 붙여넣고 Run.
-- 여러 번 실행해도 안전하다 (create ... if not exists · drop policy if exists · on conflict).
--
-- 만드는 것: 표 셋(read_packs · read_pack_access · read_progress) · 비공개 버킷 read-pack · 그 정책.
-- 건드리지 않는 것: 기존 표의 줄 · 칸 · 정책. 공개 키(anon)에게는 정책을 하나도 주지 않는다.
-- 판별식은 auth_step1.sql 의 public.pp_is_teacher() · public.pp_my_sid() 를 그대로 쓴다.
--
-- ── 되돌리기 (이 파일이 만든 것만 지운다 — 버킷 안의 파일도 함께 사라진다) ──
--   drop policy if exists rs_obj_teacher      on storage.objects;
--   drop policy if exists rs_obj_student_read on storage.objects;
--   delete from storage.objects where bucket_id = 'read-pack';
--   delete from storage.buckets where id = 'read-pack';
--   drop table if exists public.read_progress;
--   drop table if exists public.read_pack_access;
--   drop table if exists public.read_packs;

-- ── 1. 표 셋 — 다른 표와 같은 꼴(id · data jsonb · sid · updated_at) ──────────
-- read_packs        한 줄에 책 한 권. id = 묶음 key, data = 묶음 자료(챕터 · 문장 · 파일 경로)
-- read_pack_access  어느 학생에게 어느 묶음을 열었나. id = sid || '|' || 묶음 key, data = { pack }
-- read_progress     학생의 하루 기록. id = sid || '|' || 날짜 || '|' || 묶음 key
create table if not exists public.read_packs (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  sid text,
  updated_at timestamptz not null default now()
);
create table if not exists public.read_pack_access (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  sid text,
  updated_at timestamptz not null default now()
);
create table if not exists public.read_progress (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  sid text,
  updated_at timestamptz not null default now()
);
create index if not exists read_pack_access_sid on public.read_pack_access (sid);
create index if not exists read_progress_sid on public.read_progress (sid);

alter table public.read_packs       enable row level security;
alter table public.read_pack_access enable row level security;
alter table public.read_progress    enable row level security;

-- 공개 키에는 표 권한부터 없다. 로그인한 사람(authenticated)의 줄은 아래 정책이 가른다.
revoke all on table public.read_packs, public.read_pack_access, public.read_progress from anon;
grant select, insert, update, delete on table public.read_packs, public.read_pack_access, public.read_progress to authenticated;

-- ── 2. read_packs — 읽기: 선생님 · 그 묶음이 열린 학생 / 쓰기: 선생님만 ─────────
drop policy if exists rs_packs_teacher on public.read_packs;
create policy rs_packs_teacher on public.read_packs for all to authenticated
  using (public.pp_is_teacher()) with check (public.pp_is_teacher());
drop policy if exists rs_packs_student_read on public.read_packs;
create policy rs_packs_student_read on public.read_packs for select to authenticated
  using (exists (select 1 from public.read_pack_access a
                 where a.sid = public.pp_my_sid() and a.data ->> 'pack' = read_packs.id));

-- ── 3. read_pack_access — 읽기: 선생님 · 본인 / 쓰기: 선생님만 ────────────────
drop policy if exists rs_access_teacher on public.read_pack_access;
create policy rs_access_teacher on public.read_pack_access for all to authenticated
  using (public.pp_is_teacher()) with check (public.pp_is_teacher());
drop policy if exists rs_access_self_read on public.read_pack_access;
create policy rs_access_self_read on public.read_pack_access for select to authenticated
  using (sid = public.pp_my_sid());

-- ── 4. read_progress — 읽기 · 쓰기: 본인 줄(열린 묶음만) · 선생님 ───────────────
drop policy if exists rs_progress_teacher on public.read_progress;
create policy rs_progress_teacher on public.read_progress for all to authenticated
  using (public.pp_is_teacher()) with check (public.pp_is_teacher());
drop policy if exists rs_progress_self on public.read_progress;
create policy rs_progress_self on public.read_progress for all to authenticated
  using (sid = public.pp_my_sid())
  with check (sid = public.pp_my_sid()
              and exists (select 1 from public.read_pack_access a
                          where a.sid = public.pp_my_sid() and a.data ->> 'pack' = read_progress.data ->> 'pack'));

-- ── 5. 비공개 버킷 read-pack — 경로 <묶음 key>/tracks/… · <묶음 key>/clips/… ──────
-- public = false: 공개 주소로는 열리지 않는다. 앱은 학생 토큰으로 서명 주소(2시간)를 받아 재생한다.
insert into storage.buckets (id, name, public)
  values ('read-pack', 'read-pack', false)
  on conflict (id) do update set public = false;

-- 올리기 · 고치기 · 지우기 · 읽기: 선생님 (이 버킷만)
drop policy if exists rs_obj_teacher on storage.objects;
create policy rs_obj_teacher on storage.objects for all to authenticated
  using (bucket_id = 'read-pack' and public.pp_is_teacher())
  with check (bucket_id = 'read-pack' and public.pp_is_teacher());
-- 읽기(서명 주소 받기 포함): 경로의 첫 마디가 자기에게 열린 묶음인 학생
drop policy if exists rs_obj_student_read on storage.objects;
create policy rs_obj_student_read on storage.objects for select to authenticated
  using (bucket_id = 'read-pack'
         and exists (select 1 from public.read_pack_access a
                     where a.sid = public.pp_my_sid()
                       and a.data ->> 'pack' = (storage.foldername(name))[1]));
