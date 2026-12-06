# 선생님 구글 로그인 켜기 (2026-12-06)

앱의 첫 화면 → 선생님 → **[Google 계정으로 로그인]** 단추가 동작하려면 아래를 **한 번** 해 둡니다.
값(클라이언트 비밀번호 등)은 이 문서에 적지 않습니다.

앱은 구글에서 돌아온 계정이 **선생님(`app_metadata.role = 'teacher'`)일 때만** 선생님 화면을 엽니다.
다른 구글 계정으로 들어오면 '이 구글 계정은 선생님 계정이 아니에요' 를 보이고 그 세션을 끊습니다.

---

## 1. 구글 쪽 — OAuth 클라이언트 만들기

```
Google Cloud Console → API 및 서비스 → 사용자 인증 정보 → [사용자 인증 정보 만들기] → OAuth 클라이언트 ID
  애플리케이션 유형        웹 애플리케이션
  승인된 리디렉션 URI      https://pznpcewwdsbxwibpnapn.supabase.co/auth/v1/callback
```

처음이면 'OAuth 동의 화면' 을 먼저 만들라고 나옵니다 — 외부, 앱 이름만 넣고 저장하면 됩니다
(테스트 사용자에 선생님 구글 이메일을 넣어 두면 '확인되지 않은 앱' 심사 없이 바로 씁니다).

만든 뒤 나오는 **클라이언트 ID** 와 **클라이언트 보안 비밀번호** 를 2번에 붙여 넣습니다.

## 2. Supabase 쪽 — 구글 켜기

```
Supabase 대시보드 → Authentication → Sign In / Providers → Google
  Enable                      켜기
  Client ID                   (1번의 클라이언트 ID)
  Client Secret               (1번의 보안 비밀번호)
```

```
Authentication → URL Configuration → Redirect URLs 에 추가
  https://page-and-pencil.github.io/page-pencil/**
```
(`/page-pencil/` 로도, `/page-pencil/index.html` 로도 열리므로 끝에 `**` 를 붙여 둘 다 받습니다.
앱은 지금 열린 주소로 돌아오게 요청합니다.)

## 3. 선생님 계정과 잇기

- 구글 이메일이 **선생님 계정 이메일(jikgyeol@gmail.com)과 같으면** Supabase 가 같은 계정에
  구글을 이어 붙입니다. 선생님 표식(`role: teacher`)이 그대로라 바로 선생님으로 들어옵니다.
- **다른 구글 이메일**로 들어오고 싶으면, 한 번 그 구글로 로그인해 계정이 생기게 한 뒤
  SQL Editor 에서 그 계정에 선생님 표식을 넣습니다 (이메일은 실제 것으로 바꿔서):

```sql
update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"teacher"}'::jsonb
 where email = '선생님이_쓰는_구글_이메일';
```

## 4. 확인

1. 앱 첫 화면 → 선생님 → [Google 계정으로 로그인] → 구글 계정 고르기
2. 앱으로 돌아와 선생님 화면이 열리면 끝. 주소창에 `#access_token=…` 이 남지 않아야 합니다(앱이 지운다).
3. '이 구글 계정은 선생님 계정이 아니에요' 가 나오면 3번의 표식을 넣습니다.
4. '구글 로그인을 마치지 못했어요' 가 나오면 1·2번의 리디렉션 주소를 다시 확인합니다.
