/* =========================================================
 * GM27 접근 제한 (Vercel Routing Middleware, 무료 플랜에서 동작)
 * - 사이트의 모든 경로(HTML·사진·폰트·데이터·/api)를 비밀번호로 보호한다.
 * - 비밀번호는 Vercel 환경변수 SITE_PASSWORD 에만 저장한다 (코드·저장소에 없음).
 * - 환경변수가 없으면 아무것도 보여주지 않는다 (fail closed).
 * - 로컬에서 index.html을 더블클릭해 실행할 때는 이 파일이 쓰이지 않는다.
 * ========================================================= */
import { next } from '@vercel/functions';

export const config = { matcher: '/:path*' };

const COOKIE = 'gm27_session';
const MAX_AGE = 60 * 60 * 24 * 30; // 30일

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function safeNext(v) {
  const s = String(v || '/');
  return s.startsWith('/') && !s.startsWith('//') ? s : '/';
}
function loginPage(nextPath, failed) {
  const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>GM27기</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%;background:#0b0b0f;color:#FFF9EB;font-family:"Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif}
body{display:grid;place-items:center;padding:24px}
form{width:min(420px,100%);text-align:center}
h1{font-size:44px;color:#FFDA65;letter-spacing:2px;font-weight:800}
p{margin:14px 0 30px;color:rgba(255,249,235,.6);font-size:16px;line-height:1.6}
input{width:100%;height:58px;border-radius:999px;border:1px solid rgba(255,249,235,.25);background:rgba(255,255,255,.06);color:#FFF9EB;font-size:18px;padding:0 24px;text-align:center;outline:none}
input:focus{border-color:#FFDA65}
button{margin-top:14px;width:100%;height:58px;border-radius:999px;border:0;background:#FFDA65;color:#111;font-size:18px;font-weight:800;cursor:pointer}
.err{color:#ff8a8a;margin:-14px 0 18px;font-size:15px}
</style></head><body>
<form method="POST" action="/__login">
<h1>GM27기</h1><p>우리끼리만 보는 공간이에요.<br>모임 비밀번호를 입력해주세요.</p>
${failed ? '<div class="err">비밀번호가 맞지 않아요</div>' : ''}
<input type="password" name="password" placeholder="비밀번호" autocomplete="current-password" autofocus required>
<input type="hidden" name="next" value="${nextPath.replace(/[&<>"']/g, '')}">
<button type="submit">입장하기</button>
</form></body></html>`;
  return new Response(html, {
    status: 401,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }
  });
}

export default async function middleware(request) {
  const url = new URL(request.url);
  const password = process.env.SITE_PASSWORD;
  if (!password) {
    return new Response('접근 제한 설정이 아직 완료되지 않았습니다.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  const token = await sha256('gm27-session:' + password);

  if (url.pathname === '/__login') {
    if (request.method !== 'POST') return loginPage('/', false);
    const form = await request.formData();
    const nextPath = safeNext(form.get('next'));
    if (safeEqual(String(form.get('password') || ''), password)) {
      return new Response(null, {
        status: 303,
        headers: {
          Location: nextPath,
          'Set-Cookie': `${COOKIE}=${token}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`,
          'Cache-Control': 'no-store'
        }
      });
    }
    return loginPage(nextPath, true);
  }

  const cookie = request.headers.get('cookie') || '';
  const m = cookie.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`));
  if (m && safeEqual(m[1], token)) {
    return next({ headers: { 'X-Robots-Tag': 'noindex, nofollow' } });
  }

  if (url.pathname.startsWith('/api/')) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  }
  return loginPage(url.pathname + url.search, false);
}
