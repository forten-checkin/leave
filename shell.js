/* 포텐 휴가관리 시작 페이지.
   휴가시스템(구글 Apps Script) 화면을 안에 띄우고, 홈 화면 아이콘·로그인 유지·설치 안내·뒤로 가기·공지를 맡습니다.
   아이폰은 다른 주소 안에 뜬 화면의 저장 내용을 앱을 닫을 때 지우므로, 로그인 값을 이 주소의 저장 공간에 둡니다. */
'use strict';
(function () {
  const APP_URL = 'https://script.google.com/macros/s/AKfycbwmX8cUWZYz1fXMaIyQx174y9_MDOH4tcm7nZ5aI9D2hCVXxCN2qzrdgBimHs3cbxt4/exec';
  const APP_ORIGIN = /^https:\/\/[a-z0-9-]+-script\.googleusercontent\.com$/;
  const KEYS = { token: 'timeoff_token', email: 'timeoff_email', guide: 'timeoff_guide_done' };
  const SLOW_MS = 20000;
  const $ = (id) => document.getElementById(id);
  let frame = null, slowTimer = 0, appWin = null, appOrigin = '';

  function read(k) { try { return localStorage.getItem(KEYS[k]) || ''; } catch (e) { return ''; } }
  function write(k, v) {
    try { v ? localStorage.setItem(KEYS[k], v) : localStorage.removeItem(KEYS[k]); } catch (e) { /* 저장이 막힌 브라우저: 이번만 사용 */ }
  }

  /* ===== 여는 화면 ===== */
  function cover(text, retry) {
    $('coverText').textContent = text;
    $('retry').hidden = !retry;
    $('coverBar').hidden = retry;
    $('cover').hidden = false;
  }
  function waitSlow() {
    clearTimeout(slowTimer);
    slowTimer = setTimeout(() => cover(navigator.onLine === false
      ? '인터넷에 연결되어 있지 않습니다.\n연결을 확인한 뒤 다시 열어 주세요.'
      : '여는 데 시간이 걸리고 있습니다.\n계속 열리지 않으면 다시 열기를 눌러 주세요.', true), SLOW_MS);
  }
  function opened() {
    clearTimeout(slowTimer);
    $('cover').hidden = true;
  }
  /* ===== 첫 화면 자료 미리 받기 =====
     화면(약 2초)이 열리는 동안 자료도 함께 받아 기다리는 시간을 줄입니다. 로그인 값은 주소가 아닌 본문으로 보내고,
     받은 자료는 저장하지 않고 휴가 화면에 한 번 넘긴 뒤 버립니다. 실패하면 휴가 화면이 예전처럼 직접 받습니다. */
  let pre = null;
  function preload() {
    const token = read('token');
    pre = null;
    if (!token) return;
    const p = pre = { done: false, asked: false, result: null };
    fetch(APP_URL, { method: 'POST', body: JSON.stringify({ app: 'timeoff-home', call: 'getDashboard', token }), credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((r) => { p.done = true; p.result = r && typeof r.ok === 'boolean' ? r : null; give(); });
  }
  function give() {
    if (!pre || !pre.done || !pre.asked || !appWin) return;
    appWin.postMessage({ app: 'timeoff-home', type: 'dashboard', result: pre.result }, appOrigin);
    pre = null;
  }
  function open() {
    if (frame) frame.remove();
    appWin = null;
    preload();
    want = 0; syncHistory();
    $('guide').hidden = true;
    frame = document.createElement('iframe');
    frame.title = '포텐 휴가관리';
    frame.allow = 'clipboard-read; clipboard-write';
    frame.src = APP_URL;
    cover('휴가관리를 여는 중입니다.', false);
    $('app').appendChild(frame);
    waitSlow();
  }

  /* 메일·텔레그램 링크(?go=…): 열자마자 보여 줄 화면. 주소에서는 지워 새로고침 때 다시 이동하지 않게 함 */
  let go = (/[?&]go=(approval|cancel|comp|history|overtime)(?:&|$)/.exec(location.search) || [])[1] || '';
  if (go && window.top === window) history.replaceState(history.state, '', location.pathname);

  /* ===== 뒤로 가기 =====
     휴가 화면이 '되돌아갈 단계 수'(열린 창, 첫 탭이 아닌 탭)를 알려 주면 그만큼 방문 기록을 쌓아 둡니다.
     뒤로 가기를 누르면 앱이 꺼지는 대신 휴가 화면에 알려 창을 닫거나 첫 탭으로 돌아가게 합니다. */
  let depth = Number(history.state && history.state.depth) || 0, want = 0, moving = 0, shrinkTimer = 0;
  function syncHistory() {
    clearTimeout(shrinkTimer);
    if (moving) return;
    while (depth < want) history.pushState({ depth: ++depth }, '');
    /* 창을 닫자마자 다른 창이 열리는 경우가 있어 잠깐 기다렸다가 줄임 */
    if (depth > want) shrinkTimer = setTimeout(() => {
      moving = setTimeout(() => { moving = 0; }, 1500);
      history.go(want - depth);
    }, 300);
  }
  window.addEventListener('popstate', (e) => {
    clearTimeout(moving); moving = 0;
    depth = Number(e.state && e.state.depth) || 0;
    if (depth < want) {
      want = depth;
      if (appWin) appWin.postMessage({ app: 'timeoff-home', type: 'back', depth }, appOrigin);
    } else syncHistory();
  });

  /* ===== 휴가 화면과 주고받기 ===== */
  /* 메시지를 보낸 창이 우리가 띄운 화면 안에 있는지 확인 */
  function inFrame(w) {
    for (let i = 0; w && frame && i < 5; i++) {
      if (w === frame.contentWindow) return true;
      if (w === w.parent) return false;
      w = w.parent;
    }
    return false;
  }
  window.addEventListener('message', (e) => {
    const d = e.data;
    if (!d || d.app !== 'timeoff' || !APP_ORIGIN.test(e.origin) || !inFrame(e.source)) return;
    if (d.type === 'hello') {
      appWin = e.source; appOrigin = e.origin;
      /* v123부터는 첫 화면이 그려지면 'ready'를 보냄. 그때까지 같은 여는 화면을 유지 */
      if (d.value === 2) {
        if (read('token')) $('coverText').textContent = '휴가 정보를 불러오는 중입니다.';
      } else opened();
      e.source.postMessage({ app: 'timeoff-home', type: 'state', token: read('token'), email: read('email'), preload: !!pre, go }, e.origin);
      if (pre) { pre.asked = true; give(); }
    } else if (d.type === 'ready') {
      opened();
    } else if (d.type === 'depth') {
      want = Math.min(Math.max(Math.floor(Number(d.value)) || 0, 0), 5);
      syncHistory();
    } else if (d.type === 'token' || d.type === 'email') {
      const v = String(d.value || '');
      if (v.length <= 300) write(d.type, v);
    } else if (d.type === 'went') {
      go = '';
    } else if (d.type === 'reload') {
      open();
    }
  });
  $('retry').addEventListener('click', open);

  /* ===== 공지 띠 =====
     notice.json의 message에 글을 넣으면 맨 위에 보입니다(from·until은 한국 시각 '2027-01-05 18:00', 비우면 제한 없음).
     구글 쪽이 멈춰도 보입니다. 누구나 볼 수 있는 파일이므로 이름 등 개인정보는 넣지 않습니다. */
  let noticeAt = 0, noticeClosed = '';
  const korea = (s) => (s ? Date.parse(String(s).trim().replace(' ', 'T') + (/\d:\d/.test(s) ? ':00+09:00' : 'T00:00:00+09:00')) : NaN);
  function loadNotice() {
    noticeAt = Date.now();
    fetch('notice.json?t=' + Math.floor(noticeAt / 60000), { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((n) => {
      const now = Date.now(), text = String((n && n.message) || '').trim();
      const show = text && text !== noticeClosed && !(korea(n.from) > now) && !(korea(n.until) <= now);
      if (show) $('noticeText').textContent = text;
      $('notice').hidden = !show;
    }).catch(() => { /* 공지를 못 읽어도 휴가 화면은 그대로 엽니다 */ });
  }
  $('noticeClose').addEventListener('click', () => { noticeClosed = $('noticeText').textContent; $('notice').hidden = true; });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - noticeAt > 600000) loadNotice(); });

  /* ===== 홈 화면 추가 안내(휴대폰에서 아이콘이 아니라 브라우저로 처음 열었을 때) ===== */
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const kakao = /KAKAOTALK/i.test(ua);
  /* 카카오톡·네이버 등 다른 앱 안에서 열린 화면: 홈 화면 추가 메뉴가 없음 */
  const inApp = kakao || /NAVER\(inapp|Instagram|FBAN|FBAV|\bLine\/|; wv\)/i.test(ua) || (ios && !/Safari\//.test(ua));
  let installEvent = null;

  function steps(list) {
    $('guideSteps').replaceChildren(...list.map(([text, small]) => {
      const li = document.createElement('li');
      li.textContent = text;
      if (small) { const s = document.createElement('small'); s.textContent = small; li.appendChild(s); }
      return li;
    }));
  }
  function guide(kind) {
    const here = location.origin + location.pathname;
    const set = (title, lead, list, note, skip) => {
      $('guideTitle').textContent = title; $('guideLead').textContent = lead; steps(list);
      $('guideNote').textContent = note; $('guideNote').hidden = !note; $('guideSkip').textContent = skip;
    };
    $('guideGo').hidden = true; $('guideAdd').hidden = true;
    if (kind === 'inapp') {
      const name = ios ? '사파리(Safari)' : '인터넷 앱';
      const url = kakao ? 'kakaotalk://web/openExternal?url=' + encodeURIComponent(here)
        : android ? 'intent://' + here.replace(/^https?:\/\//, '') + '#Intent;scheme=https;end' : '';
      set(name + (ios ? '로' : '으로') + ' 열어 주세요', (kakao ? '카카오톡' : '이 앱') + ' 안에서는 홈 화면에 추가할 수 없습니다.',
        url ? [] : [['화면의 ⋯ 또는 나침반 버튼을 누릅니다.'], ["'Safari로 열기' 또는 '브라우저로 열기'를 누릅니다."]],
        '', '여기서 그냥 열기');
      $('guideGo').textContent = ios ? '사파리로 열기' : '인터넷 앱으로 열기';
      if (url) { $('guideGo').href = url; $('guideGo').hidden = false; $('guideLead').textContent += ' 아래 버튼을 눌러 주세요.'; }
    } else if (kind === 'added') {
      set('홈 화면에 추가했습니다', "이제 이 화면을 닫고, 홈 화면의 '포텐 휴가' 아이콘으로 열어 주세요.", [], '', '여기서 계속 쓰기');
    } else if (ios) {
      set('홈 화면에 먼저 추가해 주세요', '아이콘으로 열면 한 번만 로그인하면 됩니다.', [
        ['공유 버튼을 누릅니다.', '네모에서 화살표가 위로 나온 모양입니다. 안 보이면 ⋯ 버튼을 먼저 누르세요.'],
        ["'홈 화면에 추가'를 누릅니다.", '안 보이면 목록을 아래로 내려 보세요.'],
        ["홈 화면의 '포텐 휴가' 아이콘으로 열어 로그인합니다."],
      ], '지금 이 화면에서 로그인하면, 아이콘으로 열 때 한 번 더 로그인해야 합니다.', '추가하지 않고 쓰기');
    } else {
      const last = ["홈 화면의 '포텐 휴가' 아이콘으로 열어 로그인합니다."];
      if (installEvent) {
        set('홈 화면에 먼저 추가해 주세요', '앱처럼 아이콘을 눌러 바로 열 수 있습니다.', [["아래 '홈 화면에 추가' 버튼을 누릅니다."], last], '', '추가하지 않고 쓰기');
        $('guideAdd').hidden = false;
      } else {
        set('홈 화면에 먼저 추가해 주세요', '앱처럼 아이콘을 눌러 바로 열 수 있습니다.', [
          ['브라우저 메뉴를 누릅니다.', '크롬은 오른쪽 위 ⋮, 삼성 인터넷은 오른쪽 아래 ☰ 입니다.'],
          ["'홈 화면에 추가'를 누릅니다.", "'앱 설치' 또는 '현재 페이지 추가'로 나올 수도 있습니다."], last,
        ], '', '추가하지 않고 쓰기');
      }
    }
    $('cover').hidden = true;
    $('guide').hidden = false;
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    if (!android) return; /* PC는 브라우저 기본 설치 버튼을 그대로 둠 */
    e.preventDefault();
    installEvent = e;
    if (!$('guide').hidden && !inApp) guide('install');
  });
  window.addEventListener('appinstalled', () => { installEvent = null; if (!$('guide').hidden) guide('added'); });
  $('guideAdd').addEventListener('click', () => {
    const ev = installEvent;
    installEvent = null;
    if (!ev) return guide('install');
    ev.prompt();
    ev.userChoice.then((c) => { if (c.outcome !== 'accepted') guide('install'); });
  });
  $('guideSkip').addEventListener('click', () => { if (!inApp) write('guide', '1'); open(); });

  /* 다른 사이트가 이 페이지를 자기 화면 안에 띄우면 열지 않음 */
  if (window.top !== window) { cover('이 화면은 다른 사이트 안에서 열 수 없습니다.', false); $('coverBar').hidden = true; return; }
  loadNotice();
  if ((ios || android) && !standalone && !read('token') && !go && (inApp || !read('guide'))) { syncHistory(); guide(inApp ? 'inapp' : 'install'); }
  else open();
})();
