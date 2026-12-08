# Grad. — 졸업가운 사이즈 조사

학생이 **반·번호**를 입력하면 이름이 자동으로 표시되고, **사이즈**를 골라 제출합니다.
관리자 페이지(`admin.html`)에서 결과를 반·번호 순 표로 보고 엑셀로 내려받습니다.

- 화면: GitHub Pages (`index.html`, `admin.html`)
- 저장·이름 조회: Supabase (`supabase/schema.sql`)
- 명렬표와 관리자 비밀번호는 이 저장소에 없습니다. Supabase DB에만 둡니다.
  테이블은 모두 잠겨 있고, 학생은 "한 명 이름 조회"와 "제출"만, 전체 결과는 비밀번호 확인 후에만 볼 수 있습니다.

## 설정 순서 (처음 한 번)

### 1. Supabase 프로젝트 만들기
1. https://supabase.com 에 가입하고 **New project**를 만듭니다 (무료, Region은 Seoul 권장).

### 2. SQL 한 번 실행
1. 왼쪽 메뉴 **SQL Editor → New query**.
2. `supabase_설정_전체.sql` 파일 내용을 전부 붙여 넣고 **Run**.
   (테이블·함수 생성 + 3학년 명렬표 259명 + 관리자 비밀번호까지 한 번에 들어갑니다.
   이 파일은 개인정보가 있어 GitHub에 올라가지 않습니다.)

### 3. 사이트에 Supabase 연결
1. **Project Settings → Data API**에서 Project URL, **API Keys**에서 `anon`(또는 `publishable`) 키를 복사합니다.
   `service_role`/`secret` 키는 절대 넣지 마세요.
2. `config.js`의 `SUPABASE_URL`, `SUPABASE_KEY` 값을 바꿔 커밋합니다.

### 4. GitHub Pages 켜기
저장소 **Settings → Pages → Branch: `main` / `(root)` → Save**.

- 학생용: `https://<계정>.github.io/<저장소>/`
- 관리자용: `https://<계정>.github.io/<저장소>/admin.html`

## 참고
- 같은 반·번호로 다시 제출하면 기존 응답이 수정됩니다.
- 관리자 표에는 미응답 학생도 함께 나옵니다. 엑셀 파일에는 `응답결과`, `집계`(사이즈별 수량·반별 응답 수) 두 시트가 들어갑니다.
- 관리자 비밀번호를 10분 안에 10번 틀리면 10분간 잠깁니다.
- 비밀번호 변경: SQL Editor에서
  `update admin_config set pw_hash = extensions.crypt('새비밀번호', extensions.gen_salt('bf'));`
- 응답 초기화: `delete from responses where true;`
- Supabase 무료 프로젝트는 일주일간 사용이 없으면 일시 정지됩니다. 조사 기간 중에는 문제없고, 정지되면 대시보드에서 Restore를 누르면 됩니다.
