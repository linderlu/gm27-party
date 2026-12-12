/* =========================================================
 * 첫 화면 디자인 클라우드 저장 API  —  /api/design
 * - 저장소: Vercel Blob (비공개 private store, BLOB_READ_WRITE_TOKEN 환경변수)
 * - 읽기: 사이트 비밀번호로 로그인한 사람 (middleware.js가 먼저 막음)
 * - 쓰기: 관리자 비밀번호(ADMIN_PASSWORD 환경변수)를 아는 사람만
 *
 * GET  /api/design            → { design, photo: bool, updatedAt } 또는 { design: null }
 * GET  /api/design?photo=1    → 저장된 배경사진(JPEG)
 * GET  /api/design?check=1    → 관리자 비밀번호 확인 (헤더 x-admin-password)
 * PUT  /api/design            → 저장. body { design, photo: "data:image/jpeg;base64,..." | "keep" | "reset" }
 * ========================================================= */
import { put, get, list, del } from '@vercel/blob';

const PREFIX = 'gm27/design/';
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

function isAdmin(request) {
  const want = process.env.ADMIN_PASSWORD;
  const got = request.headers.get('x-admin-password') || '';
  if (!want || got.length !== want.length) return false;
  let r = 0; for (let i = 0; i < want.length; i++) r |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return r === 0;
}
/* 저장할 때마다 새 이름으로 쓰고(캐시 문제 회피) 가장 최근 것을 읽는다 */
async function latest(kind) {
  const { blobs } = await list({ prefix: PREFIX + kind + '-' });
  blobs.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
  return blobs;
}
async function readText(pathname) {
  const r = await get(pathname, { access: 'private' });
  if (!r || r.statusCode !== 200) return null;
  return await new Response(r.stream).text();
}

export async function GET(request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return json({ design: null, cloud: false });
  const url = new URL(request.url);
  try {
    if (url.searchParams.has('check')) return json({ admin: isAdmin(request) }, isAdmin(request) ? 200 : 403);
    const states = await latest('state');
    if (!states.length) return json({ design: null, cloud: true });
    const state = JSON.parse(await readText(states[0].pathname) || 'null');
    if (url.searchParams.has('photo')) {
      if (!state || !state.photoPath) return json({ error: 'no photo' }, 404);
      const r = await get(state.photoPath, { access: 'private' });
      if (!r || r.statusCode !== 200) return json({ error: 'no photo' }, 404);
      return new Response(r.stream, { headers: { 'Content-Type': r.blob.contentType || 'image/jpeg', 'Cache-Control': 'private, max-age=31536000, immutable' } });
    }
    return json({ cloud: true, design: state.design, photo: !!state.photoPath, photoVersion: state.photoPath ? state.photoPath.split('/').pop() : null, updatedAt: state.updatedAt });
  } catch (e) {
    return json({ error: 'cloud read failed', detail: String(e && e.message || e) }, 500);
  }
}

export async function PUT(request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return json({ error: 'cloud storage not configured' }, 503);
  if (!isAdmin(request)) return json({ error: 'admin password required' }, 403);
  try {
    const body = await request.json();
    if (!body || typeof body.design !== 'object') return json({ error: 'invalid body' }, 400);
    const now = Date.now();
    const prev = await latest('state');
    const prevState = prev.length ? JSON.parse(await readText(prev[0].pathname) || 'null') : null;
    let photoPath = prevState ? prevState.photoPath || null : null;
    if (body.photo === 'reset') photoPath = null;
    else if (typeof body.photo === 'string' && body.photo.startsWith('data:image/')) {
      const m = body.photo.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
      if (!m) return json({ error: 'invalid photo' }, 400);
      const bytes = Buffer.from(m[2], 'base64');
      if (bytes.length > 4 * 1024 * 1024) return json({ error: 'photo too large' }, 413);
      const ext = m[1].split('/')[1].replace('jpeg', 'jpg');
      const r = await put(`${PREFIX}photo-${now}.${ext}`, bytes, { access: 'private', contentType: m[1], addRandomSuffix: false });
      photoPath = r.pathname;
    }
    const state = { design: body.design, photoPath, updatedAt: now };
    await put(`${PREFIX}state-${now}.json`, JSON.stringify(state), { access: 'private', contentType: 'application/json', addRandomSuffix: false });
    /* 오래된 기록 정리: 최근 상태 5개와 사용 중인 사진만 남김 */
    try {
      const states = await latest('state');
      const photos = await latest('photo');
      const old = [...states.slice(5).map(b => b.url), ...photos.filter(p => p.pathname !== photoPath).slice(2).map(b => b.url)];
      if (old.length) await del(old);
    } catch (e) { /* 정리 실패는 무시 */ }
    return json({ ok: true, updatedAt: now, photo: !!photoPath });
  } catch (e) {
    return json({ error: 'cloud write failed', detail: String(e && e.message || e) }, 500);
  }
}
