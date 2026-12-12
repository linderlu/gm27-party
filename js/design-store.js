/* =========================================================
 * GM27 첫 화면 디자인 저장소
 * - 디자인 값(JSON): localStorage  'gm27-design-v1'
 * - 업로드한 배경사진: IndexedDB    'gm27-party' / kv / 'design-photo'
 * - 클라우드(배포 사이트에서만): /api/design  (비공개 Vercel Blob, 관리자만 저장)
 * - file:// 오프라인 실행 시 클라우드는 건너뛰고 로컬 저장만 사용
 * 게임 로직(app.js)과 분리되어 있어 디자인만 독립적으로 수정할 수 있다.
 * ========================================================= */
(() => {
  'use strict';
  const KEY = 'gm27-design-v1';
  const DEFAULT_PHOTO = 'assets/group-photo.jpg';

  const FONTS = {
    brush:      { label: '나눔 붓글씨 · 손글씨',     family: '"NanumBrush", "Pretendard", sans-serif', weight: 400, lh: .8 },
    pen:        { label: '나눔 펜글씨 · 손글씨',     family: '"NanumPen", "Pretendard", sans-serif', weight: 400, lh: .78 },
    gaegu:      { label: '개구 · 둥근 손글씨',       family: '"Gaegu", "Pretendard", sans-serif', weight: 700 },
    batang:     { label: '고운바탕 · 영화 자막 명조', family: '"GowunBatang", serif', weight: 700 },
    pretendard: { label: '프리텐다드 · 정갈한 고딕',  family: '"Pretendard", sans-serif', weight: 500 },
    pretendardB:{ label: '프리텐다드 · 굵은 고딕',    family: '"Pretendard", sans-serif', weight: 800 },
    gmarket:    { label: 'G마켓 산스 · 굵은 고딕',    family: '"GmarketSans", "Pretendard", sans-serif', weight: 700 }
  };

  const DEFAULTS = {
    v: 1,
    photo: { ox: 0, oy: -8.9, zoom: 1, brightness: 1.03, gray: true, bg: '#000000' },
    grad: { height: 40, opacity: 0.94 },
    title: {
      text1: 'GM27기', text2: '2026 연말 모임',
      font1: 'pen', font2: 'pretendard',
      size1: 170, size2: 54, color1: '#FFDA65', color2: '#FFF9EB', spacing2: 0.14,
      x: 50, y: 77
    },
    button: { text: '▶ 시작하기', bg: '#FFDA65', color: '#111111', w: 300, h: 80, x: 50, y: 91.2 },
    anim: true,
    updatedAt: 0
  };

  const clone = o => JSON.parse(JSON.stringify(o));
  function merge(base, over) {
    for (const k in over) {
      if (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k]) && base[k] && typeof base[k] === 'object') merge(base[k], over[k]);
      else if (k in base || k === 'updatedAt') base[k] = over[k];
    }
    return base;
  }
  function loadLocal() {
    try { const raw = localStorage.getItem(KEY); if (raw) return merge(clone(DEFAULTS), JSON.parse(raw)); } catch (e) {}
    return clone(DEFAULTS);
  }

  /* IndexedDB (app.js와 같은 DB를 공유) */
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(res => {
      try {
        const r = indexedDB.open('gm27-party', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => res(r.result); r.onerror = () => res(null);
      } catch (e) { res(null); }
    });
    return dbp;
  }
  async function idb(op, k, v) {
    const d = await db();
    if (!d) {
      try { if (op === 'get') return localStorage.getItem('gm27-kv-' + k); if (op === 'set') localStorage.setItem('gm27-kv-' + k, v); if (op === 'del') localStorage.removeItem('gm27-kv-' + k); return true; } catch (e) { return null; }
    }
    return new Promise(res => {
      try {
        const tx = d.transaction('kv', op === 'get' ? 'readonly' : 'readwrite'); const st = tx.objectStore('kv');
        const q = op === 'get' ? st.get(k) : op === 'set' ? st.put(v, k) : st.delete(k);
        if (op === 'get') { q.onsuccess = () => res(q.result ?? null); q.onerror = () => res(null); }
        else { tx.oncomplete = () => res(true); tx.onerror = () => res(false); }
      } catch (e) { res(null); }
    });
  }

  let design = loadLocal();
  let photo = null;          // 저장된 업로드 사진 dataURL (없으면 기본 사진)
  let draftPhoto;            // 편집 중 미리보기 사진 (undefined = 변경 없음, null = 기본 사진으로)
  const listeners = new Set();
  const emit = () => listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
  const isWeb = () => location.protocol === 'http:' || location.protocol === 'https:';
  const cloud = { available: false, checked: false, updatedAt: 0, error: '' };

  const store = {
    FONTS, DEFAULTS, DEFAULT_PHOTO,
    get: () => design,
    defaults: () => clone(DEFAULTS),
    photoURL: () => (draftPhoto !== undefined ? (draftPhoto || DEFAULT_PHOTO) : (photo || DEFAULT_PHOTO)),
    hasCustomPhoto: () => (draftPhoto !== undefined ? !!draftPhoto : !!photo),
    onChange: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    cloud,
    isWeb,

    /* 편집 중 실시간 미리보기 (저장하지 않음) */
    preview(next, nextPhoto) { design = next; if (nextPhoto !== undefined) draftPhoto = nextPhoto; emit(); },
    /* 편집 취소 → 저장된 상태로 되돌림 */
    revert() { design = loadLocal(); draftPhoto = undefined; emit(); },

    /* 로컬 저장 (항상) */
    async saveLocal() {
      design.updatedAt = Date.now();
      localStorage.setItem(KEY, JSON.stringify(design));
      if (draftPhoto !== undefined) {
        if (draftPhoto) await idb('set', 'design-photo', draftPhoto); else await idb('del', 'design-photo');
        photo = draftPhoto || null;
      }
      emit();
      return true;
    },
    /* 클라우드 저장 (관리자 비밀번호 필요) */
    async saveCloud(adminPassword) {
      if (!isWeb()) return { ok: false, reason: 'offline' };
      const body = { design, photo: draftPhoto === undefined ? 'keep' : draftPhoto ? draftPhoto : 'reset' };
      try {
        const r = await fetch('/api/design', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'x-admin-password': adminPassword || '' }, body: JSON.stringify(body) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) return { ok: false, reason: r.status === 403 ? 'auth' : (j.error || 'error'), status: r.status };
        cloud.updatedAt = j.updatedAt; cloud.available = true;
        design.updatedAt = j.updatedAt; localStorage.setItem(KEY, JSON.stringify(design));
        return { ok: true };
      } catch (e) { return { ok: false, reason: 'network' }; }
    },
    finishEdit() { draftPhoto = undefined; emit(); },
    async checkAdmin(pw) {
      if (!isWeb()) return false;
      try { const r = await fetch('/api/design?check=1', { headers: { 'x-admin-password': pw } }); return r.ok; } catch (e) { return false; }
    },

    /* 기본값 / 전체 초기화 */
    async resetAll() { localStorage.removeItem(KEY); await idb('del', 'design-photo'); design = clone(DEFAULTS); photo = null; draftPhoto = undefined; emit(); },

    /* 백업용 */
    async exportAll() { return { design: clone(design), photo: photo || null }; },
    async importAll(data) {
      if (!data || !data.design) return;
      design = merge(clone(DEFAULTS), data.design); localStorage.setItem(KEY, JSON.stringify(design));
      if (data.photo) { await idb('set', 'design-photo', data.photo); photo = data.photo; } else { await idb('del', 'design-photo'); photo = null; }
      emit();
    },

    /* 시작 시: 로컬 사진 불러오고, 배포 사이트면 클라우드 최신본을 확인 */
    async init() {
      try { photo = await idb('get', 'design-photo'); } catch (e) { photo = null; }
      emit();
      if (isWeb()) this.pull();
    },
    async pull() {
      try {
        const r = await fetch('/api/design', { cache: 'no-store' });
        if (!r.ok) { cloud.checked = true; cloud.error = 'HTTP ' + r.status; return; }
        const j = await r.json();
        cloud.checked = true; cloud.available = j.cloud !== false; cloud.updatedAt = j.updatedAt || 0;
        if (!j.design || !(j.updatedAt > (design.updatedAt || 0))) return;
        if (draftPhoto !== undefined) return; // 편집 중이면 덮어쓰지 않음
        let newPhoto = null;
        if (j.photo) {
          const pr = await fetch('/api/design?photo=1&v=' + encodeURIComponent(j.photoVersion || j.updatedAt));
          if (pr.ok) { const blob = await pr.blob(); newPhoto = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); }); }
        }
        design = merge(clone(DEFAULTS), j.design); design.updatedAt = j.updatedAt;
        localStorage.setItem(KEY, JSON.stringify(design));
        if (newPhoto) { await idb('set', 'design-photo', newPhoto); photo = newPhoto; } else { await idb('del', 'design-photo'); photo = null; }
        emit();
      } catch (e) { cloud.checked = true; cloud.error = 'network'; }
    }
  };
  window.GM27DesignStore = store;
})();
