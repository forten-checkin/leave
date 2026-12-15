/* 포텐 휴가관리 시작 페이지.
   휴가시스템(구글 Apps Script) 화면을 안에 띄우고, 홈 화면 아이콘과 로그인 유지만 맡습니다.
   아이폰은 다른 주소 안에 뜬 화면의 저장 내용을 앱을 닫을 때 지우므로, 로그인 값을 이 주소의 저장 공간에 둡니다. */
'use strict';
(function () {
  const APP_URL = 'https://script.google.com/macros/s/AKfycbwmX8cUWZYz1fXMaIyQx174y9_MDOH4tcm7nZ5aI9D2hCVXxCN2qzrdgBimHs3cbxt4/exec';
  const APP_ORIGIN = /^https:\/\/[a-z0-9-]+-script\.googleusercontent\.com$/;
  const KEYS = { token: 'timeoff_token', email: 'timeoff_email' };
  const SLOW_MS = 20000;
  const $ = (id) => document.getElementById(id);
  let frame = null, slowTimer = 0;

  function read(k) { try { return localStorage.getItem(KEYS[k]) || ''; } catch (e) { return ''; } }
  function write(k, v) {
    try { v ? localStorage.setItem(KEYS[k], v) : localStorage.removeItem(KEYS[k]); } catch (e) { /* 저장이 막힌 브라우저: 이번만 사용 */ }
  }
  function cover(text, retry) {
    $('coverText').textContent = text;
    $('retry').hidden = !retry;
    $('cover').hidden = false;
  }
  /* 메시지를 보낸 창이 우리가 띄운 화면 안에 있는지 확인 */
  function inFrame(w) {
    for (let i = 0; w && frame && i < 5; i++) {
      if (w === frame.contentWindow) return true;
      if (w === w.parent) return false;
      w = w.parent;
    }
    return false;
  }
  function open() {
    if (frame) frame.remove();
    frame = document.createElement('iframe');
    frame.title = '포텐 휴가관리';
    frame.allow = 'clipboard-read; clipboard-write';
    frame.src = APP_URL;
    cover('휴가관리를 여는 중입니다.', false);
    $('app').appendChild(frame);
    clearTimeout(slowTimer);
    slowTimer = setTimeout(() => cover(navigator.onLine === false
      ? '인터넷에 연결되어 있지 않습니다.\n연결을 확인한 뒤 다시 열어 주세요.'
      : '여는 데 시간이 걸리고 있습니다.\n계속 열리지 않으면 다시 열기를 눌러 주세요.', true), SLOW_MS);
  }
  window.addEventListener('message', (e) => {
    const d = e.data;
    if (!d || d.app !== 'timeoff' || !APP_ORIGIN.test(e.origin) || !inFrame(e.source)) return;
    if (d.type === 'hello') {
      clearTimeout(slowTimer);
      $('cover').hidden = true;
      e.source.postMessage({ app: 'timeoff-home', type: 'state', token: read('token'), email: read('email') }, e.origin);
    } else if (d.type === 'token' || d.type === 'email') {
      const v = String(d.value || '');
      if (v.length <= 300) write(d.type, v);
    } else if (d.type === 'reload') {
      open();
    }
  });
  $('retry').addEventListener('click', open);

  /* 다른 사이트가 이 페이지를 자기 화면 안에 띄우면 열지 않음 */
  if (window.top !== window) { cover('이 화면은 다른 사이트 안에서 열 수 없습니다.', false); return; }
  open();
})();
