/**
 * 졸업가운 사이즈 조사 — 백엔드 (Google Apps Script)
 *
 * 구글 시트 탭
 *   명렬표 : A열 반, B열 번호, C열 이름 (1행은 제목)
 *   응답   : 처음 제출될 때 자동 생성
 * 스크립트 속성
 *   ADMIN_PASSWORD : 관리자 비밀번호 (프로젝트 설정 → 스크립트 속성)
 */
const ROSTER_SHEET = '명렬표';
const ANSWER_SHEET = '응답';
const HEADERS = ['반', '번호', '이름', '사이즈', '응답시각'];
const SIZES = ['XXS', 'XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL'];

function doGet() {
  return json_({ ok: true, service: 'gown-survey' });
}

function doPost(e) {
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    switch (req.action) {
      case 'lookup': return json_(lookup_(req.cls, req.num));
      case 'submit': return json_(submit_(req.cls, req.num, req.size));
      case 'results': return json_(results_(req.password));
      default: return json_({ ok: false, error: '알 수 없는 요청입니다.' });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** 명렬표 시트를 { '반-번호': 이름 } 으로 읽음 (5분 캐시) */
function roster_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('roster');
  if (hit) return JSON.parse(hit);
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ROSTER_SHEET);
  if (!sh) throw new Error('"명렬표" 시트가 없습니다.');
  const map = {};
  const last = sh.getLastRow();
  if (last >= 2) {
    sh.getRange(2, 1, last - 1, 3).getValues().forEach(function (r) {
      const c = Number(r[0]), n = Number(r[1]), name = String(r[2]).trim();
      if (c && n && name) map[c + '-' + n] = name;
    });
  }
  cache.put('roster', JSON.stringify(map), 300);
  return map;
}

function answerSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(ANSWER_SHEET);
  if (!sh) {
    sh = ss.insertSheet(ANSWER_SHEET);
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function findRow_(sh, cls, num) {
  const last = sh.getLastRow();
  if (last < 2) return -1;
  const vals = sh.getRange(2, 1, last - 1, 2).getValues();
  for (let i = 0; i < vals.length; i++) {
    if (Number(vals[i][0]) === cls && Number(vals[i][1]) === num) return i + 2;
  }
  return -1;
}

/** 학생: 반·번호 → 이름 (그 학생 한 명의 이름만 돌려줌) */
function lookup_(cls, num) {
  cls = Number(cls); num = Number(num);
  const name = roster_()[cls + '-' + num];
  if (!name) return { ok: false, notFound: true };
  return { ok: true, name: name, answered: findRow_(answerSheet_(), cls, num) > 0 };
}

/** 학생: 응답 저장 (같은 반·번호는 덮어씀) */
function submit_(cls, num, size) {
  cls = Number(cls); num = Number(num);
  const name = roster_()[cls + '-' + num];
  if (!name) return { ok: false, error: '명렬표에 없는 반·번호입니다.' };
  if (SIZES.indexOf(size) < 0) return { ok: false, error: '사이즈를 선택해 주세요.' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = answerSheet_();
    const row = findRow_(sh, cls, num);
    const now = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');
    const data = [cls, num, name, size, now];
    if (row > 0) sh.getRange(row, 1, 1, data.length).setValues([data]);
    else sh.appendRow(data);
    return { ok: true, name: name, size: size, updated: row > 0 };
  } finally {
    lock.releaseLock();
  }
}

/** 관리자: 명렬표 전체 + 응답 (반·번호 순) */
function results_(password) {
  const pw = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD');
  if (!pw) return { ok: false, error: '스크립트 속성에 ADMIN_PASSWORD가 설정되지 않았습니다.' };
  if (String(password) !== pw) return { ok: false, error: '비밀번호가 올바르지 않습니다.' };
  const answers = {};
  const sh = answerSheet_();
  const last = sh.getLastRow();
  if (last >= 2) {
    sh.getRange(2, 1, last - 1, HEADERS.length).getDisplayValues().forEach(function (r) {
      answers[Number(r[0]) + '-' + Number(r[1])] = { size: r[3], time: r[4] };
    });
  }
  const rows = Object.keys(roster_()).map(function (k) {
    const p = k.split('-'), a = answers[k] || {};
    return { cls: Number(p[0]), num: Number(p[1]), name: roster_()[k], size: a.size || '', time: a.time || '' };
  }).sort(function (a, b) { return a.cls - b.cls || a.num - b.num; });
  return { ok: true, rows: rows, sizes: SIZES };
}
