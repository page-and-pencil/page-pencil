// 검사 묶음 — run.js 와 README 의 표가 **여기 하나**에서 나온다.
//
//   core    배포 때마다 돈다            node tests/run.js
//   live    실제 서버를 읽는다           node tests/run.js live   (한 번에 하나 · 500 이면 한 번 더)
//   legacy  고치면 쓸 수 있는 옛 검사    node tests/run.js legacy (기본으로 돌지 않는다)
//   retired tests/retired/ 로 옮겼다     run.js 가 돌리지 않는다
//
// 검사를 새로 만들면 여기에 한 줄 적는다. 적지 않으면 run.js 가 돌릴 때 알려 준다.
// w = 무엇을 보는지 한 줄 · why = (legacy·retired 면) 왜 안 도는지
const GROUPS = ['core', 'live', 'legacy', 'retired'];
const TESTS = {
  'verify_1107.js': { g: 'legacy', w: '2026-11-07 1부 검증. 실DB 쓰기 전부 차단(GET/HEAD 만 통과).', why: '가짜 자료로는 안 맞는다 — 교재가 잡힌 학생은 단원도 미리 선택됨  — 0명 중 0명' },
  'verify_1107b.js': { g: 'core', w: '건너뛴 두 항목(1-6-1 화면 · 1-6-3 프롬프트)을 캐시에만 넣은 가짜 기록으로 확인.' },
  'verify_acts.js': { g: 'core', w: '수업 중 활동 칩 (C) — 가짜 반·가짜 수업만 쓴다. 실제 반 데이터는 건드리지 않는다.' },
  'verify_auth.js': { g: 'legacy', w: 'B-2 병행 로그인 검증. 실DB 쓰기 전부 차단. login 함수는 가짜로 응답한다.', why: '가짜 자료로는 안 맞는다 — page.evaluate: ReferenceError: K is not defined' },
  'verify_auth2.js': { g: 'core', w: '11/8 2차 — 진입점·선로딩·보스·응원문구·공지읽음·선생님 세션. 실DB 쓰기 전부 차단.' },
  'verify_auto.js': { g: 'legacy', w: '1) 자료 DB 칸별 스크롤  2) 동형 자동 저장  3) 지문 길이 지시', why: '가짜 자료로는 안 맞는다 — TypeError: Cannot read properties of undefined (reading ’id’)' },
  'verify_bk1.js': { g: 'retired', w: '밀린 항목 11가지 점검 — 전부 더미 데이터 + 가짜 서버 (실DB·실AI 안 씀)', why: '도우미 fake_server.js 가 저장소 밖(임시 폴더)에 있어 돌지 않는다' },
  'verify_cap.js': { g: 'legacy', w: '음성 비용 장치 검증 (ⓑ 자동 상한 · ⓒ 선생님 버튼 · 서버 429 · ⓓ 출판사 음원).', why: '가짜 자료로는 안 맞는다 — page.evaluate: TypeError: Cannot read properties of undefined (reading' },
  'verify_cats.js': { g: 'legacy', w: '자료실 구분 3개(원서 오디오·교재 음원·교재 단어/워크시트) + 원서는 듣기가 위 — 실제 카탈로그 6,518행으로 확인', why: '가짜 자료로는 안 맞는다 — page.evaluate: TypeError: Cannot read properties of undefined (reading' },
  'verify_cheer.js': { g: 'core', w: '응원 문구·칭찬 배너가 학생 화면에 제때 뜨는지' },
  'verify_dlg.js': { g: 'legacy', w: '대화문 화자 표기 검증. 실데이터는 읽기만(저장 0), 더미 교재는 끝나면 휴지통.', why: '가짜 자료로는 안 맞는다 — 대화문으로 판정된 단원이 있다  — 0단원' },
  'verify_dash_plain.js': { g: 'core', w: '대시보드 꼴 — 상자·그림자·색 아이콘 칸 0, 바탕 다섯 이하·굵기 400·600, 머리 요약·숫자 줄(수업 있는 날·없는 날), 이번 주 숙제 표·반별 진도 막대·공지 한 줄, 390 2x2 — 가짜 서버만 · 수업 기록 열기(클래스 탭)·숙제 세기 한 곳(대시보드=캘린더=학생 띠)' },
  'verify_dupword.js': { g: 'core', w: 'syncVocabCards 중복 방지 검증 — 목업(서버 쓰기 차단)' },
  'verify_eb.js': { g: 'legacy', w: '기출·자료실 확인 — 표가 아직 없으므로 exam_bank REST 를 가짜로 받아 준다(실 DB 접근 0)', why: '가짜 자료로는 안 맞는다 — 목록에 30건이 보인다  — 23건 · 23개 / 전체 30개 · "보기 mopyeong 2026-7" 문제지정답' },
  'verify_eb2.js': { g: 'legacy', w: '2차 확인 — 탭 이름 ’자료실’ · 기타 자료 묶음 · 합쳐진 폴더 · 시리즈 거르기 (실제 카탈로그 6,074행)', why: '가짜 자료로는 안 맞는다 — page.evaluate: TypeError: Cannot read properties of undefined (reading' },
  'verify_eb_big.js': { g: 'core', w: '실제 분량(6,139행)으로 — 전송량·속도·화면' },
  'verify_egress.js': { g: 'core', w: 'egress 다이어트 동작 검증 — 교재 라이트 동기화의 정상·예외 경로. 쓰기는 전부 차단.' },
  'verify_egress2.js': { g: 'core', w: '로그인 1회당 전송량 — 교재를 다시 받지 않는지 확인 (읽기만)' },
  'verify_failstate.js': { g: 'core', w: '저장 실패 상태 — ’저장 실패 · 다시 저장’ 이 뜨고, 눌러서 다시 저장하면 되살아난다' },
  'verify_fit.js': { g: 'legacy', w: '이번에 바꾼 UI 네 곳의 가로 넘침 측정 (320 / 390 / 1440). 실DB 쓰기 차단.', why: '가짜 자료로는 안 맞는다 — 설정 탭 (ElevenLabs 카드)  넘침 0px · 밖으로 ntab right=368 / ntab-ico right=322' },
  'verify_fit2.js': { g: 'core', w: '점수 탭 ②③④ 와 설정 탭을 320 / 390 / 1440 에서 측정. 실DB 쓰기 차단.' },
  'verify_five.js': { g: 'legacy', w: '도장·원서 중복·리딩앤 탭·배지·레벨 뱃지 검증. 실데이터 GET 만, 쓰기 전부 차단.', why: '가짜 자료로는 안 맞는다 — readings 줄 수보다 권수가 적다(같은 책을 한 권으로)  — 0줄 → 0권' },
  'verify_fix3.js': { g: 'legacy', w: '확인 — ① 자료실 듣기(드라이브 재생기 하나씩) ② 동형 ② 원문 지문은 저장 막기', why: '가짜 자료로는 안 맞는다 — ⑨ ② 원문 지문 — 저장 단추 숨김 · 안내 보임 — 이 묶음은 이 기기에만 보관돼요 (원문 지문) — 인쇄로 쓰세요.' },
  'verify_flow.js': { g: 'core', w: 'Page & Pencil — ’같은 사실은 한 곳에서’ 점검 (node verify_flow.js)' },
  'verify_gifts.js': { g: 'core', w: '선물(상품) 알림이 선생님·학생 화면에 새지 않는지 · 390px 넘침' },
  'verify_goal.js': { g: 'core', w: '학습 목표 제거 · 학습 방향 유지 확인. 실DB 쓰기 차단.' },
  'verify_guided.js': { g: 'core', w: '만들기(마법사) 점검 — 가짜 문항만 쓴다. 실제 학생 데이터·기출 원문은 쓰지 않는다.' },
  'verify_hw.js': { g: 'legacy', w: '매일 반복 클래스5 넣기 + 숙제 삭제 검증. 실DB 쓰기는 전부 차단(화면·캐시만 확인).', why: '가짜 자료로는 안 맞는다 — 오늘 할 일에 클래스5 카드  —  ✨ 가온아, 잘했어! 오늘 할 일 끝! 🎉 오늘 할 일 다 했어요! 참 잘했어요 👏 🎉 숙' },
  'verify_hw3.js': { g: 'core', w: '① 마감일 없는 반복 숙제 ② 캘린더에서 리딩앤·원서읽기 한 칩 ③ 클래스5 색 복구. 실DB 쓰기 차단.' },
  'verify_hwedit.js': { g: 'core', w: '숙제 자유 수정 검증 — 날짜별 일정 줄 수정·삭제·추가, 완료 표시 보존, 구분 직접 입력.' },
  'verify_hwsync.js': { g: 'legacy', w: '1) 학생/학부모 숙제 완료 표시 일치  2) 과제 할당 교재명 검색. 읽기만, 쓰기 전부 차단.', why: '가짜 자료로는 안 맞는다 — ’리딩앤 원서 읽기’(오늘 완료)가 양쪽에서 완료  — 없음' },
  'verify_ib.js': { g: 'core', w: '문제 은행 — 화면·흐름 확인. AI 와 DB 는 모두 가짜. 진짜 돈·실DB 를 쓰지 않는다.' },
  'verify_ib2.js': { g: 'core', w: '2차 확인 — 난도 규칙 보강 · 지문 묶음(setId) 카드 · 덮어쓰기 가져오기 · 표 없음 상태' },
  'verify_ir.js': { g: 'core', w: '시험지 풀이·채점·결과 — 전부 가짜 서버. AI 는 부르지 않는다.' },
  'verify_ir2.js': { g: 'core', w: '2차 확인 — 자체 시험 영역별·다시 풀기·듣기 대본·표 없음 가드·줄 휴지통·완료 옆 점수·sid·학생 화면 회귀' },
  'verify_iso.js': { g: 'core', w: '동형 문제 — 화면·흐름 확인 (AI 는 가짜 응답으로, 저장도 가짜로 — 진짜 돈·DB를 쓰지 않는다)' },
  'verify_iso_student.js': { g: 'core', w: '학생 화면 — 배정된 동형 문제가 ’문제만’ 보이는지 (정답·해설은 안 보여야 한다)' },
  'verify_isocards.js': { g: 'core', w: '동형 — 유형 설계 카드 (가짜 AI · 가짜 서버). 기출 원문은 쓰지 않는다.' },
  'verify_item.js': { g: 'core', w: 'Page & Pencil — 자료실·문제 은행 잇기 점검 (node verify_item.js)' },
  'verify_itemid.js': { g: 'core', w: '문항 id 가 ’행 id’ 로 들어오는지 — data 안에 id 가 없는 문항으로만 확인한다 (가짜 서버)' },
  'verify_kspell.js': { g: 'retired', w: 'P2 뜻 쓰기(kspell) 검증. 더미 학생만.', why: '더미 학생·교재 줄을 **실제 서버에 넣어** 확인하는 방식 — 읽기까지 막은 뒤로는 돌 수 없다. 가짜 표로 다시 써야 한다' },
  'verify_limited.js': { g: 'core', w: '서버 제한(402·읽기만 됨·일시 정지) — 띠·보기 전용·기기 자료로 열기' },
  'verify_library.js': { g: 'core', w: '라이브러리 (lib_books · lib_text) — 가짜 데이터만. 출판사 원문·학생 데이터는 쓰지 않는다.' },
  'verify_link.js': { g: 'core', w: 'Page & Pencil — ’다음 교재 하나로 잇기’ 점검 (node verify_link.js)' },
  'verify_live_eb.js': { g: 'live', w: '라이브 확인 — 배포된 페이지가 진짜 Supabase 뷰에서 자료실을 받아오는지 (읽기만 한다)', why: '실제 서버·배포된 페이지를 읽어야 한다 (PP_ALLOW_LIVE_READ=1)' },
  'verify_live_fix3.js': { g: 'live', w: '라이브 확인 — 자료실 듣기(드라이브 재생기 하나씩) · 동형 탭 (AI 는 부르지 않는다)', why: '실제 서버·배포된 페이지를 읽어야 한다 (PP_ALLOW_LIVE_READ=1)' },
  'verify_live_ib.js': { g: 'live', w: '진짜 서버로 ’문제 은행’ 탭을 열어 본다 (표는 있고 0줄).', why: '실제 서버·배포된 페이지를 읽어야 한다 (PP_ALLOW_LIVE_READ=1)' },
  'verify_live_song.js': { g: 'live', w: '라이브 노래 화면만 다시 — 광고 프리롤까지 기다린다', why: '실제 서버·배포된 페이지를 읽어야 한다 (PP_ALLOW_LIVE_READ=1)' },
  'verify_live_vocab.js': { g: 'live', w: '라이브 확인 — ① 실학생 학생뷰(체험 모드) 단어 탭에서 외부 호출 수 ② Sing Together 노래 화면', why: '실제 서버·배포된 페이지를 읽어야 한다 (PP_ALLOW_LIVE_READ=1)' },
  'verify_live_vocab2.js': { g: 'live', w: '라이브 확인 — ① 실학생 학생뷰(체험 모드) 단어 탭에서 외부 호출 수 ② Sing Together 노래 화면', why: '실제 서버·배포된 페이지를 읽어야 한다 (PP_ALLOW_LIVE_READ=1)' },
  'verify_lk.js': { g: 'core', w: '학습 세트 · 수업 기록 단원 자료 · 홈 시험 대비 — 전부 가짜 서버' },
  'verify_lk2.js': { g: 'retired', w: '학습 세트 다듬기 확인 — 실제 ’중학영어 2 (동아 윤정미) Lesson 5’ 본문으로', why: '앞선 검사가 임시 폴더에 남긴 파일(l5.json)을 읽는다 — 혼자 돌지 못한다' },
  'verify_match.js': { g: 'legacy', w: 'P2-1 검증. 실데이터 GET 만, 쓰기 전부 차단. 저장 없음.', why: '가짜 자료로는 안 맞는다 — 요즘 초등 영단어 2 단원 30개  — -1개 · totalUnits -1' },
  'verify_merge3.js': { g: 'legacy', w: '병합 뒤 3가지 확인: 복습 탭 단원 수 · 구간 표시 · 뜻 쓰기 #6·#17', why: '가짜 자료로는 안 맞는다 — 복습 탭 Smart Listening 1.1 단원 12개  — undefined' },
  'verify_meta.js': { g: 'retired', w: '단어 탭 외부 호출 검증. 실데이터 저장 0. 외부 요청은 전부 가로채서 센다.', why: '도우미 meta_dummy.js 가 저장소 밖(임시 폴더)에 있어 돌지 않는다' },
  'verify_p1.js': { g: 'retired', w: 'P1 검증 — 더미 학생으로만. 실학생 행에는 쓰지 않는다.', why: '더미 학생·교재 줄을 **실제 서버에 넣어** 확인하는 방식 — 읽기까지 막은 뒤로는 돌 수 없다. 가짜 표로 다시 써야 한다' },
  'verify_p1b.js': { g: 'retired', w: 'P1 검증 2 — 스펠·선택지·중간 이탈·별표. 더미 학생만.', why: '더미 학생·교재 줄을 **실제 서버에 넣어** 확인하는 방식 — 읽기까지 막은 뒤로는 돌 수 없다. 가짜 표로 다시 써야 한다' },
  'verify_p1c.js': { g: 'retired', w: '일부만 풀고 결과로 간 경우 — 안 푼 카드가 바뀌지 않는지, 저장 건수가 줄었는지', why: '더미 학생·교재 줄을 **실제 서버에 넣어** 확인하는 방식 — 읽기까지 막은 뒤로는 돌 수 없다. 가짜 표로 다시 써야 한다' },
  'verify_p1d.js': { g: 'legacy', w: '실학생은 ’보기만’ — 체험 모드(미리보기)로 들어가 저장 0건을 확인', why: '가짜 자료로는 안 맞는다 — 체험 모드로 들어갔다 (실학생 기록 보호)' },
  'verify_p22.js': { g: 'retired', w: 'P2-2·P2-3 검증. 교재 편집기는 더미 교재로만, 실학생은 보기만.', why: '더미 학생·교재 줄을 **실제 서버에 넣어** 확인하는 방식 — 읽기까지 막은 뒤로는 돌 수 없다. 가짜 표로 다시 써야 한다' },
  'verify_p245.js': { g: 'legacy', w: 'P2-4(ppReviewCover) · P2-5(단원 점검) 검증. 읽기만, 저장 0건.', why: '가짜 자료로는 안 맞는다 — 요즘2 Unit 5 → Unit 1~4 · 36단어' },
  'verify_p3.js': { g: 'retired', w: 'P3 스피드 테스트 검증. 더미 학생만. 실학생에는 쓰지 않는다.', why: '더미 학생·교재 줄을 **실제 서버에 넣어** 확인하는 방식 — 읽기까지 막은 뒤로는 돌 수 없다. 가짜 표로 다시 써야 한다' },
  'verify_p3box.js': { g: 'retired', w: '시험 ⑥ — 같은 날 중복 반영을 **양방향**으로, box 숫자까지 확인. 더미 학생만.', why: '더미 학생·교재 줄을 **실제 서버에 넣어** 확인하는 방식 — 읽기까지 막은 뒤로는 돌 수 없다. 가짜 표로 다시 써야 한다' },
  'verify_p4.js': { g: 'retired', w: 'P4 누적 오답 4주 복습 검증. 더미 학생만.', why: '더미 학생·교재 줄을 **실제 서버에 넣어** 확인하는 방식 — 읽기까지 막은 뒤로는 돌 수 없다. 가짜 표로 다시 써야 한다' },
  'verify_p5.js': { g: 'retired', w: 'P5 복습 게임 검증. 더미 학생(p1dummy0001)만 건드린다.', why: '더미 학생·교재 줄을 **실제 서버에 넣어** 확인하는 방식 — 읽기까지 막은 뒤로는 돌 수 없다. 가짜 표로 다시 써야 한다' },
  'verify_p5b.js': { g: 'retired', w: 'P5 추가 확인: ① 세션 0건 → ’0일 · 0분’  ② 리포트 게임 한 줄  ③ kspGrade 끝말(조깅/빠르다)', why: '더미 학생·교재 줄을 **실제 서버에 넣어** 확인하는 방식 — 읽기까지 막은 뒤로는 돌 수 없다. 가짜 표로 다시 써야 한다' },
  'verify_p6.js': { g: 'retired', w: 'P6 리포트·설정·리셋 검증. 더미 학생/숙제만.', why: '더미 학생·교재 줄을 **실제 서버에 넣어** 확인하는 방식 — 읽기까지 막은 뒤로는 돌 수 없다. 가짜 표로 다시 써야 한다' },
  'verify_p7.js': { g: 'retired', w: 'P7 문장 학습 검증. 더미 학생·더미 교재만 건드린다. 실학생은 읽기만.', why: '도우미가 저장소 밖에 있고, 더미 학생·교재 줄을 **실제 서버에 넣어** 확인하는 방식 — 읽기까지 막은 뒤로는 돌 수 없다. 가짜 표로 다시 써야 한다' },
  'verify_noleftbar.js': { g: 'core', w: '한쪽에만 굵은 색 선 금지 — 파일의 border-left 2px 이상·inset 띠 0곳, 화면 27곳의 왼쪽 막대 0, 숙제 줄 체크 네모가 영역 색 — 가짜 서버만' },
  'verify_paint.js': { g: 'core', w: '실제로 ’칠해진’ 파랑·남색·보라만 찾는다 — 계산된 스타일 기준. 소스에 남아 있어도 덮여 있으면 제외.' },
  'verify_paper.js': { g: 'legacy', w: '단어 시험지 새 양식 검증. 실데이터 GET 만, 쓰기 전부 차단.', why: '가짜 자료로는 안 맞는다 — page.evaluate: TypeError: Cannot read properties of undefined (reading' },
  'verify_pb.js': { g: 'core', w: '시험지 만들기 + 문제 은행 보완 — 전부 가짜 서버. AI 는 부르지 않는다.' },
  'verify_polish.js': { g: 'core', w: '시험지 다듬기 확인 — 배점·쪽 번호(PDF)·인쇄 단추 자리·장문 묶음·복제/기기 삭제' },
  'verify_pl_tabs1.js': { g: 'core', w: '숙제·테스트 탭도 대시보드 꼴 — 그림자·그림 문자·굵기·바탕·누름 자리·한쪽 선, 숫자 줄 거르기·오늘 숙제 체크·⋯ 메뉴, 테스트 기록 먼저·입력 접기·고치기 — 가짜 서버만' },
  'verify_pl_tabs2.js': { g: 'core', w: '학생 탭도 대시보드 꼴 — 고르면 목록 320px·패널 넓게, 탭 여덟 한 줄, 머리 ⋯(학생뷰·학부모뷰·단어 체험), 요약 교재 여정 줄·수업 날짜 줄·⋯, 탭마다 그림자·그림 문자·굵기·바탕·누름 자리 — 가짜 서버만' },
  'verify_print.js': { g: 'legacy', w: '월간 리포트 인쇄 미리보기 — 리브랜딩 뒤 이름·색 확인. 실DB 쓰기 차단, 저장 버튼 안 누름.', why: '가짜 자료로는 안 맞는다 — 머리글·바닥글이 직결영어  — 0곳' },
  'verify_r1.js': { g: 'legacy', w: '프롬프트 1·2 수정 검증. 실DB 쓰기 전부 차단.', why: '가짜 자료로는 안 맞는다 — 진도 없으면 다른 프롬프트로 보냄' },
  'verify_r2.js': { g: 'legacy', w: '프롬프트 4 수정 검증. 실DB 쓰기 차단.', why: '가짜 자료로는 안 맞는다 — page.evaluate: ReferenceError: process is not defined' },
  'verify_r3.js': { g: 'core', w: '프롬프트 5~8 수정 검증. 실DB 쓰기 전부 차단.' },
  'verify_r4.js': { g: 'core', w: '프롬프트 6 — 메시지 보내기 상태(sent)와 단추 되돌림' },
  'verify_r5.js': { g: 'legacy', w: '프롬프트 7·8 — 보완 필요 라벨 · 시험지 창 교재 기본값 · 단원 차례', why: '가짜 자료로는 안 맞는다 — 시험지 창에 교재 기본값  — 교재 선택 (새 단어 없이 복습만 낼 수도 있어요)' },
  'verify_sandbox.js': { g: 'legacy', w: '1) 도장판 정리  2) 체험 모드(학생 기록 보존)  3) 도장은 전부 완료한 날만.', why: '가짜 자료로는 안 맞는다 — page.evaluate: TypeError: Cannot read properties of undefined (reading' },
  'verify_scores.js': { g: 'core', w: 'A부 학부모 점수 탭 검증 — 블록 조합 5가지 + 390px 캡처. 실DB 쓰기 전부 차단.' },
  'verify_scroll.js': { g: 'core', w: '스크롤 점검 — 화면보다 긴 내용이 **휠로 끝까지 닿는가** · 갇힌 칸 0 (선생님·교재·문제·학생 패널·학생·학부모·창 58 × 네 크기)' },
  'verify_shelf.js': { g: 'legacy', w: '학생 복습 탭 ’수업 교재 복습’ 검증 — 실데이터 GET 만, 쓰기 전부 차단.', why: '가짜 자료로는 안 맞는다 — 책장에 Read It! 30-1 가 있다' },
  'verify_snap.js': { g: 'legacy', w: '스냅샷 부팅 — 역할·학생이 바뀔 때 다른 사람 데이터가 보이지 않는지, 로그아웃이 스냅샷을 지우는지,', why: '가짜 자료로는 안 맞는다 — 교재 전체를 받지 않음  — 2.6KB' },
  'verify_song.js': { g: 'retired', w: 'feat/song-player 확인 — 선생님 화면에서 노래 모드. 가사 글자는 찍지 않는다(줄 수만).', why: '더미 학생·교재 줄을 **실제 서버에 넣어** 확인하는 방식 — 읽기까지 막은 뒤로는 돌 수 없다. 가짜 표로 다시 써야 한다' },
  'verify_song2.js': { g: 'legacy', w: '2차 확인 — ① 학생 복습 화면 히어로에 노래 ② 단어 누르면 노래 잠깐 멈춤', why: '가짜 자료로는 안 맞는다 — 기록 "Top Of The World" → 교재 단원  — 못 찾음' },
  'verify_song3.js': { g: 'legacy', w: '3차 확인 — ① 단어를 누르면 노래가 멈추고 저절로 다시 틀리지 않는다 ② 히어로는 활동 제외로 돌아갔다', why: '가짜 자료로는 안 맞는다 — page.evaluate: TypeError: Cannot read properties of null (reading ’pla' },
  'verify_split.js': { g: 'core', w: '기출과 교재 나누기 (B) — 가짜 자료줄만 쓴다. 실제 기출 원문은 쓰지 않는다.' },
  'verify_stage.js': { g: 'retired', w: '’어느 스테이지의 첫 시도가 기록이 되는가’ 만 확인. 더미 학생만.', why: '더미 학생·교재 줄을 **실제 서버에 넣어** 확인하는 방식 — 읽기까지 막은 뒤로는 돌 수 없다. 가짜 표로 다시 써야 한다' },
  'verify_stage2.js': { g: 'legacy', w: 'feat/stage-filter 확인 — ① 학습 세트 해석 줄 맞추기 ② 학생 문장 학습 ③ 자료실 수준', why: '실제 교재(중학영어 1~3)의 단원·문장이 있어야 한다 — 가짜 교재로는 못 찾는다' },
  'verify_stu3.js': { g: 'legacy', w: '조건 3 — 스냅샷 부팅 뒤에도 학생 단어장 3단계와 원서 듣기 본문이 온전한지.', why: '가짜 자료로는 안 맞는다 — name: ’TimeoutError’' },
  'verify_trash.js': { g: 'legacy', w: '휴지통 행이 새어 나오는지 검증. 실데이터 GET 만, 쓰기는 전부 차단.', why: '가짜 자료로는 안 맞는다 — 휴지통에 mw4t32s8lzs8 가 있다(withDeleted:true 로는 보임)  — 0건' },
  'verify_trim.js': { g: 'legacy', w: '[1] 학생 화면 완료 숙제 제거 · [2] 번호 없는 Review 연결. 실데이터 쓰기 0.', why: '가짜 자료로는 안 맞는다 — page.evaluate: TypeError: Cannot read properties of undefined (reading' },
  'verify_tts.js': { g: 'core', w: '2-1 tts-proxy 경로 검증. 실DB 쓰기·실제 ElevenLabs·Cloudinary 호출 전부 차단.' },
  'verify_ux1.js': { g: 'core', w: '학부모 수업 탭·빈 탭 · 학생 인사 · 공지 보이는 기간 · 수업 기록 [저장하기] — 가짜 서버만' },
  'verify_ux2.js': { g: 'core', w: '학생 인사·보상·주간 띠·아래 메뉴·단어 탭·복습 탭 · 학부모 수업 탭 순서·알림 권유·지난달 견주기·성장 탭·글자 대비 — 가짜 서버만' },
  'verify_books.js': { g: 'core', w: '교재 3천 권(지어낸 이름) — 우리 교재 고르기·다른 교재 찾기·교재 탭 우리/전체·아직 교재가 아닌 자료 휠·쪽 받기 1,500줄 — 가짜 서버만' },
  'verify_cal.js': { g: 'core', w: '진도 캘린더 — 한 날 칸을 두 층으로(위=수업 알약·아래=숙제 체크 줄) · 밀림 · +n개 · 그날 창 · 390px 점 — 가짜 서버만' },
  'verify_ux4.js': { g: 'core', w: '① 용어(과제·미션→숙제, 옛 말로도 검색, 저장된 값은 그대로) · ② 글자 11px 이상·0.5px 없음·단추 32px·창 폭 넷과 ×·넘침 0·인쇄 꼴 그대로 — 가짜 서버만' },
  'verify_ux5.js': { g: 'core', w: '문제 은행 줄 단추 32px · 그날 창 닫기(Esc·바깥·탭·다른 창) · 좁은 칸 숙 n/m · 작은 누름 자리 · 손가락 기기 · 숙제 표 줄 높이 · 창 아래 단추 — 가짜 서버만' },
  'verify_terms2.js': { g: 'core', w: '말 나누기 — 여기서 보는 것은 테스트(재테스트·자체 테스트), 학교 것은 시험, 종이는 시험지 · 옛 말로도 검색 — 가짜 서버만' },
  'verify_ux3.js': { g: 'core', w: '선생님 대시보드 순서·새로 생긴 것 접기 · 교재·문제 탭 세 묶음 · 설정 묶음 · 과제 표 한 격자 · 820px 수업 기록 · 폰 위 메뉴 띠 · 누름 자리 36px · 단원 칸 · 글자 대비 — 가짜 서버만' },
  'verify_week_planner.js': { g: 'core', w: '주간 플래너 — 처음 값(내일부터 7일)·수업 줄=진도 캘린더 그날 창·숙제 줄=hwDayItems · 순서 체크 · 뒷면 숫자(hwDayCount 합)·이번 주 없음·한마디 없으면 빠짐 · 고치기→인쇄(assignments 0·logs 1)·다시 열면 남음·처음 값으로 · 한 쪽 맞춤(9pt 이상)·14일 두 쪽 · 체크 입력(done·자동·다음 주로·밀림 0) · 앞뒤앞뒤 · 바깥 요청 0 · 820px — 가짜 서버만' },
  'verify_hw_move_past.js': { g: 'core', w: '숙제 줄을 지난 날로도 — 교재형 네 방향(앞날→지난 날 · 지난 날→앞날 · 지난→지난 · 되돌리기 한 글자도 같게 · 확인된 단원 뒤에도 남음 · 하루 세 단원) · 교재형이 아닌 반복 숙제(날짜만 · 같은 날 막음 · 시작일 앞) · auto 는 읽어도 그대로 · 완료·클래스5 못 옮김 · 지난 날 알림 [완료로 표시] · 날짜 창 min 없음 · 숙제 띠 칩 지난 날 0 · 체험 모드 0 · 주간 플래너 · 오늘 고정(수) — 가짜 서버만' },
  'verify_hw_cascade.js': { g: 'core', w: '교재형 숙제 — 한 줄을 옮기면 뒤도 낸 요일대로 함께(앞날→뒤 · 앞 단원보다 앞이면 막고 [그 단원부터] · 지난 줄→오늘 · 앞날→지난 날) · [이 줄만 옮기기] · 쉬기 · 한 단원 더 · 여기부터 다시 깔기 · 미리 완료 당기기 · 기간 규칙 · 핀 많은 옛 숙제 순서 · [되돌리기] 한 글자도 · 하루 · 이틀 뒤 읽기 · 주간 플래너 — 가짜 서버만' },
  'verify_rn_count.js': { g: 'core', w: '리딩앤 원서 읽기 하루 권수 — 맞추기 규칙(n 권 이상이면 done · 덜 읽으면 read · 옛 숙제 그대로 · 손 체크 그대로 · 앱과 함수 폴더 merge.js 같은 글자) · 숙제 내기 칸(리딩앤만 · 처음 값 최근 2주 최빈) · 고치기 3→2 오늘 이후 안 한 줄만 · 캘린더 · 띠 칩 · 지금 하는 숙제 · 숙제 탭 · 플래너 · 수업 기록 · 학생 퀘스트 · 학부모 — 가짜 서버만' },
  'verify_hw_list.js': { g: 'core', w: '학생 → 숙제 — 지금 하는 숙제(밀린 것 → 오늘 → 다음 순 · 머리 n개·오늘·밀린 것 · 오늘 줄 완료 네모만 · 밀린 것 → 그 날 창) · [+ 숙제 내기] 접힘 · 끝난 숙제 접힘(끝난 날 최근 순 5줄) · 숙제 탭 표도 같은 순서 함수 · 1440 스크롤 없이 · 390 넘침 0 · 오늘 고정(수) — 가짜 서버만' },
  'verify_report_brand.js': { g: 'core', w: '학습 리포트 직결영어 모양 — 그림 문자 0 · 둥근 색 상자 0 · 본문 가운뎃점 0 · Noto Serif KR · #00704F 한 곳 · 숫자 띠 다섯 칸 = ppMonthMetrics · ppOrigReads · 없는 값 — 기록 없음 · 이어진 단원 부터 까지 · 떨어진 단원 쉼표 · 원서 12칸 + 이 밖에 n권 · 본문 없으면 선생님 글 없음 · 새로 이룬 배지 · A4 두 쪽 이하 · 전체 기간 · [미리 보기] 는 print 안 부름 · AI 0 — 가짜 서버만' },
  'verify_no_dead_end.js': { g: 'core', w: '막히던 곳 — 활동 칩(수업 기록 없음 → [그 날 수업 기록 만들기] → 저장하면 활동 체크) · 다음 교재 없음 → [교재 등록하기] · 시리즈 없음 → [시리즈 지정] 커서 · 알림 띠 8초 · 책 탭 교재 표 겹친 줄 한 줄 · 정리 휴지통 1건 · 쉬는 교재 접힘 · 다시 쓰기 · 클래스5·숙제·새 줄은 위 · 390 — 가짜 서버만' },
  'verify_orig_one.js': { g: 'core', w: '읽은 원서 한 함수 ppOrigReads — 같은 날 같은 책 한 줄·권/회·처음/다시·원서 DB 제목·출처 넷 · 요약 원서 진도(숫자 띠 = 목록) · 리딩로그 읽은 원서(두 출처 섞임·사진) · 책 탭 한 표(레벨) · 리포트·요약·플래너·학부모 같은 수 — 가짜 서버만' },
  'verify_lib_ensure.js': { g: 'core', w: '원서 DB 에 없는 책 그 자리에서 — ppLibEnsure 차례(원서 DB · 옛 library 표 legacy · Open Library/Google Books lookup · manual · 6초) · 동시에 두 번 한 줄 · 책 탭 새 원서로 넣기·자료에서 가져오기 · CSV 새로 만든 원서 n권 · 리딩로그 bookId · 수업 원서 줄 · 표지 · 정보 찾기 · 표지 없음 칩 · 리딩앤 합치기와 안 겹침 · 앱 열 때 바깥 요청 0 — 가짜 서버·가짜 사이트만' },
  'verify_hw_chips.js': { g: 'core', w: '숙제 칩 — 테두리 알약+체크 네모(바탕 투명·수업 알약과 다름)·범례 · 체크=완료·몸통=메뉴 일곱 · 끌어 옮기기(되돌리기·앞으로 매주 이렇게) · 지난·한·클래스5 줄은 못 끎 · 숙제 띠 · 요일 부품(오늘 이후만·단원 순서·완료 수·수업 없는 날·요일 몫·손 고친 숙제→규칙→hw-flex) · 수정 창·숙제 탭 표·숙제 내기 · 390px — 가짜 서버만' },
  'verify_hw_flex.js': { g: 'core', w: '숙제로 도는 교재 — 여기까지 띠(예정·더·덜·하나씩·키보드) · 저장 한 번에 기록+숙제 다시 깔기(날짜 그대로·연기 줄·밀림 0) · 되돌리기 · 자동 맞춤 카드 0 · dayN·pins · 숙제 줄 메뉴 여섯 · 캘린더 작은 창 · 예정 창 과 수 · 390px — 가짜 서버만' },
  'verify_day_wordbook.js': { g: 'core', w: '그날 단어장 — ppDayWords(쉼표 단원·Review 0·영역 줄) · 그날 창·저장 뒤·단어 테스트 줄·대시보드 단추 · 창(단원 빼기·모두 n개·빈 칸) · 인쇄 꼴(품사·굵게·빈 칸·9.5pt·머리 되풀이·PDF 쪽 수) · 숙제로 남기기(같은 날 한 줄) · 다음 테스트 범위·done — 가짜 서버만' },
  'verify_google_login.js': { g: 'core', w: '선생님 구글 로그인 — 단추 · authorize(provider=google) · 돌아오면 선생님(role teacher)일 때만 선생님 화면, 주소 토큰 지움 · 아닌 계정·취소 안내 — 가짜 응답만' },
  'verify_auth_off.js': { g: 'core', w: '서버 로그인만 (PP_AUTH_FALLBACK=false) — 세 역할 서버 로그인·새로고침 유지 · pp_session 만으로 선생님 화면 안 열림 · 옛 ?pin= 링크 안내(요청 0) · 로그인 실패 까닭 · 갱신 거절 → 첫 화면 한 줄 · 체험 모드 — 가짜 서버만' },
  'verify_pg_adjust.js': { g: 'core', w: '진도 조정 — 리딩도 이 날에서 빼기가 먹음 · 한 과 더·덜(dayUnits) · 이 날 영역 수업 없음(subjOff) · 뒤 과 앞당김 순서 · 목록 보기 · 진도 정돈 — 가짜 서버만' },
  'verify_ext_auto.js': { g: 'core', w: '리딩앤 기록 구체화(parseRnHistory 더 주는 값·ppLibMatch·새 원서 줄·같은 응답 쓰기 0·옛 줄 채우기) · ext_merge.js = 함수 merge.js · run 모드(가짜 DB: 쓰기 1·다시 읽고 합치기·full renamed) · cron 401·비밀값 0 · cron SQL · 앱 단추 {run:true} 1건·숙제 직접 쓰기 0·bad 면 옛 길·vocabNew 단어 한 번·failStreak 알림 · 리딩로그·학부모·플래너·칩 — 가짜 서버·가짜 함수만' },
  'verify_ext_sync.js': { g: 'core', w: '단어 기록 남기기 — 꺼져도 지난 앱 학습 기록(읽기만) · 단어장 나온 곳·처음 나온 날·출처 거르기 · CSV · hwEndNow 는 끝난 숙제로 · 클래스5·리딩앤 맞추기(parse.js 지어낸 HTML, anon 401, 합치는 규칙 ①~⑥·리딩앤, 단추→결과 한 줄, 6시간, 404 준비 중, 비밀값 0) — 가짜 서버·가짜 함수 응답만' },
  'verify_word_test_first.js': { g: 'core', w: '단어는 수업에서 테스트로 — 앱 단어 학습 끄기(값 없으면 꺼짐: 학생 카드 학습·퀴즈·알림 0, 단어 숙제는 몫·밀림·완료율에서 빠지고 끝난 숙제에 남음, 세 화면 숫자 같음, on 이면 전과 같음) · 수업 기록의 단어 테스트 줄 — 가짜 서버만' },
  'verify_visible.js': { g: 'core', w: 'Page & Pencil — ’설정한 것이 보이는가’ 점검 (node verify_visible.js)' },
  'verify_vocab2.js': { g: 'legacy', w: '넣은 어휘 반복 숙제가 학생·학부모 화면에 제대로 뜨는지. 읽기만, 쓰기 전부 차단.', why: '가짜 자료로는 안 맞는다 — 어휘 반복 숙제 2건이 보인다  — 0건' },
};

const fs = require('fs');
const path = require('path');
function retired() {
  const d = path.join(__dirname, 'retired');
  try { return fs.readdirSync(d).filter(f => /^verify_.*\.js$/.test(f)).sort(); } catch (e) { return []; }
}
// README 의 표 (node tests/run.js --readme)
function markdown(all) {
  const names = [...new Set((all || Object.keys(TESTS)).concat(Object.keys(TESTS)))].sort();
  const out = ['| 검사 | 묶음 | 무엇을 보는지 | 왜 안 도는지 |', '| --- | --- | --- | --- |'];
  GROUPS.forEach(g => names.filter(f => (TESTS[f] || {}).g === g).forEach(f => {
    const t = TESTS[f];
    out.push('| `' + f.replace(/\.js$/, '') + '` | ' + g + ' | ' + (t.w || '') + ' | ' + (t.why || '') + ' |');
  }));
  return out.join('\n');
}
module.exports = { GROUPS, TESTS, retired, markdown };
