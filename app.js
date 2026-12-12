/* =========================================================
 * GM27기 2026 연말 모임 — 오프라인 파티 게임
 * 순수 HTML/CSS/JS · 서버/외부 API 없음 · file:// 더블클릭 실행
 * ========================================================= */
'use strict';
(() => {

/* ---------------- 유틸 ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lines = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean);
const wordsOf = s => String(s || '').split(/\s+/).filter(Boolean);
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const opts = (list, sel) => list.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(l)}</option>`; }).join('');
const lastGuard = {};
const guard = (k, ms = 280) => { const n = Date.now(); if (lastGuard[k] && n - lastGuard[k] < ms) return false; lastGuard[k] = n; return true; };

/* ---------------- 한글 ---------------- */
const CHO = ['ㄱ','ㄲ','ㄴ','ㄷ','ㄸ','ㄹ','ㅁ','ㅂ','ㅃ','ㅅ','ㅆ','ㅇ','ㅈ','ㅉ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
const isSyl = ch => { const c = ch.charCodeAt(0); return c >= 0xAC00 && c <= 0xD7A3; };
const choOf = ch => isSyl(ch) ? CHO[Math.floor((ch.charCodeAt(0) - 0xAC00) / 588)] : ch;
const toChosung = s => [...String(s)].map(choOf).join('');
const is4 = w => /^[가-힣]{4}$/.test(String(w).replace(/\s/g, ''));
const keyOf = s => String(s).replace(/\s+/g, '').toLowerCase();
const diffOf = w => { const n = String(w).replace(/\s/g, '').length; return n >= 5 ? '쉬움' : n === 4 ? '보통' : '어려움'; };

/* ---------------- 상태 / 저장 ---------------- */
const KEY = 'gm27-party-state-v1';
const TEAM_COLORS = ['#FFD43B', '#FF477E', '#4263FF', '#35E0B0', '#9B5CFF', '#FF8A3D'];
const TEAM_COLOR_NAMES = ['Yellow', 'Pink', 'Blue', 'Mint', 'Purple', 'Orange'];
function defaultState() {
  return {
    v: 1,
    settings: {
      title1: 'GM27기', title2: '2026 연말 모임', volume: 0.7, muted: false,
      photo: { x: 50, y: 40, zoom: 1, brightness: 0.9, gray: true },
      times: { g01: 0, g02: 60, g03: 0, g04: 0, g06: 5 }, g01mode: 'B'
    },
    teamCount: 3,
    teams: TEAM_COLORS.map((c, i) => ({ id: 't' + (i + 1), name: (i + 1) + '팀', color: c })),
    participants: [], members: {}, currentTeam: 't1',
    history: [], custom: {}, removed: {}, used: {}, picks: {}, pickLog: []
  };
}
function deepMerge(base, over) {
  for (const k in over) {
    const o = over[k], b = base[k];
    if (o && typeof o === 'object' && !Array.isArray(o) && b && typeof b === 'object' && !Array.isArray(b)) base[k] = deepMerge(b, o);
    else base[k] = o;
  }
  return base;
}
function loadState() {
  try { const raw = localStorage.getItem(KEY); if (raw) return deepMerge(defaultState(), JSON.parse(raw)); } catch (e) { console.warn('상태 불러오기 실패', e); }
  return defaultState();
}
let S = loadState();
let saveTimer = null;
function save(now) {
  clearTimeout(saveTimer);
  const f = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('브라우저 저장 공간이 부족합니다', true); } };
  if (now) f(); else saveTimer = setTimeout(f, 120);
}
window.addEventListener('beforeunload', () => save(true));
const activeTeams = () => S.teams.slice(0, S.teamCount);
function ensureTeam() { if (!activeTeams().some(t => t.id === S.currentTeam)) S.currentTeam = activeTeams()[0].id; }
ensureTeam();

/* ---------------- 사진 저장 (IndexedDB, 실패 시 localStorage) ---------------- */
const PhotoDB = {
  db: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise(res => {
      try {
        const r = indexedDB.open('gm27-party', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => { this.db = r.result; res(this.db); };
        r.onerror = () => res(null);
      } catch (e) { res(null); }
    });
  },
  async get(k) {
    const db = await this.open();
    if (!db) { try { return localStorage.getItem('gm27-kv-' + k); } catch (e) { return null; } }
    return new Promise(res => { try { const q = db.transaction('kv', 'readonly').objectStore('kv').get(k); q.onsuccess = () => res(q.result ?? null); q.onerror = () => res(null); } catch (e) { res(null); } });
  },
  async set(k, v) {
    const db = await this.open();
    if (!db) { try { localStorage.setItem('gm27-kv-' + k, v); return true; } catch (e) { return false; } }
    return new Promise(res => { try { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(true); tx.onerror = () => res(false); } catch (e) { res(false); } });
  },
  async del(k) {
    const db = await this.open();
    try { localStorage.removeItem('gm27-kv-' + k); } catch (e) {}
    if (!db) return true;
    return new Promise(res => { try { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').delete(k); tx.oncomplete = () => res(true); tx.onerror = () => res(false); } catch (e) { res(false); } });
  }
};
const DEFAULT_PHOTO = 'assets/group-photo.jpg';
let customPhoto = null;
const photoURL = () => customPhoto || DEFAULT_PHOTO;

/* ---------------- 타이머 레지스트리 (화면 이동 시 일괄 정리) ---------------- */
const T = {
  ids: new Set(), rafs: new Set(),
  timeout(fn, ms) { const id = setTimeout(() => { this.ids.delete(id); fn(); }, ms); this.ids.add(id); return id; },
  interval(fn, ms) { const id = setInterval(fn, ms); this.ids.add(id); return id; },
  stop(id) { if (id == null) return; clearTimeout(id); clearInterval(id); this.ids.delete(id); },
  raf(fn) { const id = requestAnimationFrame(t => { this.rafs.delete(id); fn(t); }); this.rafs.add(id); return id; },
  clear() { for (const id of this.ids) { clearTimeout(id); clearInterval(id); } this.ids.clear(); for (const id of this.rafs) cancelAnimationFrame(id); this.rafs.clear(); }
};

/* ---------------- 사운드 (Web Audio, 외부 파일 없음) ---------------- */
const Sound = (() => {
  let ctx = null, master = null, nbuf = null;
  const live = new Set();
  function ac() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC(); master = ctx.createGain(); master.connect(ctx.destination); apply();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function apply() {
    document.body.classList.toggle('muted', !!S.settings.muted);
    if (master && ctx) master.gain.setValueAtTime(S.settings.muted ? 0 : S.settings.volume, ctx.currentTime);
  }
  function track(n) { live.add(n); n.onended = () => live.delete(n); }
  function osc(f, t0, dur, o = {}) {
    const c = ac(); if (!c) return;
    const t = c.currentTime + t0, os = c.createOscillator(), g = c.createGain();
    os.type = o.type || 'sine'; os.frequency.setValueAtTime(f, t);
    if (o.to) os.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    const v = o.gain ?? 0.25, a = o.a ?? 0.008, r = o.r ?? Math.min(0.12, dur * 0.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.setValueAtTime(v, t + Math.max(a, dur - r)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    os.connect(g); g.connect(master); os.start(t); os.stop(t + dur + 0.03); track(os);
  }
  function noise(t0, dur, o = {}) {
    const c = ac(); if (!c) return;
    if (!nbuf) { nbuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const t = c.currentTime + t0, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = nbuf; f.type = o.ft || 'bandpass'; f.frequency.setValueAtTime(o.f || 1200, t);
    if (o.fto) f.frequency.exponentialRampToValueAtTime(o.fto, t + dur);
    f.Q.value = o.q ?? 1; const v = o.gain ?? 0.2;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + (o.a ?? 0.01)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master); src.start(t, Math.random()); src.stop(t + dur + 0.05); track(src);
  }
  const lib = {
    click() { osc(1150, 0, 0.05, { type: 'square', gain: 0.06 }); },
    select() { osc(660, 0, 0.09, { type: 'square', gain: 0.1 }); osc(990, 0.08, 0.18, { type: 'square', gain: 0.1 }); },
    next() { osc(520, 0, 0.08, { type: 'triangle', gain: 0.16, to: 820 }); },
    reveal() { osc(880, 0, 0.08, { type: 'triangle', gain: 0.22 }); osc(1320, 0.07, 0.22, { type: 'triangle', gain: 0.22 }); },
    tick() { osc(880, 0, 0.14, { type: 'square', gain: 0.13 }); osc(440, 0, 0.14, { type: 'sine', gain: 0.12 }); },
    go() { osc(1320, 0, 0.4, { type: 'square', gain: 0.12 }); osc(1760, 0, 0.4, { type: 'sine', gain: 0.12 }); },
    warn() { osc(1400, 0, 0.07, { type: 'square', gain: 0.15 }); osc(1400, 0.12, 0.07, { type: 'square', gain: 0.1 }); osc(60, 0, 0.12, { gain: 0.4, to: 40 }); },
    correct() { [[784, 0], [988, 0.17], [1175, 0.34]].forEach(([f, t], i) => { osc(f, t, i === 2 ? 0.65 : 0.22, { type: 'triangle', gain: 0.32 }); osc(f * 2, t, i === 2 ? 0.5 : 0.18, { type: 'sine', gain: 0.06 }); }); },
    wrong() { osc(140, 0, 0.6, { type: 'sawtooth', gain: 0.22 }); osc(147, 0, 0.6, { type: 'square', gain: 0.12 }); noise(0, 0.15, { f: 400, gain: 0.15 }); },
    pass() { osc(520, 0, 0.14, { type: 'triangle', gain: 0.16, to: 280 }); },
    timeup() { osc(220, 0, 1, { type: 'sawtooth', gain: 0.2 }); osc(233, 0, 1, { type: 'square', gain: 0.12 }); osc(330, 0, 1, { type: 'square', gain: 0.06 }); },
    whoosh() { noise(0, 0.75, { ft: 'bandpass', f: 300, fto: 5000, q: 0.8, gain: 0.35, a: 0.28 }); osc(200, 0.3, 0.5, { type: 'sine', gain: 0.15, to: 900 }); },
    point() { noise(0, 0.25, { ft: 'lowpass', f: 2500, gain: 0.4 }); osc(90, 0, 0.45, { gain: 0.55, to: 45 }); osc(523, 0.02, 0.4, { type: 'square', gain: 0.08 }); osc(659, 0.02, 0.4, { type: 'square', gain: 0.06 }); },
    drumroll(dur = 1.6) { for (let t = 0; t < dur; t += 0.045) noise(t, 0.06, { ft: 'bandpass', f: 1800, q: 0.6, gain: 0.05 + 0.25 * (t / dur) }); noise(dur, 0.5, { ft: 'lowpass', f: 800, gain: 0.45 }); osc(70, dur, 0.5, { gain: 0.5, to: 40 }); },
    fanfare() { [[523, 0, 0.13], [523, 0.15, 0.13], [523, 0.3, 0.13], [698, 0.45, 0.55], [880, 1.02, 0.2], [698, 1.24, 0.16], [880, 1.42, 1]].forEach(([f, t, d]) => { osc(f, t, d, { type: 'sawtooth', gain: 0.12 }); osc(f * 1.5, t, d, { type: 'square', gain: 0.04 }); osc(f / 2, t, d, { type: 'triangle', gain: 0.12 }); }); [523, 659, 784, 1047].forEach(f => osc(f, 1.42, 1.3, { type: 'triangle', gain: 0.09 })); },
    coin() { osc(988, 0, 0.08, { type: 'square', gain: 0.1 }); osc(1319, 0.07, 0.25, { type: 'square', gain: 0.1 }); },
    roll() { osc(700 + Math.random() * 500, 0, 0.05, { type: 'square', gain: 0.08 }); }
  };
  return {
    play(n, ...a) { if (S.settings.muted) return; try { lib[n] && lib[n](...a); } catch (e) { /* 무시 */ } },
    stopAll() { for (const n of live) { try { n.stop(); } catch (e) {} } live.clear(); },
    apply, unlock() { ac(); }
  };
})();

/* ---------------- 문제 데이터 ---------------- */
const D = window.GM_DATA || {};
const MUSIC_CATS = ['1990년대', '2000년대', '2010년대', '2020년대', '아이돌', '발라드', '노래방 인기곡'];
const SETS = {
  fourWords: { label: '네 글자 단어', game: 'GAME 01', kind: 'word', cats: Object.keys(D.fourWords || {}), def: '기타', usedKeys: ['g01'] },
  charades: { label: '몸으로 말해요 제시어', game: 'GAME 02', kind: 'word', cats: Object.keys(D.charades || {}), def: '일상생활', usedKeys: ['g02'] },
  consonant: { label: '초성 퀴즈 정답', game: 'GAME 03', kind: 'word', cats: Object.keys(D.consonant || {}), def: '일상생활', usedKeys: ['g03'] },
  music: { label: '노래 제목·가수', game: 'GAME 04', kind: 'music', cats: MUSIC_CATS, def: '2000년대', usedKeys: ['g04artist', 'g04title'] },
  lyrics: { label: '가사 문제', game: 'GAME 04', kind: 'lyrics', cats: MUSIC_CATS, def: '노래방 인기곡', usedKeys: ['g04lyrics'] },
  friends: { label: '인물 지목 질문', game: 'GAME 05', kind: 'word', cats: Object.keys(D.friends || {}), def: '추억', usedKeys: ['g05'] },
  fiveSeconds: { label: '5초 주제', game: 'GAME 06', kind: 'word', cats: Object.keys(D.fiveSeconds || {}), def: '보통', usedKeys: ['g06'] }
};
const REPORT = {};
function normItem(key, x, builtin) {
  const kind = SETS[key].kind;
  if (kind === 'music') {
    const tags = Array.isArray(x.tags) ? x.tags : String(x.tags || '').split(/[,/|]/).map(s => s.trim()).filter(Boolean);
    const decade = String(x.decade || '').trim();
    const cats = [decade, ...tags.map(t => t === '노래방' ? '노래방 인기곡' : t)].filter(Boolean);
    return { id: keyOf(x.title) + '|' + keyOf(x.artist), title: String(x.title).trim(), artist: String(x.artist).trim(), decade, tags, cats, builtin };
  }
  if (kind === 'lyrics') {
    return { id: keyOf(x.front) + '|' + keyOf(x.answer), front: String(x.front).trim(), answer: String(x.answer).trim(), title: String(x.title || '').trim(), artist: String(x.artist || '').trim(), category: String(x.category || '').trim(), builtin };
  }
  const w = key === 'fourWords' ? String(x.w).replace(/\s/g, '') : String(x.w).trim().replace(/\s+/g, ' ');
  return { id: key === 'fourWords' ? w : keyOf(w), w, cat: x.cat, builtin };
}
function buildBuiltin(key) {
  const out = [], seen = new Set(); let bad = 0, dup = 0, raw = 0;
  const push = it => { if (seen.has(it.id)) { dup++; return; } seen.add(it.id); out.push(it); };
  if (key === 'music') {
    for (const l of lines(D.music)) { raw++; const [title, artist, decade, tags] = l.split('|'); if (!title || !artist) { bad++; continue; } push(normItem(key, { title, artist, decade, tags }, true)); }
  } else if (key === 'lyrics') {
    for (const x of (D.lyrics || [])) { raw++; if (!x.front || !x.answer) { bad++; continue; } push(normItem(key, x, true)); }
  } else {
    for (const [cat, s] of Object.entries(D[key] || {})) {
      const arr = key === 'fourWords' ? wordsOf(s) : lines(s);
      for (const w of arr) { raw++; if (key === 'fourWords' && !is4(w)) { bad++; continue; } push(normItem(key, { w, cat }, true)); }
    }
  }
  REPORT[key] = { raw, bad, dup, count: out.length };
  return out;
}
const builtinCache = {}, itemCache = {};
function getBuiltin(key) { return builtinCache[key] || (builtinCache[key] = buildBuiltin(key)); }
function getItems(key) {
  if (itemCache[key]) return itemCache[key];
  const removed = new Set(S.removed[key] || []), seen = new Set();
  const all = [...getBuiltin(key).filter(i => !removed.has(i.id)), ...(S.custom[key] || []).map(x => normItem(key, x, false))];
  return (itemCache[key] = all.filter(i => { if (seen.has(i.id)) return false; seen.add(i.id); return true; }));
}
const invalidate = key => { delete itemCache[key]; };
const itemText = (key, it) => SETS[key].kind === 'music' ? `${it.title} - ${it.artist}` : SETS[key].kind === 'lyrics' ? `${it.front} → ${it.answer}` : it.w;
const itemCat = (key, it) => SETS[key].kind === 'music' ? it.cats.join(', ') : SETS[key].kind === 'lyrics' ? it.category : it.cat;

function addCustom(key, raw) {
  const set = SETS[key];
  let x;
  if (set.kind === 'music') {
    if (!String(raw.title || '').trim() || !String(raw.artist || '').trim()) return '제목과 가수를 입력해주세요';
    x = { title: String(raw.title).trim(), artist: String(raw.artist).trim(), decade: MUSIC_CATS.slice(0, 4).includes(raw.decade) ? raw.decade : '', tags: Array.isArray(raw.tags) ? raw.tags : String(raw.tags || '').split(/[,/|]/).map(s => s.trim()).filter(Boolean) };
  } else if (set.kind === 'lyrics') {
    if (!String(raw.front || '').trim() || !String(raw.answer || '').trim()) return '앞부분 가사와 다음 가사를 모두 입력해주세요';
    x = { front: String(raw.front).trim(), answer: String(raw.answer).trim(), title: String(raw.title || '').trim(), artist: String(raw.artist || '').trim(), category: set.cats.includes(raw.category) ? raw.category : set.def };
  } else {
    let w = String(raw.w || '').trim();
    if (!w) return '내용을 입력해주세요';
    if (key === 'fourWords') { w = w.replace(/\s/g, ''); if (!is4(w)) return `'${w}'는 한글 4글자가 아니에요`; }
    x = { w, cat: set.cats.includes(raw.cat) ? raw.cat : set.def };
  }
  const it = normItem(key, x, false);
  if (getItems(key).some(i => i.id === it.id)) return '이미 있는 문제예요';
  const removed = S.removed[key] || [];
  if (removed.includes(it.id) && getBuiltin(key).some(i => i.id === it.id)) { S.removed[key] = removed.filter(r => r !== it.id); }
  else (S.custom[key] = S.custom[key] || []).push(x);
  invalidate(key); save();
  return null;
}
function deleteItem(key, it) {
  if (it.builtin) { (S.removed[key] = S.removed[key] || []).push(it.id); }
  else { S.custom[key] = (S.custom[key] || []).filter(x => normItem(key, x, false).id !== it.id); }
  invalidate(key); save();
}

/* ---------------- 덱 (중복 방지 + 이전/다음) ---------------- */
class Deck {
  constructor(setKey, usedKey) { this.setKey = setKey; this.usedKey = usedKey; this.filter = () => true; this.hist = []; this.idx = -1; }
  pool() { return getItems(this.setKey).filter(this.filter); }
  usedSet() { return new Set(S.used[this.usedKey] || []); }
  stats() { const p = this.pool(), u = this.usedSet(); return { total: p.length, used: p.filter(i => u.has(i.id)).length }; }
  get cur() { return this.hist[this.idx] || null; }
  next() {
    if (this.idx < this.hist.length - 1) { this.idx++; return this.cur; }
    const u = this.usedSet(), inHist = new Set(this.hist.map(h => h.id));
    const avail = this.pool().filter(i => !u.has(i.id) && !inHist.has(i.id));
    if (!avail.length) return null;
    const it = avail[Math.floor(Math.random() * avail.length)];
    (S.used[this.usedKey] = S.used[this.usedKey] || []).push(it.id); save();
    this.hist.push(it); this.idx = this.hist.length - 1;
    return it;
  }
  prev() { if (this.idx > 0) { this.idx--; return this.cur; } return null; }
  resetUsed() { S.used[this.usedKey] = []; save(); this.hist = this.hist.slice(0, this.idx + 1); }
}

/* ---------------- 점수 ---------------- */
const scoreOf = id => S.history.reduce((a, h) => a + (h.teamId === id ? h.delta : 0), 0);
const awarded = new Set();
function addScore(teamId, delta, game, note) {
  if (!delta) return;
  S.history.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), teamId, delta, game, note: note || '', ts: Date.now() });
  save(); refreshTeams();
}
/* 같은 토큰은 한 번만 반영 → 연속 클릭/키 반복에도 중복 점수 없음 */
function awardOnce(token, teamId, delta, game, note) {
  if (awarded.has(token)) return false;
  awarded.add(token); addScore(teamId, delta, game, note); return true;
}
const teamById = id => S.teams.find(t => t.id === id) || activeTeams()[0];
function setTeam(id) { if (!activeTeams().some(t => t.id === id)) return; S.currentTeam = id; save(); Sound.play('click'); refreshTeams(); current && current.onTeam && current.onTeam(); }
function teamBar() {
  const w = el('<div class="teams"></div>');
  w._render = () => {
    w.classList.toggle('many', S.teamCount >= 5);
    w.innerHTML = activeTeams().map((t, i) => `<button class="team-chip ${t.id === S.currentTeam ? 'on' : ''}" data-team="${t.id}" style="--tc:${t.color}"><span class="dot">${i + 1}</span>${esc(t.name)}<span class="sc">${scoreOf(t.id)}</span></button>`).join('');
  };
  w._render();
  w.addEventListener('click', e => { const b = e.target.closest('[data-team]'); if (b) setTeam(b.dataset.team); });
  return w;
}
let sbRefresh = null;
function refreshTeams() { $$('.teams').forEach(w => w._render && w._render()); sbRefresh && sbRefresh(); }

/* ---------------- 이펙트 / 토스트 / 카운트다운 ---------------- */
function fx(type) {
  const txt = { ok: '정답!', no: '땡!', time: '시간 종료!' }[type];
  const box = $('#fx'); box.innerHTML = '';
  const d = el(`<div class="fx ${type}"><b>${txt}</b></div>`);
  box.appendChild(d); setTimeout(() => d.remove(), 900);
}
function toast(msg, err) { const t = el(`<div class="toast ${err ? 'err' : ''}">${esc(msg)}</div>`); $('#toast').appendChild(t); setTimeout(() => t.remove(), 2500); }
let screenToken = 0, cdActive = false;
function countdown(n = 3, goText = '') {
  const tok = screenToken;
  return new Promise(res => {
    cdActive = true;
    const box = el('<div class="cd"></div>'); $('#overlay').appendChild(box);
    let i = n;
    const step = () => {
      if (tok !== screenToken) { box.remove(); cdActive = false; return; }
      if (i > 0) { box.innerHTML = `<span>${i}</span>`; Sound.play('tick'); i--; T.timeout(step, 820); }
      else if (goText) { box.innerHTML = `<span class="go">${esc(goText)}</span>`; Sound.play('go'); T.timeout(() => { box.remove(); cdActive = false; res(); }, 520); }
      else { box.remove(); cdActive = false; res(); }
    };
    step();
  });
}

/* ---------------- 모달 / 확인창 ---------------- */
const modalStack = [];
function openModal({ title, size = '', body, onClose, tabs }) {
  const bg = el(`<div class="modal-bg"><div class="modal ${size}"><div class="modal-h"><h2>${title}</h2><button class="x" aria-label="닫기">✕</button></div>${tabs ? '<div class="tabs"></div>' : ''}<div class="modal-b"></div></div></div>`);
  const m = {
    bg, body: bg.querySelector('.modal-b'), tabsEl: bg.querySelector('.tabs'),
    close() { const i = modalStack.indexOf(m); if (i >= 0) modalStack.splice(i, 1); bg.remove(); onClose && onClose(); renderHints(); }
  };
  bg.querySelector('.x').onclick = () => { Sound.play('click'); m.close(); };
  if (body) m.body.appendChild(body);
  $('#modals').appendChild(bg); modalStack.push(m); renderHints();
  return m;
}
function confirmBox(title, msg = '', okLabel = '확인', danger = true) {
  return new Promise(res => {
    const bg = el(`<div class="modal-bg"><div class="modal sm confirm"><h3>${esc(title)}</h3>${msg ? `<p>${esc(msg)}</p>` : ''}<div class="acts"><button class="btn ghost sm" data-r="0">취소 <kbd>ESC</kbd></button><button class="btn ${danger ? 'red' : 'yellow'} sm" data-r="1">${esc(okLabel)} <kbd>Enter</kbd></button></div></div></div>`);
    const m = { bg, isConfirm: true, close() { done(false); }, ok() { done(true); } };
    function done(v) { const i = modalStack.indexOf(m); if (i >= 0) modalStack.splice(i, 1); bg.remove(); renderHints(); res(v); }
    bg.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) done(b.dataset.r === '1'); });
    $('#modals').appendChild(bg); modalStack.push(m);
  });
}
const topModal = () => modalStack[modalStack.length - 1];

/* ---------------- 파일 도우미 ---------------- */
function download(name, text, type = 'application/json') {
  const blob = new Blob([text], { type: type + ';charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function pickFile(accept) {
  return new Promise(res => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.style.display = 'none';
    i.onchange = () => { res(i.files[0] || null); i.remove(); };
    document.body.appendChild(i); i.click();
  });
}
const readText = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsText(f, 'utf-8'); });
function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim() !== ''));
}
const toCSV = rows => '﻿' + rows.map(r => r.map(v => { v = String(v ?? ''); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\r\n');
const FIELDS = {
  word: [['w', '문제', ['문제', '단어', '제시어', '정답', '질문', '주제', 'word', 'w', 'q', 'text', 'question']], ['cat', '카테고리', ['카테고리', 'category', 'cat', '분류']]],
  music: [['title', '제목', ['제목', 'title', '노래', '곡']], ['artist', '가수', ['가수', 'artist', 'singer']], ['decade', '연대', ['연대', 'decade', '년대']], ['tags', '태그', ['태그', 'tags', 'tag']]],
  lyrics: [['front', '앞부분 가사', ['앞부분 가사', '앞가사', '가사', 'front', 'lyric', 'lyrics']], ['answer', '다음 가사', ['다음 가사', '정답 가사', '정답', 'answer', 'next']], ['title', '제목', ['제목', 'title']], ['artist', '가수', ['가수', 'artist']], ['category', '카테고리', ['카테고리', 'category', 'cat']]]
};
function recordsFromText(key, text, isJSON) {
  const fields = FIELDS[SETS[key].kind];
  const findField = name => { const n = String(name).trim().toLowerCase(); const f = fields.find(([, , al]) => al.some(a => a.toLowerCase() === n)); return f ? f[0] : null; };
  if (isJSON) {
    let data = JSON.parse(text);
    if (data && !Array.isArray(data)) data = data.items || data.data || data[key] || Object.values(data).find(Array.isArray) || [];
    return data.map(x => {
      if (typeof x === 'string') return { [fields[0][0]]: x };
      const o = {}; for (const k in x) { const f = findField(k); if (f) o[f] = x[k]; } return o;
    });
  }
  const rows = parseCSV(text); if (!rows.length) return [];
  const header = rows[0].map(findField); const hasHeader = header.filter(Boolean).length > 0;
  const body = hasHeader ? rows.slice(1) : rows;
  return body.map(r => { const o = {}; r.forEach((v, i) => { const f = hasHeader ? header[i] : (fields[i] && fields[i][0]); if (f) o[f] = v.trim(); }); return o; });
}
function exportSet(key, fmt) {
  const set = SETS[key], items = getItems(key), fields = FIELDS[set.kind];
  const rec = it => set.kind === 'music' ? { title: it.title, artist: it.artist, decade: it.decade, tags: it.tags.join(',') } : set.kind === 'lyrics' ? { front: it.front, answer: it.answer, title: it.title, artist: it.artist, category: it.category } : { w: it.w, cat: it.cat };
  const name = `GM27_${set.label.replace(/[^가-힣A-Za-z0-9]+/g, '_')}_${items.length}개`;
  if (fmt === 'json') download(name + '.json', JSON.stringify(items.map(it => { const r = rec(it), o = {}; fields.forEach(([k, lbl]) => o[lbl] = r[k]); return o; }), null, 2));
  else download(name + '.csv', toCSV([fields.map(f => f[1]), ...items.map(it => { const r = rec(it); return fields.map(([k]) => r[k]); })]), 'text/csv');
}

/* ---------------- 화면 관리 ---------------- */
const GAMES = [
  { key: 'g01', num: '01', name: '네 글자 이어 말하기', desc: '앞 두 글자를 보고 뒷말을 완성!', color: '#FFD43B' },
  { key: 'g02', num: '02', name: '몸으로 말해요', desc: '말은 금지! 온몸으로 설명하기', color: '#FF477E' },
  { key: 'g03', num: '03', name: '초성 퀴즈', desc: 'ㄱㄱㄱㅁ? 초성만 보고 맞혀라', color: '#4263FF' },
  { key: 'g04', num: '04', name: '노래 가사 이어 부르기', desc: '가수·제목·가사로 노래 맞히기', color: '#35E0B0' },
  { key: 'g05', num: '05', name: '인물 지목 게임', desc: '3, 2, 1! 동시에 한 사람을 지목', color: '#9B5CFF' },
  { key: 'g06', num: '06', name: '5초 안에 말해요', desc: '주제에 맞는 답 3개를 5초 안에!', color: '#FF8A3D' }
];
const G = k => GAMES.find(g => g.key === k);
const GAME_LABEL = { g01: '네 글자', g02: '몸으로', g03: '초성', g04: '노래', g05: '지목', g06: '5초', manual: '수동' };
const ICONS = {
  g01: `<svg viewBox="0 0 84 84"><rect x="7" y="7" width="32" height="32" rx="9" fill="#101018"/><rect x="45" y="7" width="32" height="32" rx="9" fill="#101018"/><rect x="9.5" y="47.5" width="27" height="27" rx="8" fill="none" stroke="#101018" stroke-width="5" stroke-dasharray="7 5"/><rect x="47.5" y="47.5" width="27" height="27" rx="8" fill="none" stroke="#101018" stroke-width="5" stroke-dasharray="7 5"/><text x="23" y="31.5" font-size="22" font-weight="900" fill="#FFD43B" text-anchor="middle" font-family="Pretendard">군</text><text x="61" y="31.5" font-size="22" font-weight="900" fill="#FFD43B" text-anchor="middle" font-family="Pretendard">고</text><text x="23" y="69" font-size="22" font-weight="900" fill="#101018" text-anchor="middle" font-family="Pretendard">?</text><text x="61" y="69" font-size="22" font-weight="900" fill="#101018" text-anchor="middle" font-family="Pretendard">?</text></svg>`,
  g02: `<svg viewBox="0 0 84 84"><circle cx="42" cy="15" r="9" fill="#101018"/><path d="M42 27v24M42 33L22 18M42 33l21-9M42 51L29 74M42 51l14 22" stroke="#101018" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M12 30l-6-3M10 40H3M70 12l5-5M74 22h7" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>`,
  g03: `<svg viewBox="0 0 84 84"><path d="M14 10h56a10 10 0 0 1 10 10v32a10 10 0 0 1-10 10H38l-16 14v-14h-8A10 10 0 0 1 4 52V20a10 10 0 0 1 10-10z" fill="#fff"/><text x="42" y="47" font-size="30" font-weight="900" fill="#4263FF" text-anchor="middle" font-family="Pretendard">ㄱㄴ?</text></svg>`,
  g04: `<svg viewBox="0 0 84 84"><rect x="30" y="6" width="24" height="40" rx="12" fill="#101018"/><path d="M20 36a22 22 0 0 0 44 0M42 58v16M30 76h24" stroke="#101018" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M68 10v18a5 5 0 1 1-3-4.6V10l10-3v6z" fill="#fff"/></svg>`,
  g05: `<svg viewBox="0 0 84 84"><circle cx="54" cy="28" r="13" fill="#fff"/><path d="M32 78a22 22 0 0 1 44 0z" fill="#fff"/><path d="M4 44h24M19 34l10 10-10 10" stroke="#101018" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`,
  g06: `<svg viewBox="0 0 84 84"><rect x="35" y="4" width="14" height="9" rx="3" fill="#101018"/><path d="M64 18l5-5" stroke="#101018" stroke-width="6" stroke-linecap="round"/><circle cx="42" cy="47" r="31" fill="#101018"/><text x="42" y="62" font-size="42" font-weight="900" fill="#FF8A3D" text-anchor="middle" font-family="GmarketSans,Pretendard">5</text></svg>`
};

let current = null, currentName = '', transitioning = false;
function go(name, arg) {
  if (current && current.cleanup) { try { current.cleanup(); } catch (e) { console.error(e); } }
  T.clear(); Sound.stopAll(); screenToken++; cdActive = false;
  $('#overlay').innerHTML = ''; $('#fx').innerHTML = '';
  const scr = SCREENS[name](arg);
  current = scr; currentName = name;
  const host = $('#screen'); host.innerHTML = ''; scr.el.classList.add('fadein'); host.appendChild(scr.el);
  scr.el.addEventListener('click', ev => {
    const b = ev.target.closest('[data-a]'); if (!b || !scr.act) return;
    const fn = scr.act[b.dataset.a]; if (fn) { fn(b); }
  });
  scr.el.addEventListener('change', ev => { const t = ev.target.closest('[data-f]'); if (t && scr.onField) scr.onField(t.dataset.f, t.value, t); });
  scr.el.addEventListener('click', ev => { const b = ev.target.closest('.seg [data-v]'); if (b && scr.onSeg) { const seg = b.closest('.seg').dataset.seg; Sound.play('click'); scr.onSeg(seg, b.dataset.v); } });
  if (scr.mount) scr.mount();
  renderHints();
}
function transitionTo(name) {
  if (transitioning) return; transitioning = true;
  Sound.play('whoosh');
  const tr = el(`<div class="trans"><i></i><i></i><i></i><i></i><i></i><b>LET'S PLAY!</b></div>`);
  $('#stage').appendChild(tr);
  setTimeout(() => go(name), 470);
  setTimeout(() => { tr.remove(); transitioning = false; }, 1000);
}
function renderHints() {
  const box = $('#hints');
  if (modalStack.length) { box.innerHTML = `<span><kbd>ESC</kbd>닫기</span>`; return; }
  const list = current ? (typeof current.hints === 'function' ? current.hints() : current.hints) || [] : [];
  box.innerHTML = list.map(([k, l]) => `<span><kbd>${esc(k)}</kbd>${esc(l)}</span>`).join('');
}
const commonHints = [['F', '전체화면'], ['M', '사운드'], ['S', '점수판'], ['ESC', '게임 선택']];

/* 게임 화면 공통 틀 */
function shell(g, { bar = '', center = '', controls = '', compact = false, team = true } = {}) {
  const e = el(`<div class="screen bg-retro game" style="--c:${g.color}">
    <div class="g-top"><button class="g-back" data-a="back" title="게임 선택으로 (ESC)"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <div class="g-badge"><span class="n">${g.num}</span><span class="t">${g.name}</span></div></div>
    <div class="g-bar">${bar}</div><div class="g-center">${center}</div>
    <div class="g-controls ${compact ? 'compact' : ''}">${controls}</div></div>`);
  if (team) e.querySelector('.g-top').appendChild(teamBar());
  return e;
}
const backAct = () => { Sound.play('click'); go('menu'); };
const setSeg = (root, seg, v) => $$(`.seg[data-seg="${seg}"] button`, root).forEach(b => b.classList.toggle('on', b.dataset.v === String(v)));
const sizeClass = (s, a, b) => { const n = String(s).length; return n > b ? 'xlong' : n > a ? 'long' : ''; };

/* =========================================================
 * 1. 오프닝
 * ========================================================= */
let grainCache = null;
function grainURL() {
  if (grainCache) return grainCache;
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); const d = x.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0); return (grainCache = c.toDataURL());
}
function applyPhoto(root) {
  const img = root.querySelector('img'); if (!img) return;
  const p = S.settings.photo;
  img.onload = () => root.classList.remove('no-photo');
  img.onerror = () => root.classList.add('no-photo');
  if (img.getAttribute('src') !== photoURL()) img.src = photoURL();
  img.style.objectPosition = `${p.x}% ${p.y}%`;
  img.style.setProperty('--z', p.zoom);
  img.style.filter = `${p.gray ? 'grayscale(1) contrast(1.06)' : ''} brightness(${p.brightness})`;
}
function OpeningScreen() {
  const s = S.settings;
  const e = el(`<div class="screen opening">
    <div class="op-photo"><img alt=""></div><div class="op-fallback"></div>
    <div class="op-grad"></div><div class="op-vignette"></div>
    <div class="grain" style="background-image:url(${grainURL()})"></div>
    <div class="op-photo-note">📷 단체사진은 오른쪽 위 ⚙ 설정 › 첫 화면에서 등록할 수 있어요</div>
    <div class="op-title"><div class="op-gm">${esc(s.title1)}</div><div class="op-main">${esc(s.title2)}</div>
      <div class="op-start"><button class="btn yellow" data-a="start">▶ 시작하기</button></div></div></div>`);
  e.classList.add('no-photo');
  applyPhoto(e);
  const start = () => { Sound.unlock(); transitionTo('menu'); };
  return { el: e, act: { start }, keys: { space: start, enter: start }, hints: [['Space', '시작하기'], ['F', '전체화면'], ['M', '사운드'], ['S', '점수판']], refreshPhoto: () => applyPhoto(e) };
}

/* =========================================================
 * 2. 게임 선택
 * ========================================================= */
function MenuScreen() {
  const e = el(`<div class="screen bg-retro scanlines menu">
    <div class="menu-head"><div class="gm">${esc(S.settings.title1)}</div><h1>오늘은 <em>뭐하고</em> 놀까?</h1></div>
    <div class="cards">${GAMES.map(g => `<button class="card" data-a="launch" data-g="${g.key}" style="--c:${g.color}"><span class="num">${g.num}</span><div class="ico">${ICONS[g.key]}</div><h2>${g.name}</h2><p>${g.desc}</p></button>`).join('')}</div>
    <div class="menu-foot"><button class="btn ghost" data-a="home">처음으로</button><button class="btn blue" data-a="team">팀 설정</button><button class="btn pink" data-a="score">점수판 <kbd>S</kbd></button><button class="btn yellow" data-a="random">🎲 랜덤 게임</button></div></div>`);
  let rolling = false;
  const cards = $$('.card', e);
  cards.forEach(c => c.addEventListener('mouseenter', () => !rolling && Sound.play('click')));
  function launch(key) {
    if (rolling && !launch.force) return;
    const c = cards.find(x => x.dataset.g === key); if (!c) return;
    Sound.play('select'); c.classList.add('hl', 'pick');
    T.timeout(() => go(key), 320);
  }
  function random() {
    if (rolling) return; rolling = true; Sound.play('click');
    const target = Math.floor(Math.random() * 6), steps = 18 + target + Math.floor(Math.random() * 3) * 6;
    let i = 0, delay = 55;
    const step = () => {
      cards.forEach(c => c.classList.remove('hl'));
      const idx = i % 6; cards[idx].classList.add('hl'); Sound.play('roll');
      if (i >= steps) {
        Sound.play('coin');
        T.timeout(() => { launch.force = true; launch(GAMES[idx].key); launch.force = false; }, 650);
        return;
      }
      i++; delay = steps - i < 7 ? delay * 1.28 : delay * 1.04;
      T.timeout(step, delay);
    };
    step();
  }
  const keys = { esc: () => {} };
  GAMES.forEach((g, i) => { keys[String(i + 1)] = () => launch(g.key); });
  keys.space = random;
  return {
    el: e, keys,
    act: { launch: b => launch(b.dataset.g), home: () => { Sound.play('click'); go('opening'); }, team: () => { Sound.play('click'); openTeamModal(); }, score: () => { Sound.play('click'); openScoreboard(); }, random },
    hints: [['1~6', '게임 바로 시작'], ['Space', '랜덤 게임'], ['S', '점수판'], ['F', '전체화면'], ['M', '사운드']]
  };
}

/* =========================================================
 * GAME 01 — 네 글자 이어 말하기
 * ========================================================= */
function Game01() {
  const g = G('g01'); const cats = ['전체', ...SETS.fourWords.cats];
  let mode = S.settings.g01mode || 'B', cat = '전체', tsec = +S.settings.times.g01 || 0;
  const deck = new Deck('fourWords', 'g01'); deck.filter = it => cat === '전체' || it.cat === cat;
  const nonce = Date.now(), revealedIdx = new Set();
  let exhausted = false, remain = 0, tId = null;
  const e = shell(g, {
    bar: `<div class="seg" data-seg="mode"><button data-v="A">A · 전체 단어</button><button data-v="B">B · 이어 말하기</button></div>
      <span class="field-lbl">카테고리</span><select class="sel" data-f="cat">${opts(cats, cat)}</select>
      <select class="sel" data-f="time" title="제한시간">${opts([[0, '⏱ 시간 제한 없음'], [5, '⏱ 5초'], [10, '⏱ 10초'], [15, '⏱ 15초'], [20, '⏱ 20초'], [30, '⏱ 30초']], tsec)}</select>
      <button class="btn xs ghost" data-a="manage">단어 추가·삭제</button><button class="btn xs ghost" data-a="resetUsed">단어 목록 초기화</button>
      <div class="stat-pills"><div class="pill tp" hidden>⏱ <b class="timer-chip tv">0</b></div><div class="pill">전체 <b class="st-total">0</b></div><div class="pill">진행 <b class="st-used">0</b></div></div>`,
    controls: `<button class="btn ghost" data-a="prev">◀ 이전 <kbd>←</kbd></button>
      <button class="btn blue" data-a="reveal">정답 공개 <kbd>Enter</kbd></button>
      <button class="btn green" data-a="correct">○ 정답 <kbd>O</kbd></button>
      <button class="btn red" data-a="pass">✕ 패스 <kbd>X</kbd></button>
      <button class="btn yellow" data-a="next">다음 단어 ▶ <kbd>Space</kbd></button>`
  });
  const center = $('.g-center', e), tp = $('.tp', e), tv = $('.tv', e);
  function stats() { const s = deck.stats(); $('.st-total', e).textContent = s.total.toLocaleString(); $('.st-used', e).textContent = s.used.toLocaleString(); }
  function render() {
    setSeg(e, 'mode', mode); stats();
    const it = deck.cur;
    if (!it) {
      center.innerHTML = exhausted
        ? `<div class="big-msg">🎉 이 카테고리 단어를 모두 사용했어요<small>[단어 목록 초기화]를 누르면 처음부터 다시 나와요</small></div>`
        : `<div class="big-msg start"><span class="k">Space</span> 를 누르면 시작!<small>${mode === 'A' ? 'MODE A · 네 글자 전체를 크게 보여줍니다' : 'MODE B · 앞 두 글자를 보고 뒤 두 글자를 이어 말하세요'}</small></div>`;
      return;
    }
    const rev = mode === 'A' || revealedIdx.has(deck.idx);
    center.innerHTML = `<div class="tiles">${[...it.w].map((c, i) => (mode === 'B' && i >= 2) ? (rev ? `<div class="tile reveal">${c}</div>` : `<div class="tile blank" style="animation-delay:${i * 0.05}s"></div>`) : `<div class="tile" style="animation-delay:${i * 0.05}s">${c}</div>`).join('')}</div>
      <div class="word-cat"><b>#${esc(it.cat)}</b>이번 판 ${deck.idx + 1}번째 단어</div>`;
  }
  function stopTimer() { T.stop(tId); tId = null; tv.classList.remove('warn'); }
  function startTimer() {
    stopTimer();
    if (!tsec || !deck.cur) { tp.hidden = true; return; }
    tp.hidden = false; remain = tsec; tv.textContent = remain;
    tId = T.interval(() => {
      remain--; tv.textContent = Math.max(0, remain);
      if (remain <= 3 && remain > 0) { Sound.play('warn'); tv.classList.add('warn'); }
      if (remain <= 0) { stopTimer(); Sound.play('timeup'); fx('time'); if (mode === 'B') doReveal(true); }
    }, 1000);
  }
  function doReveal(silent) {
    if (!deck.cur || mode === 'A' || revealedIdx.has(deck.idx)) return;
    revealedIdx.add(deck.idx);
    $$('.tile.blank', center).forEach((t, i) => { t.className = 'tile reveal'; t.style.animationDelay = (i * 0.08) + 's'; t.textContent = deck.cur.w[2 + i]; });
    if (!silent) Sound.play('reveal');
  }
  function next() {
    if (!guard('g01next', 200)) return;
    const it = deck.next();
    if (!it) { exhausted = true; stopTimer(); deck.idx = deck.hist.length; render(); deck.idx = deck.hist.length - 1; Sound.play('pass'); return; }
    exhausted = false; Sound.play('next'); render(); startTimer();
  }
  function prev() { const it = deck.prev(); if (!it) { toast('첫 번째 단어예요'); return; } Sound.play('next'); render(); startTimer(); }
  function correct() {
    const it = deck.cur; if (!it || exhausted) return;
    if (awardOnce(`g01:${nonce}:${deck.idx}`, S.currentTeam, 1, 'g01', it.w)) { stopTimer(); fx('ok'); Sound.play('correct'); doReveal(true); }
    else toast('이미 점수가 반영된 단어예요');
  }
  function pass() { if (!deck.cur || exhausted) return; Sound.play('pass'); next(); }
  return {
    el: e,
    mount: render,
    cleanup: stopTimer,
    onSeg: (seg, v) => { if (seg === 'mode') { mode = v; S.settings.g01mode = v; save(); render(); } },
    onField: (f, v) => {
      if (f === 'cat') { cat = v; deck.hist = deck.hist.slice(0, deck.idx + 1); exhausted = false; stats(); toast(`카테고리: ${v}`); }
      if (f === 'time') { tsec = +v; S.settings.times.g01 = tsec; save(); startTimer(); }
      e.focus && document.activeElement.blur();
    },
    act: {
      back: backAct, prev, next, correct, pass, reveal: () => doReveal(false),
      manage: () => openSettings('data', 'fourWords'),
      resetUsed: async () => { if (await confirmBox('단어 목록을 초기화할까요?', '이미 나온 단어 기록이 지워지고 처음부터 다시 나옵니다.', '초기화')) { deck.resetUsed(); exhausted = false; render(); toast('단어 목록을 초기화했어요'); } }
    },
    keys: { space: next, right: next, left: prev, enter: () => doReveal(false), o: correct, x: pass },
    hints: () => [['Space/→', '다음'], ['←', '이전'], ['Enter', '정답 공개'], ['O', '정답 +1'], ['X', '패스'], ['1~' + S.teamCount, '팀 선택'], ...commonHints]
  };
}

/* =========================================================
 * GAME 02 — 몸으로 말해요
 * ========================================================= */
function Game02() {
  const g = G('g02'); const cats = ['전체', ...SETS.charades.cats];
  let cat = '전체', tsec = +S.settings.times.g02 || 60, phase = 'setup';
  const deck = new Deck('charades', 'g02'); deck.filter = it => cat === '전체' || it.cat === cat;
  const nonce = Date.now();
  let correctL = [], passL = [], endAt = 0, left = 0, paused = false, pausedLeft = 0, loop = null, lastSec = null, round = 0, appliedMsg = '';
  const e = shell(g, {});
  const bar = $('.g-bar', e), center = $('.g-center', e), ctr = $('.g-controls', e);
  const team = () => teamById(S.currentTeam);
  function renderSetup() {
    phase = 'setup'; e.classList.remove('danger-bg');
    const custom = ![30, 60, 90, 120].includes(tsec);
    bar.innerHTML = `<span class="field-lbl">카테고리</span><select class="sel" data-f="cat">${opts(cats, cat)}</select>
      <span class="field-lbl">제한시간</span><div class="seg" data-seg="time">${[30, 60, 90, 120].map(v => `<button data-v="${v}">${v}초</button>`).join('')}<button data-v="custom">직접 설정</button></div>
      <input class="inp" data-f="custom" type="number" min="5" max="900" value="${tsec}" style="width:150px" ${custom ? '' : 'hidden'}>
      <button class="btn xs ghost" data-a="manage">제시어 추가·삭제</button>
      <div class="stat-pills"><div class="pill">제시어 <b>${deck.stats().total}</b></div><div class="pill">남은 <b>${deck.stats().total - deck.stats().used}</b></div></div>`;
    setSeg(e, 'time', custom ? 'custom' : tsec);
    const t = team();
    center.innerHTML = `<div class="q-card" style="--c:${g.color}"><div class="q-cat">READY</div><div class="q-text long">맞히는 사람은<br>TV를 등지고 앉아주세요!</div>
      <div class="note" style="font-size:34px;margin-top:30px;color:#fff">도전 팀 <b style="color:${t.color}">${esc(t.name)}</b> · 제한시간 <b style="color:var(--yellow)">${tsec}초</b> · 정답마다 +1점</div></div>`;
    ctr.className = 'g-controls';
    ctr.innerHTML = `<button class="btn yellow" data-a="start" style="height:110px;font-size:42px;padding:0 60px">▶ 게임 시작 <kbd>Space</kbd></button>`;
    renderHints();
  }
  function renderPlay() {
    bar.innerHTML = `<div class="stat-pills" style="margin-left:0"><div class="pill">도전 팀 <b style="color:${team().color}">${esc(team().name)}</b></div><div class="pill">카테고리 <b>${esc(cat)}</b></div><div class="pill">패스 <b class="pv">${passL.length}</b></div></div>`;
    center.innerHTML = `<div class="ch-top"><div class="score-box time"><span>남은 시간</span><b class="tv">${Math.ceil(left)}</b></div><div class="score-box"><span>정답</span><b class="cv">${correctL.length}</b></div></div>
      <div class="big-word wv"></div><div class="paused" hidden><div>⏸ 일시정지</div></div>`;
    ctr.className = 'g-controls';
    ctr.innerHTML = `<button class="btn green" data-a="correct" style="padding:0 60px">○ 정답 <kbd>O</kbd></button><button class="btn red" data-a="pass" style="padding:0 60px">✕ 패스 <kbd>X</kbd></button>
      <button class="btn ghost" data-a="pause">⏸ 일시정지 <kbd>P</kbd></button><button class="btn ghost" data-a="end">■ 종료</button>`;
    showWord(); renderHints();
  }
  function showWord() {
    const w = $('.wv', center); if (!w || !deck.cur) return;
    w.className = 'big-word wv ' + sizeClass(deck.cur.w, 7, 11); w.textContent = deck.cur.w;
    void w.offsetWidth; w.style.animation = 'none'; void w.offsetWidth; w.style.animation = '';
  }
  function draw() {
    let it = deck.next();
    if (!it) { deck.resetUsed(); toast('제시어를 모두 사용해서 다시 섞었어요'); it = deck.next(); }
    return it;
  }
  async function start() {
    if (phase !== 'setup' || !guard('g02start', 600)) return;
    if (!deck.pool().length) { toast('제시어가 없어요', true); return; }
    phase = 'countdown'; round++; correctL = []; passL = []; left = tsec; paused = false; lastSec = null;
    await countdown(3, '시작!');
    if (phase !== 'countdown') return;
    phase = 'play';
    if (!draw()) { toast('제시어가 없어요', true); renderSetup(); return; }
    endAt = Date.now() + tsec * 1000; renderPlay();
    loop = T.interval(tick, 100);
  }
  function tick() {
    if (paused || phase !== 'play') return;
    left = Math.max(0, (endAt - Date.now()) / 1000);
    const sec = Math.ceil(left), tv = $('.tv', center);
    if (tv) tv.textContent = sec;
    if (sec <= 5 && sec > 0 && sec !== lastSec) { lastSec = sec; Sound.play('warn'); $('.score-box.time', center)?.classList.add('warn'); e.classList.add('danger-bg'); }
    if (left <= 0) finish(true);
  }
  function correct() {
    if (phase !== 'play' || paused || !guard('g02ok', 250)) return;
    correctL.push(deck.cur.w); $('.cv', center).textContent = correctL.length;
    Sound.play('correct'); fx('ok'); draw(); showWord();
  }
  function pass() {
    if (phase !== 'play' || paused || !guard('g02pass', 250)) return;
    passL.push(deck.cur.w); const pv = $('.pv', bar); if (pv) pv.textContent = passL.length;
    Sound.play('pass'); draw(); showWord();
  }
  function pause() {
    if (phase !== 'play') return;
    if (paused) { endAt = Date.now() + pausedLeft * 1000; paused = false; $('.paused', center).hidden = true; Sound.play('go'); }
    else { pausedLeft = left; paused = true; $('.paused', center).hidden = false; Sound.play('click'); }
  }
  function finish(timeUp) {
    if (phase !== 'play') return;
    phase = 'result'; T.stop(loop); loop = null; e.classList.remove('danger-bg');
    if (timeUp) { Sound.play('timeup'); fx('time'); } else Sound.play('click');
    const t = team();
    if (correctL.length > 0 && awardOnce(`g02:${nonce}:${round}`, t.id, correctL.length, 'g02', `라운드 정답 ${correctL.length}개`)) appliedMsg = `<b style="color:${t.color}">${esc(t.name)}</b>에 <b>+${correctL.length}점</b> 반영 완료!`;
    else appliedMsg = `이번 라운드는 획득 점수가 없어요`;
    T.timeout(renderResult, timeUp ? 700 : 0);
  }
  function renderResult() {
    bar.innerHTML = `<div class="stat-pills" style="margin-left:0"><div class="pill">라운드 결과</div></div>`;
    center.innerHTML = `<div class="applied">${appliedMsg}</div><div class="result">
      <div class="res-box ok"><h3>맞힌 제시어 <b>${correctL.length}</b></h3><div class="res-list">${correctL.map(w => `<span>${esc(w)}</span>`).join('') || '<div class="res-empty">없음</div>'}</div></div>
      <div class="res-box no"><h3>패스한 제시어 <b>${passL.length}</b></h3><div class="res-list">${passL.map(w => `<span>${esc(w)}</span>`).join('') || '<div class="res-empty">없음</div>'}</div></div></div>`;
    ctr.innerHTML = `<button class="btn yellow" data-a="again">↻ 다음 라운드 <kbd>Space</kbd></button><button class="btn pink" data-a="score">점수판 <kbd>S</kbd></button><button class="btn ghost" data-a="back">게임 선택</button>`;
    renderHints();
  }
  return {
    el: e, mount: renderSetup,
    cleanup: () => { phase = 'gone'; },
    onTeam: () => { if (phase === 'setup') renderSetup(); },
    onSeg: (seg, v) => { if (seg === 'time') { if (v === 'custom') { $('[data-f="custom"]', e).hidden = false; $('[data-f="custom"]', e).focus(); setSeg(e, 'time', 'custom'); return; } tsec = +v; S.settings.times.g02 = tsec; save(); renderSetup(); } },
    onField: (f, v) => {
      if (f === 'cat') { cat = v; deck.hist = deck.hist.slice(0, deck.idx + 1); renderSetup(); }
      if (f === 'custom') { const n = clamp(parseInt(v, 10) || 60, 5, 900); tsec = n; S.settings.times.g02 = n; save(); renderSetup(); }
    },
    act: { back: backAct, start, correct, pass, pause, end: () => finish(false), again: () => { Sound.play('click'); renderSetup(); }, score: openScoreboard, manage: () => openSettings('data', 'charades') },
    keys: {
      space: () => { if (phase === 'setup') start(); else if (phase === 'result') renderSetup(); },
      enter: () => { if (phase === 'setup') start(); },
      o: correct, x: pass, p: pause
    },
    hints: () => phase === 'play' ? [['O', '정답 +1'], ['X', '패스'], ['P', '일시정지'], ['M', '사운드'], ['ESC', '게임 선택']]
      : [['Space', phase === 'result' ? '다음 라운드' : '시작'], ['1~' + S.teamCount, '팀 선택'], ...commonHints]
  };
}

/* =========================================================
 * GAME 03 — 초성 퀴즈
 * ========================================================= */
function quizCore({ deck }) {
  /* 03/04가 공유하는 진행 로직: 다음/이전/정답/오답/타이머 */
  const nonce = Date.now(); const st = new Map();
  const S0 = () => { if (!st.has(deck.idx)) st.set(deck.idx, { hint: 0, first: false, open: false }); return st.get(deck.idx); };
  return { nonce, st, S0 };
}
function Game03() {
  const g = G('g03'); const cats = ['랜덤', ...SETS.consonant.cats];
  let cat = '랜덤', diff = '전체', tsec = +S.settings.times.g03 || 0, exhausted = false, tId = null, remain = 0;
  const deck = new Deck('consonant', 'g03'); deck.filter = it => (cat === '랜덤' || it.cat === cat) && (diff === '전체' || diffOf(it.w) === diff);
  const { nonce, S0 } = quizCore({ g, deck });
  const e = shell(g, {
    bar: `<span class="field-lbl">카테고리</span><select class="sel" data-f="cat">${opts(cats, cat)}</select>
      <div class="seg" data-seg="diff">${['전체', '쉬움', '보통', '어려움'].map(v => `<button data-v="${v}">${v}</button>`).join('')}</div>
      <select class="sel" data-f="time">${opts([[0, '⏱ 시간 제한 없음'], [10, '⏱ 10초'], [20, '⏱ 20초'], [30, '⏱ 30초'], [60, '⏱ 60초']], tsec)}</select>
      <button class="btn xs ghost" data-a="manage">문제 추가·삭제</button><button class="btn xs ghost" data-a="resetUsed">기록 초기화</button>
      <div class="stat-pills"><div class="pill tp" hidden>⏱ <b class="timer-chip tv">0</b></div><div class="pill">문제 <b class="st-total">0</b></div><div class="pill">진행 <b class="st-used">0</b></div></div>`,
    controls: `<button class="btn ghost" data-a="prev">◀ 이전 <kbd>←</kbd></button><button class="btn ghost" data-a="hint">💡 힌트 <kbd>H</kbd></button><button class="btn ghost" data-a="first">첫 글자 <kbd>G</kbd></button>
      <button class="btn blue" data-a="reveal">정답 공개 <kbd>Enter</kbd></button><button class="btn green" data-a="correct">○ 정답 <kbd>O</kbd></button><button class="btn red" data-a="wrong">✕ 오답 <kbd>X</kbd></button><button class="btn yellow" data-a="next">다음 ▶ <kbd>Space</kbd></button>`,
    compact: true
  });
  const center = $('.g-center', e), tp = $('.tp', e), tv = $('.tv', e);
  function stats() { const s = deck.stats(); $('.st-total', e).textContent = s.total; $('.st-used', e).textContent = s.used; }
  function render() {
    setSeg(e, 'diff', diff); stats();
    const it = deck.cur;
    if (!it || exhausted) {
      center.innerHTML = exhausted ? `<div class="big-msg">🎉 조건에 맞는 문제를 모두 풀었어요<small>[기록 초기화] 또는 카테고리·난이도를 바꿔보세요</small></div>`
        : `<div class="big-msg start"><span class="k">Space</span> 를 누르면 시작!<small>초성을 보고 정답을 외쳐주세요 · 여러 정답이 가능하면 진행자가 판단해 O / X</small></div>`;
      return;
    }
    const s = S0(), chars = [...it.w], cho = [...toChosung(it.w)];
    const n = chars.length, cls = n > 8 ? 'xsmall' : n > 5 ? 'small' : '';
    let si = 0;
    const tiles = chars.map((c, i) => {
      if (c === ' ') return `<div class="ch sp"></div>`;
      const first = si++ === 0;
      return (s.open || (first && s.first)) ? `<div class="ch open" style="animation-delay:${i * 0.04}s">${c}</div>` : `<div class="ch" style="animation-delay:${i * 0.04}s">${esc(cho[i])}</div>`;
    }).join('');
    const sylls = chars.filter(isSyl);
    const hints = s.hint ? `<div class="hint"><em>카테고리</em>${esc(it.cat)}</div><div class="hint"><em>글자 수</em>${sylls.length}글자</div>${s.hint > 1 ? `<div class="hint"><em>마지막 글자</em>'${sylls[sylls.length - 1]}'</div>` : ''}` : '';
    center.innerHTML = `<div class="cho ${cls}">${tiles}</div><div class="hint-row">${hints}</div>${s.open ? `<div class="answer" style="font-size:44px;color:var(--muted)">정답 공개!</div>` : ''}`;
  }
  function stopTimer() { T.stop(tId); tId = null; tv.classList.remove('warn'); }
  function startTimer() {
    stopTimer(); if (!tsec || !deck.cur) { tp.hidden = true; return; }
    tp.hidden = false; remain = tsec; tv.textContent = remain;
    tId = T.interval(() => { remain--; tv.textContent = Math.max(0, remain); if (remain <= 3 && remain > 0) { Sound.play('warn'); tv.classList.add('warn'); } if (remain <= 0) { stopTimer(); Sound.play('timeup'); fx('time'); } }, 1000);
  }
  function next() {
    if (!guard('g03next', 200)) return;
    const it = deck.next(); exhausted = !it; if (!it) { stopTimer(); deck.idx = deck.hist.length - 1; }
    Sound.play(it ? 'next' : 'pass'); render(); if (it) startTimer();
  }
  function prev() { if (!deck.prev()) { toast('첫 번째 문제예요'); return; } exhausted = false; Sound.play('next'); render(); startTimer(); }
  const live = () => deck.cur && !exhausted;
  function hint() { if (!live()) return; const s = S0(); if (s.hint >= 2) { toast('힌트를 모두 공개했어요'); return; } s.hint++; Sound.play('reveal'); render(); }
  function first() { if (!live()) return; S0().first = true; Sound.play('reveal'); render(); }
  function reveal() { if (!live() || S0().open) return; S0().open = true; stopTimer(); Sound.play('reveal'); render(); }
  function correct() {
    if (!live()) return;
    if (awardOnce(`g03:${nonce}:${deck.idx}`, S.currentTeam, 1, 'g03', deck.cur.w)) { stopTimer(); fx('ok'); Sound.play('correct'); S0().open = true; render(); }
    else toast('이미 점수가 반영된 문제예요');
  }
  function wrong() { if (!live() || !guard('g03wrong', 400)) return; fx('no'); Sound.play('wrong'); }
  return {
    el: e, mount: render, cleanup: stopTimer,
    onSeg: (seg, v) => { if (seg === 'diff') { diff = v; deck.hist = deck.hist.slice(0, deck.idx + 1); exhausted = false; render(); } },
    onField: (f, v) => {
      if (f === 'cat') { cat = v; deck.hist = deck.hist.slice(0, deck.idx + 1); exhausted = false; stats(); toast(`카테고리: ${v}`); }
      if (f === 'time') { tsec = +v; S.settings.times.g03 = tsec; save(); startTimer(); }
      document.activeElement.blur();
    },
    act: { back: backAct, prev, next, hint, first, reveal, correct, wrong, manage: () => openSettings('data', 'consonant'),
      resetUsed: async () => { if (await confirmBox('초성 퀴즈 기록을 초기화할까요?', '이미 나온 문제가 다시 나올 수 있게 됩니다.', '초기화')) { deck.resetUsed(); exhausted = false; render(); toast('초기화했어요'); } } },
    keys: { space: next, right: next, left: prev, enter: reveal, o: correct, x: wrong, h: hint, g: first },
    hints: () => [['Space/→', '다음'], ['←', '이전'], ['Enter', '정답'], ['H', '힌트'], ['G', '첫 글자'], ['O', '정답 +1'], ['X', '오답'], ['1~' + S.teamCount, '팀'], ['S', '점수판'], ['ESC', '게임 선택']]
  };
}

/* =========================================================
 * GAME 04 — 노래 가사 이어 부르기
 * ========================================================= */
function Game04() {
  const g = G('g04'); const cats = ['랜덤', ...MUSIC_CATS];
  let mode = 'artist', cat = '랜덤', tsec = +S.settings.times.g04 || 0, exhausted = false, tId = null, remain = 0;
  const decks = {
    artist: new Deck('music', 'g04artist'), title: new Deck('music', 'g04title'), lyrics: new Deck('lyrics', 'g04lyrics')
  };
  const fl = it => cat === '랜덤' || (it.cats ? it.cats.includes(cat) : it.category === cat || (cat === '노래방 인기곡' && it.category === '노래방'));
  Object.values(decks).forEach(d => { d.filter = fl; });
  const nonce = Date.now(); const stMap = {};
  const deck = () => decks[mode];
  const S0 = () => { const k = mode + ':' + deck().idx; return stMap[k] || (stMap[k] = { h1: false, h2: false, open: false }); };
  const e = shell(g, {
    bar: `<div class="seg" data-seg="mode"><button data-v="artist">🎤 가수 → 대표곡</button><button data-v="title">ㄱㄴ 제목 초성</button><button data-v="lyrics">📝 가사 이어 부르기</button></div>
      <select class="sel" data-f="cat">${opts(cats.map(c => [c, c === '랜덤' ? '🎲 랜덤' : c]), cat)}</select>
      <select class="sel" data-f="time">${opts([[0, '⏱ 제한 없음'], [10, '⏱ 10초'], [20, '⏱ 20초'], [30, '⏱ 30초'], [60, '⏱ 60초']], tsec)}</select>
      <button class="btn xs ghost" data-a="manage">문제 관리</button>
      <div class="stat-pills"><div class="pill tp" hidden>⏱ <b class="timer-chip tv">0</b></div><div class="pill">문제 <b class="st-total">0</b></div><div class="pill">진행 <b class="st-used">0</b></div></div>`,
    controls: '', compact: true
  });
  const center = $('.g-center', e), ctr = $('.g-controls', e), tp = $('.tp', e), tv = $('.tv', e);
  const labels = () => mode === 'artist' ? ['💡 제목 초성', '연대 힌트'] : mode === 'title' ? ['🎤 가수 힌트', '연대 힌트'] : ['🎤 가수 힌트', '🎵 제목 힌트'];
  function renderControls() {
    const [a, b] = labels();
    ctr.innerHTML = `<button class="btn ghost" data-a="prev">◀ 이전 <kbd>←</kbd></button><button class="btn ghost" data-a="h1">${a} <kbd>H</kbd></button><button class="btn ghost" data-a="h2">${b} <kbd>G</kbd></button>
      <button class="btn blue" data-a="reveal">정답 공개 <kbd>Enter</kbd></button><button class="btn green" data-a="correct">○ 정답 <kbd>O</kbd></button><button class="btn red" data-a="wrong">✕ 오답 <kbd>X</kbd></button><button class="btn yellow" data-a="next">다음 ▶ <kbd>Space</kbd></button>`;
  }
  function stats() { const s = deck().stats(); $('.st-total', e).textContent = s.total; $('.st-used', e).textContent = s.used; }
  function render() {
    setSeg(e, 'mode', mode); stats();
    const d = deck(), it = d.cur;
    if (mode === 'lyrics' && !getItems('lyrics').length) {
      center.innerHTML = `<div class="q-card"><div class="q-cat">가사 문제 0개</div><div class="q-text xlong">직접 보유한 가사를 등록하면<br>가사 이어 부르기를 할 수 있어요</div>
        <div class="note" style="font-size:28px;margin:26px 0 30px">저작권 보호를 위해 가사는 기본 포함하지 않습니다. 화면에서 직접 입력하거나 CSV·JSON으로 일괄 등록하세요.</div>
        <button class="btn mint sm" data-a="manage">📝 가사 문제 등록하기</button> <button class="btn ghost sm" data-a="toArtist">🎤 가수 → 대표곡 모드로 하기</button></div>`;
      return;
    }
    if (!it || exhausted) {
      center.innerHTML = exhausted ? `<div class="big-msg">🎉 조건에 맞는 문제를 모두 풀었어요<small>설정 › 문제 데이터에서 사용 기록을 초기화하거나 카테고리를 바꿔보세요</small></div>`
        : `<div class="big-msg start"><span class="k">Space</span> 를 누르면 시작!<small>${mode === 'artist' ? '가수 이름을 보고 대표곡을 맞혀보세요' : mode === 'title' ? '노래 제목의 초성을 보고 제목을 맞혀보세요' : '앞부분 가사를 보고 다음 가사를 이어 불러보세요'}</small></div>`;
      return;
    }
    const s = S0(); let html = '', hints = [];
    if (mode === 'artist') {
      html = `<div class="music-sub">이 가수의 대표곡은?</div><div class="music-q ${sizeClass(it.artist, 8, 14)}">${esc(it.artist)}</div>`;
      if (s.h1) hints.push(`<div class="hint"><em>제목 초성</em>${esc(toChosung(it.title))}</div>`);
      if (s.h2) hints.push(`<div class="hint"><em>연대</em>${esc(it.decade || '-')}</div>`);
      if (s.open) {
        const others = getItems('music').filter(x => x.artist === it.artist && x.id !== it.id).map(x => x.title);
        html += `<div class="answer">♪ ${esc(it.title)}${others.length ? `<small class="other-songs">다른 대표곡도 정답 인정: ${esc(others.join(' · '))}</small>` : ''}</div>`;
      }
    } else if (mode === 'title') {
      const chars = [...it.title], cho = [...toChosung(it.title)], n = chars.length;
      const cls = n > 9 ? 'xsmall' : n > 5 ? 'small' : '';
      html = `<div class="music-sub" style="margin-bottom:26px">노래 제목 초성 맞히기</div><div class="cho ${cls}">${chars.map((c, i) => c === ' ' ? '<div class="ch sp"></div>' : `<div class="ch ${s.open ? 'open' : ''}" style="animation-delay:${i * 0.04}s">${esc(s.open ? c : cho[i])}</div>`).join('')}</div>`;
      if (s.h1) hints.push(`<div class="hint"><em>가수</em>${esc(it.artist)}</div>`);
      if (s.h2) hints.push(`<div class="hint"><em>연대</em>${esc(it.decade || '-')}</div>`);
      if (s.open) html += `<div class="answer" style="font-size:60px">${esc(it.title)}<small>${esc(it.artist)}</small></div>`;
    } else {
      html = `<div class="lyric-front">“${esc(it.front)}”</div>${s.open ? `<div class="lyric-ans">${esc(it.answer)}</div>` : `<div class="lyric-hidden">♪ 다음 가사는? ♪</div>`}`;
      if (s.h1) hints.push(`<div class="hint"><em>가수</em>${esc(it.artist || '정보 없음')}</div>`);
      if (s.h2) hints.push(`<div class="hint"><em>제목</em>${esc(it.title || '정보 없음')}</div>`);
    }
    center.innerHTML = html + `<div class="hint-row">${hints.join('')}</div>`;
  }
  function stopTimer() { T.stop(tId); tId = null; tv.classList.remove('warn'); }
  function startTimer() {
    stopTimer(); if (!tsec || !deck().cur) { tp.hidden = true; return; }
    tp.hidden = false; remain = tsec; tv.textContent = remain;
    tId = T.interval(() => { remain--; tv.textContent = Math.max(0, remain); if (remain <= 3 && remain > 0) { Sound.play('warn'); tv.classList.add('warn'); } if (remain <= 0) { stopTimer(); Sound.play('timeup'); fx('time'); } }, 1000);
  }
  const live = () => deck().cur && !exhausted && !(mode === 'lyrics' && !getItems('lyrics').length);
  function next() {
    if (!guard('g04next', 200)) return;
    if (mode === 'lyrics' && !getItems('lyrics').length) { openSettings('data', 'lyrics'); return; }
    const it = deck().next(); exhausted = !it; if (!it) stopTimer();
    Sound.play(it ? 'next' : 'pass'); render(); if (it) startTimer();
  }
  function prev() { if (!deck().prev()) { toast('첫 번째 문제예요'); return; } exhausted = false; Sound.play('next'); render(); startTimer(); }
  function hint(k) { if (!live()) return; S0()[k] = true; Sound.play('reveal'); render(); }
  function reveal() { if (!live() || S0().open) return; S0().open = true; stopTimer(); Sound.play('reveal'); render(); }
  function correct() {
    if (!live()) return;
    if (awardOnce(`g04:${nonce}:${mode}:${deck().idx}`, S.currentTeam, 1, 'g04', deck().cur.title || deck().cur.answer)) { stopTimer(); fx('ok'); Sound.play('correct'); S0().open = true; render(); }
    else toast('이미 점수가 반영된 문제예요');
  }
  function wrong() { if (!live() || !guard('g04wrong', 400)) return; fx('no'); Sound.play('wrong'); }
  function setMode(v) { mode = v; exhausted = false; stopTimer(); tp.hidden = true; renderControls(); render(); if (deck().cur) startTimer(); }
  return {
    el: e, mount: () => { renderControls(); render(); }, cleanup: stopTimer,
    onSeg: (seg, v) => { if (seg === 'mode') setMode(v); },
    onField: (f, v) => {
      if (f === 'cat') { cat = v; Object.values(decks).forEach(d => { d.hist = d.hist.slice(0, d.idx + 1); }); exhausted = false; stats(); toast(`카테고리: ${v}`); }
      if (f === 'time') { tsec = +v; S.settings.times.g04 = tsec; save(); startTimer(); }
      document.activeElement.blur();
    },
    act: { back: backAct, prev, next, reveal, correct, wrong, h1: () => hint('h1'), h2: () => hint('h2'), manage: () => openSettings('data', mode === 'lyrics' ? 'lyrics' : 'music'), toArtist: () => setMode('artist') },
    keys: { space: next, right: next, left: prev, enter: reveal, o: correct, x: wrong, h: () => hint('h1'), g: () => hint('h2') },
    hints: () => [['Space/→', '다음'], ['←', '이전'], ['Enter', '정답'], ['H/G', '힌트'], ['O', '정답 +1'], ['X', '오답'], ['1~' + S.teamCount, '팀'], ['S', '점수판'], ['ESC', '게임 선택']],
    refresh: render
  };
}

/* =========================================================
 * GAME 05 — 인물 지목 게임 (팀 점수 없이 진행)
 * ========================================================= */
function Game05() {
  const g = G('g05'); const cats = ['랜덤', ...SETS.friends.cats.filter(c => c !== '매운맛'), '매운맛'];
  let cat = '랜덤', phase = 'idle', exhausted = false;
  const deck = new Deck('friends', 'g05'); deck.filter = it => cat === '랜덤' ? it.cat !== '매운맛' : it.cat === cat;
  const e = shell(g, {
    bar: `<span class="field-lbl">카테고리</span><div class="seg" data-seg="cat">${cats.map(c => `<button data-v="${c}">${c === '매운맛' ? '🌶 매운맛' : c}</button>`).join('')}</div>
      <button class="btn xs ghost" data-a="manage">질문 추가</button><button class="btn xs ghost" data-a="people">참가자 등록</button>
      <div class="stat-pills"><div class="pill">질문 <b class="st-total">0</b></div><div class="pill">진행 <b class="st-used">0</b></div></div>`,
    controls: `<button class="btn ghost" data-a="prev">◀ 이전 <kbd>←</kbd></button><button class="btn ghost" data-a="skip">건너뛰기 <kbd>X</kbd></button>
      <button class="btn pink" data-a="point" style="padding:0 50px">👉 3, 2, 1 지목! <kbd>Enter</kbd></button><button class="btn yellow" data-a="next">다음 질문 ▶ <kbd>Space</kbd></button>`,
    team: false
  });
  const center = $('.g-center', e); center.remove();
  const lay = el(`<div class="f-layout"><div class="f-main"></div><div class="f-side"></div></div>`); e.appendChild(lay);
  const main = $('.f-main', lay), side = $('.f-side', lay);
  function stats() { const s = deck.stats(); $('.st-total', e).textContent = s.total; $('.st-used', e).textContent = s.used; }
  function renderSide() {
    const rank = Object.entries(S.picks).filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]);
    side.innerHTML = `<h3>🏆 최다 지목 순위 <button class="btn xs ghost" data-a="ranking">전체</button></h3>
      ${rank.length ? `<div><div style="display:none"></div>${rank.slice(0, 8).map(([n, c], i) => `<div class="rank-row"><span class="r">${i === 0 || c !== rank[i - 1][1] ? i + 1 : '='}</span><span class="nm">${esc(n)}</span><span class="c">${c}표</span></div>`).join('')}</div>` : `<div class="empty-note">아직 기록이 없어요.<br>지목 후 가장 많이 지목된 사람을 눌러 기록하세요.</div>`}
      <div style="margin-top:auto;display:flex;gap:10px;padding-top:16px"><button class="btn xs ghost" data-a="undoPick">↶ 기록 취소</button><button class="btn xs ghost" data-a="resetPicks">기록 초기화</button></div>`;
  }
  function render() {
    setSeg(e, 'cat', cat); stats(); renderSide();
    const it = deck.cur;
    if (!it || exhausted) {
      main.innerHTML = exhausted ? `<div class="big-msg">🎉 이 카테고리 질문을 모두 했어요<small>다른 카테고리를 고르거나 설정에서 기록을 초기화하세요</small></div>`
        : `<div class="big-msg start"><span class="k">Space</span> 를 누르면 질문 공개!<small>질문을 읽고 Enter → 3, 2, 1 카운트다운 후 동시에 지목하세요</small></div>`;
      return;
    }
    const people = S.participants;
    main.innerHTML = `<div class="q-card" style="--c:${it.cat === '매운맛' ? '#FF3B3B' : g.color}"><div class="q-cat">${it.cat === '매운맛' ? '🌶 ' : ''}${esc(it.cat)}</div><div class="q-text ${sizeClass(it.w, 18, 26)}">${esc(it.w)}</div></div>
      ${phase === 'pointed' ? (people.length ? `<div class="note" style="font-size:26px;margin-top:22px;color:#fff">👇 가장 많이 지목된 사람을 눌러 기록하세요 (여러 명 가능)</div><div class="pick-panel">${people.map(p => `<button data-a="pick" data-n="${esc(p)}">${esc(p)}${S.picks[p] ? `<i>${S.picks[p]}</i>` : ''}</button>`).join('')}</div>`
        : `<div class="note" style="font-size:26px;margin-top:26px">참가자 이름을 등록하면 지목 결과를 기록할 수 있어요 <button class="btn xs mint" data-a="people">참가자 등록</button></div>`) : ''}`;
  }
  function next() { if (!guard('g05next', 200)) return; const it = deck.next(); exhausted = !it; phase = 'idle'; Sound.play(it ? 'next' : 'pass'); render(); }
  function prev() { if (!deck.prev()) { toast('첫 번째 질문이에요'); return; } exhausted = false; phase = 'idle'; Sound.play('next'); render(); }
  function skip() { if (!deck.cur) { next(); return; } Sound.play('pass'); next(); }
  async function point() {
    if (!deck.cur || exhausted || phase === 'counting') return;
    phase = 'counting';
    await countdown(3, '지목!');
    if (phase !== 'counting') return;
    Sound.play('point'); phase = 'pointed'; render();
  }
  function pick(b) {
    const n = b.dataset.n; if (!n || !guard('pick' + n, 250)) return;
    S.picks[n] = (S.picks[n] || 0) + 1; S.pickLog.push({ q: deck.cur ? deck.cur.w : '', name: n, ts: Date.now() }); save();
    Sound.play('coin'); render();
  }
  function undoPick() { const l = S.pickLog.pop(); if (!l) { toast('취소할 기록이 없어요'); return; } S.picks[l.name] = Math.max(0, (S.picks[l.name] || 0) - 1); save(); toast(`'${l.name}' 1표 취소`); render(); }
  return {
    el: e, mount: render, cleanup: () => { phase = 'gone'; },
    onSeg: (seg, v) => { if (seg === 'cat') { cat = v; deck.hist = deck.hist.slice(0, deck.idx + 1); exhausted = false; stats(); setSeg(e, 'cat', cat); if (v === '매운맛') toast('🌶 매운맛 질문이 나옵니다'); } },
    act: { back: backAct, prev, next, skip, point, pick, undoPick, manage: () => openSettings('data', 'friends'), people: () => openTeamModal(), ranking: openRanking,
      resetPicks: async () => { if (await confirmBox('지목 기록을 초기화할까요?', '최다 지목자 순위가 모두 지워집니다.', '초기화')) { S.picks = {}; S.pickLog = []; save(); render(); } } },
    keys: { space: next, right: next, left: prev, x: skip, enter: point },
    hints: () => [['Space/→', '다음 질문'], ['←', '이전'], ['Enter', '3·2·1 지목'], ['X', '건너뛰기'], ...commonHints],
    refresh: render
  };
}
function openRanking() {
  const rank = Object.entries(S.picks).filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]);
  const body = el(`<div>${rank.length ? rank.map(([n, c], i) => `<div class="rank-row" style="font-size:32px"><span class="r">${i + 1}</span><span class="nm">${esc(n)}</span><span class="c">${c}표</span></div>`).join('') : '<div class="empty-note">기록이 없어요</div>'}
    <div class="sec">최근 기록</div>${S.pickLog.slice(-12).reverse().map(l => `<div class="list-item"><span class="t">${esc(l.q)}</span><span class="c">→ ${esc(l.name)}</span></div>`).join('') || '<div class="note">없음</div>'}</div>`);
  openModal({ title: '🏆 최다 지목자 순위', size: 'sm', body });
}

/* =========================================================
 * GAME 06 — 5초 안에 말해요
 * ========================================================= */
function Game06() {
  const g = G('g06'); const cats = ['랜덤', ...SETS.fiveSeconds.cats];
  let cat = '랜덤', tsec = +S.settings.times.g06 || 5, phase = 'idle', exhausted = false, endAt = 0, loop = null, lastSec = null;
  const deck = new Deck('fiveSeconds', 'g06'); deck.filter = it => cat === '랜덤' || it.cat === cat;
  const nonce = Date.now(); const R = 130, C = 2 * Math.PI * R;
  const e = shell(g, {
    bar: `<span class="field-lbl">카테고리</span><select class="sel" data-f="cat">${opts(cats, cat)}</select>
      <span class="field-lbl">제한시간</span><div class="seg" data-seg="time">${[5, 7, 10, 15].map(v => `<button data-v="${v}">${v}초</button>`).join('')}</div>
      <button class="btn xs ghost" data-a="manage">주제 추가·삭제</button>
      <div class="stat-pills"><div class="pill">주제 <b class="st-total">0</b></div><div class="pill">진행 <b class="st-used">0</b></div></div>`,
    controls: `<button class="btn yellow" data-a="start" style="padding:0 54px">▶ 시작 <kbd>Space</kbd></button><button class="btn green" data-a="ok" style="padding:0 54px">○ 성공 <kbd>O</kbd></button>
      <button class="btn red" data-a="fail" style="padding:0 54px">✕ 실패 <kbd>X</kbd></button><button class="btn blue" data-a="next">다음 문제 ▶ <kbd>→</kbd></button>`
  });
  const center = $('.g-center', e);
  function stats() { const s = deck.stats(); $('.st-total', e).textContent = s.total; $('.st-used', e).textContent = s.used; }
  function render() {
    setSeg(e, 'time', tsec); stats();
    const it = deck.cur;
    if (!it || exhausted) {
      center.innerHTML = exhausted ? `<div class="big-msg">🎉 이 카테고리 주제를 모두 사용했어요<small>다른 카테고리를 고르거나 설정에서 기록을 초기화하세요</small></div>`
        : `<div class="big-msg start"><span class="k">→</span> 를 누르면 문제 공개!<small>문제를 먼저 보여준 뒤 Space로 타이머를 시작하세요</small></div>`;
      return;
    }
    center.innerHTML = `<div class="five-wrap"><div class="q-card"><div class="q-cat">${esc(it.cat)}</div><div class="q-text ${sizeClass(it.w, 14, 20)}">${esc(it.w)}</div>
      <div class="five-ready">${phase === 'ready' ? `준비되면 <b style="color:var(--yellow)">Space</b>로 타이머 시작` : phase === 'done' ? '→ 다음 문제' : '말해요!'}</div></div>
      <div class="gauge"><svg viewBox="0 0 300 300"><circle class="trk" cx="150" cy="150" r="${R}" stroke-width="26" fill="none"/><circle class="val" cx="150" cy="150" r="${R}" stroke-width="26" fill="none" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg><div class="num">${tsec}</div></div></div>`;
  }
  function setGauge(left) {
    const gEl = $('.gauge', center); if (!gEl) return;
    $('.val', gEl).setAttribute('stroke-dashoffset', String(C * (1 - left / tsec)));
    $('.num', gEl).textContent = Math.ceil(left);
  }
  function clearDanger() { e.classList.remove('redscreen', 'danger-bg'); $('.gauge', center)?.classList.remove('warn'); }
  function stop() { T.stop(loop); loop = null; }
  function start() {
    if (!deck.cur || exhausted) { next(); return; }
    if (phase === 'done') { next(); return; }
    if (phase !== 'ready' || !guard('g06start', 400)) return;
    phase = 'running'; lastSec = null; Sound.play('go'); endAt = Date.now() + tsec * 1000;
    $('.five-ready', center).textContent = '말해요!';
    loop = T.interval(() => {
      const left = Math.max(0, (endAt - Date.now()) / 1000); setGauge(left);
      const sec = Math.ceil(left), warnFrom = tsec <= 5 ? 3 : 5;
      if (sec <= warnFrom && sec > 0 && sec !== lastSec) { lastSec = sec; Sound.play('warn'); e.classList.add('redscreen', 'danger-bg'); $('.gauge', center)?.classList.add('warn'); }
      if (left <= 0) { stop(); phase = 'done'; clearDanger(); Sound.play('timeup'); fx('time'); $('.five-ready', center).textContent = '시간 종료! 성공(O) / 실패(X) 판정 후 → 다음'; }
    }, 50);
  }
  function judge(ok) {
    if (!deck.cur || exhausted || phase === 'ready' || phase === 'idle') { if (phase === 'ready') toast('먼저 Space로 타이머를 시작하세요'); return; }
    const key = `g06:${nonce}:${deck.idx}`;
    if (awarded.has(key + ':j')) { toast('이미 판정한 문제예요'); return; }
    awarded.add(key + ':j'); stop(); phase = 'done'; clearDanger();
    if (ok) { awardOnce(key, S.currentTeam, 1, 'g06', deck.cur.w); fx('ok'); Sound.play('correct'); }
    else { fx('no'); Sound.play('wrong'); }
    const r = $('.five-ready', center); if (r) r.textContent = ok ? '성공! → 다음 문제' : '실패! → 다음 문제';
  }
  function next() {
    if (!guard('g06next', 200)) return;
    stop(); clearDanger();
    const it = deck.next(); exhausted = !it; phase = it ? 'ready' : 'idle'; Sound.play(it ? 'next' : 'pass'); render();
  }
  function prev() { if (!deck.prev()) { toast('첫 번째 문제예요'); return; } stop(); clearDanger(); exhausted = false; phase = 'ready'; Sound.play('next'); render(); }
  return {
    el: e, mount: render, cleanup: () => { stop(); },
    onSeg: (seg, v) => { if (seg === 'time') { if (phase === 'running') { toast('진행 중에는 바꿀 수 없어요'); setSeg(e, 'time', tsec); return; } tsec = +v; S.settings.times.g06 = tsec; save(); render(); } },
    onField: (f, v) => { if (f === 'cat') { cat = v; deck.hist = deck.hist.slice(0, deck.idx + 1); exhausted = false; stats(); toast(`카테고리: ${v}`); } document.activeElement.blur(); },
    act: { back: backAct, start, next, ok: () => judge(true), fail: () => judge(false), manage: () => openSettings('data', 'fiveSeconds') },
    keys: { space: start, right: next, left: prev, o: () => judge(true), x: () => judge(false), enter: start },
    hints: () => [['Space', '시작/다음'], ['→', '다음 문제'], ['←', '이전'], ['O', '성공 +1'], ['X', '실패'], ['1~' + S.teamCount, '팀'], ...commonHints]
  };
}

/* =========================================================
 * 시상식
 * ========================================================= */
function Fireworks(canvas) {
  const ctx = canvas.getContext('2d'); canvas.width = 1920; canvas.height = 1080;
  const P = [], colors = ['#FFD43B', '#FF477E', '#4263FF', '#35E0B0', '#FFFFFF', '#9B5CFF', '#FF8A3D'];
  const burst = (x, y) => { const c = colors[Math.random() * colors.length | 0]; for (let i = 0; i < 95; i++) { const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 9; P.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 60 + Math.random() * 45, c: Math.random() < 0.3 ? colors[Math.random() * colors.length | 0] : c, r: 2 + Math.random() * 3 }); } };
  let t = 0;
  const frame = () => {
    t++; ctx.clearRect(0, 0, 1920, 1080);
    if (t < 360 && t % 20 === 0) burst(200 + Math.random() * 1520, 120 + Math.random() * 450);
    if (t < 450) for (let i = 0; i < 4; i++) P.push({ x: Math.random() * 1920, y: -20, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 3, life: 500, c: colors[Math.random() * colors.length | 0], conf: true, rot: Math.random() * 6 });
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; p.x += p.vx; p.y += p.vy;
      if (p.conf) { p.rot += 0.12; } else { p.vx *= 0.97; p.vy = p.vy * 0.97 + 0.12; }
      if (--p.life <= 0 || p.y > 1120) { P.splice(i, 1); continue; }
      ctx.fillStyle = p.c;
      if (p.conf) { ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-7, -3.5, 14, 7); ctx.restore(); }
      else { ctx.globalAlpha = Math.min(1, p.life / 40); ctx.globalCompositeOperation = 'lighter'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (t < 800 || P.length) T.raf(frame);
  };
  burst(960, 320); burst(600, 260); burst(1320, 260); T.raf(frame);
}
function Awards() {
  const teams = activeTeams().map(t => ({ ...t, score: scoreOf(t.id) })).sort((a, b) => b.score - a.score);
  const groups = [];
  teams.forEach((t, i) => { if (i === 0 || t.score !== teams[i - 1].score) groups.push({ rank: i + 1, teams: [t], score: t.score }); else groups[groups.length - 1].teams.push(t); });
  const H = [430, 330, 260, 200, 160, 130];
  groups.forEach((gr, i) => { gr.h = H[Math.min(i, H.length - 1)]; gr.i = i; });
  const order = []; groups.forEach((gr, i) => { if (i === 0) order.push(gr); else if (i % 2 === 1) order.unshift(gr); else order.push(gr); });
  const reveal = groups.slice().reverse(); let step = 0, busy = false;
  const e = el(`<div class="screen awards"><div class="aw-beam l"></div><div class="aw-beam r"></div>
    <div class="aw-head"><div class="gm">${esc(S.settings.title1)} · ${esc(S.settings.title2)}</div><h1>🏆 최종 결과 발표</h1></div>
    <div class="aw-status">꼴등부터 차례로 공개합니다! <b style="color:var(--yellow)">Space</b></div>
    <div class="aw-list">${order.map(gr => `<div class="aw-col mystery ${gr.i === 0 ? 'first' : ''}" data-i="${gr.i}" style="--tc:${gr.teams[0].color};width:${300 + 150 * (gr.teams.length - 1)}px">
      <div class="who">${gr.i === 0 ? '<div class="crown">👑</div>' : ''}<div class="tn">${gr.teams.map(t => `<span style="color:${gr.i === 0 ? 'var(--yellow)' : t.color}">${esc(t.name)}</span>`).join('<br>')}</div><div class="ts">${gr.score}점</div></div>
      <div class="pod" style="height:${Math.round(gr.h * 0.45)}px">?</div></div>`).join('')}</div>
    <canvas id="fw"></canvas>
    <div class="aw-foot"><button class="btn yellow" data-a="next">다음 공개 ▶ <kbd>Space</kbd></button><button class="btn pink" data-a="score">점수판 <kbd>S</kbd></button><button class="btn ghost" data-a="back">게임 선택</button></div></div>`);
  const status = $('.aw-status', e);
  function show(gr) {
    const col = $(`.aw-col[data-i="${gr.i}"]`, e); col.classList.remove('mystery'); col.classList.add('shown');
    const pod = $('.pod', col); pod.style.height = gr.h + 'px'; pod.textContent = (gr.teams.length > 1 ? '공동 ' : '') + gr.rank + '위';
  }
  function next() {
    if (busy) return;
    if (step >= reveal.length) { toast('발표가 모두 끝났어요! 🎉'); return; }
    const gr = reveal[step++]; busy = true;
    if (gr.i === 0) {
      status.innerHTML = '두구두구두구… 대망의 <b style="color:var(--yellow)">1위</b>는?';
      Sound.play('drumroll', 2);
      T.timeout(() => { show(gr); Sound.play('fanfare'); Fireworks($('#fw', e)); status.innerHTML = `🎉 ${gr.teams.length > 1 ? '공동 우승' : '우승'}을 축하합니다! 🎉`; busy = false; }, 2100);
    } else {
      status.innerHTML = `${gr.teams.length > 1 ? '공동 ' : ''}${gr.rank}위 발표!`;
      Sound.play('drumroll', 0.9);
      T.timeout(() => { show(gr); Sound.play('reveal'); busy = false; status.innerHTML = step < reveal.length ? `다음 순위 공개 <b style="color:var(--yellow)">Space</b>` : ''; }, 1000);
    }
  }
  return { el: e, act: { next, score: openScoreboard, back: backAct }, keys: { space: next, enter: next, right: next }, hints: [['Space', '다음 공개'], ['S', '점수판'], ['ESC', '게임 선택'], ['F', '전체화면']] };
}

const SCREENS = { opening: OpeningScreen, menu: MenuScreen, g01: Game01, g02: Game02, g03: Game03, g04: Game04, g05: Game05, g06: Game06, awards: Awards };

/* =========================================================
 * 팀 설정
 * ========================================================= */
function teamEditor() {
  const box = el('<div></div>');
  function render() {
    const at = activeTeams();
    box.innerHTML = `<div class="row"><label class="lbl">팀 수 (2~6)</label><div class="stepper"><button data-t="minus">−</button><b>${S.teamCount}</b><button data-t="plus">+</button></div>
        <span class="note" style="margin-left:20px">현재 도전 팀은 각 게임 화면 상단 또는 숫자키 1~${S.teamCount}로 선택해요</span></div>
      <div class="team-edit">${at.map((t, i) => `<div class="team-card" style="--tc:${t.color}"><div class="h"><input type="color" value="${t.color}" data-color="${t.id}" title="팀 색상"><input class="inp" value="${esc(t.name)}" data-name="${t.id}" maxlength="12" aria-label="${i + 1}팀 이름"></div>
        <div class="note" style="margin-top:8px">기본 컬러 ${TEAM_COLOR_NAMES[i]} · 현재 ${scoreOf(t.id)}점</div><div class="mem">${(S.members[t.id] || []).map(n => `<span>${esc(n)}</span>`).join('') || '<span style="opacity:.45">팀원 미배정</span>'}</div></div>`).join('')}</div>
      <div class="sec">참가자 이름</div>
      <div class="note">한 줄에 한 명씩 또는 쉼표(,)로 구분해서 입력하세요. 인물 지목 게임의 기록 버튼에도 사용됩니다.</div>
      <textarea class="inp" data-t="people" rows="4" style="width:100%;margin-top:12px" placeholder="예) 김철수, 이영희, 박민수 …">${esc(S.participants.join(', '))}</textarea>
      <div class="row"><span class="note">등록된 참가자 <b style="color:var(--yellow)">${S.participants.length}명</b></span>
        <button class="btn sm yellow" data-t="assign" style="margin-left:auto">🎲 균등하게 랜덤 팀 배정</button><button class="btn sm ghost" data-t="clearAssign">배정 지우기</button></div>`;
  }
  box.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-t]'); if (!b || b.tagName === 'TEXTAREA') return;
    const t = b.dataset.t;
    if (t === 'minus' || t === 'plus') { S.teamCount = clamp(S.teamCount + (t === 'plus' ? 1 : -1), 2, 6); ensureTeam(); save(); Sound.play('click'); render(); refreshTeams(); renderHints(); }
    if (t === 'assign') {
      if (S.participants.length < S.teamCount) { toast(`참가자를 ${S.teamCount}명 이상 입력해주세요`, true); return; }
      const ppl = shuffle(S.participants), at = shuffle(activeTeams()); const m = {};
      at.forEach(x => { m[x.id] = []; }); ppl.forEach((p, i) => m[at[i % at.length].id].push(p));
      S.members = m; save(); Sound.play('coin'); render(); toast('팀 배정 완료!');
    }
    if (t === 'clearAssign') { if (await confirmBox('팀 배정을 지울까요?', '참가자 이름은 유지됩니다.', '지우기')) { S.members = {}; save(); render(); } }
  });
  box.addEventListener('input', ev => {
    const n = ev.target.dataset.name, c = ev.target.dataset.color;
    if (n) { const t = S.teams.find(x => x.id === n); t.name = ev.target.value.trim() || t.name; save(); refreshTeams(); }
    if (c) { const t = S.teams.find(x => x.id === c); t.color = ev.target.value; ev.target.closest('.team-card').style.setProperty('--tc', t.color); save(); refreshTeams(); }
  });
  box.addEventListener('change', ev => {
    if (ev.target.dataset.t === 'people') {
      const list = ev.target.value.split(/[\n,]/).map(s => s.trim()).filter(Boolean);
      S.participants = [...new Set(list)]; save(); render(); current && current.refresh && current.refresh();
    }
  });
  render();
  return box;
}
function openTeamModal() { openModal({ title: '👥 팀 설정', body: teamEditor(), onClose: () => { refreshTeams(); current && current.onTeam && current.onTeam(); current && current.refresh && current.refresh(); } }); }

/* =========================================================
 * 점수판
 * ========================================================= */
function openScoreboard() {
  if (modalStack.some(m => m.isScore)) return;
  const body = el('<div></div>');
  function rankMap() { const arr = activeTeams().map(t => ({ id: t.id, s: scoreOf(t.id) })).sort((a, b) => b.s - a.s); const r = {}; arr.forEach((x, i) => { r[x.id] = i > 0 && x.s === arr[i - 1].s ? r[arr[i - 1].id] : i + 1; }); return r; }
  function render() {
    const rk = rankMap();
    const games = ['g01', 'g02', 'g03', 'g04', 'g06', 'manual'];
    const per = (id, gk) => S.history.filter(h => h.teamId === id && h.game === gk).reduce((a, h) => a + h.delta, 0);
    const many = S.teamCount >= 5;
    body.innerHTML = `<div class="sb-grid ${many ? 'many' : ''}">${activeTeams().map(t => `<div class="sb-team" style="--tc:${t.color}"><div class="sb-rank">${rk[t.id]}위</div>
        <div class="sb-nm"><div class="sb-name">${esc(t.name)}</div><div class="sb-per">${games.map(gk => `${GAME_LABEL[gk]} <b>${per(t.id, gk) || 0}</b>`).join(' · ')}</div></div><div class="sb-score">${scoreOf(t.id)}</div>
        <div class="sb-ctrl"><button class="btn sm red" data-s="add" data-id="${t.id}" data-d="-1">−1</button><button class="btn sm green" data-s="add" data-id="${t.id}" data-d="1">+1</button><button class="btn sm green" data-s="add" data-id="${t.id}" data-d="5">+5</button>
        <input class="inp" type="number" placeholder="점수" data-set="${t.id}"><button class="btn sm ghost" data-s="set" data-id="${t.id}">입력</button></div></div>`).join('')}</div>
      <div class="sb-foot"><button class="btn sm ghost" data-s="undo">↶ 마지막 점수 변경 취소</button><button class="btn sm ghost" data-s="reset">점수 초기화</button>
        <span class="note" style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">최근: ${S.history.length ? esc(S.history.slice(-3).reverse().map(h => `${teamById(h.teamId).name} ${h.delta > 0 ? '+' : ''}${h.delta} (${GAME_LABEL[h.game] || h.game})`).join(' · ')) : '없음'}</span>
        <button class="btn sm yellow" data-s="final">🏆 최종 결과 발표</button></div>
      <div class="note" style="margin-top:10px">팀 이름 아래는 게임별 획득 점수입니다. 인물 지목 게임(05)은 팀 점수 없이 진행됩니다.</div>`;
  }
  body.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-s]'); if (!b) return;
    const s = b.dataset.s, id = b.dataset.id;
    if (s === 'add') { if (!guard('sb' + id + b.dataset.d, 150)) return; const d = +b.dataset.d; addScore(id, d, 'manual', '점수판'); Sound.play(d > 0 ? 'coin' : 'pass'); }
    if (s === 'set') { const inp = $(`[data-set="${id}"]`, body); const v = parseInt(inp.value, 10); if (isNaN(v)) { toast('숫자를 입력해주세요', true); return; } addScore(id, v - scoreOf(id), 'manual', '직접 입력'); Sound.play('coin'); }
    if (s === 'undo') { const h = S.history.pop(); if (!h) { toast('취소할 변경이 없어요'); return; } save(); refreshTeams(); toast(`취소: ${teamById(h.teamId).name} ${h.delta > 0 ? '+' : ''}${h.delta}`); }
    if (s === 'reset') { if (await confirmBox('모든 팀 점수를 초기화할까요?', '게임별 점수 기록까지 모두 지워지며 되돌릴 수 없어요.', '초기화')) { S.history = []; save(); refreshTeams(); toast('점수를 초기화했어요'); } }
    if (s === 'final') { m.close(); go('awards'); }
  });
  body.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.dataset.set) { ev.preventDefault(); $(`[data-s="set"][data-id="${ev.target.dataset.set}"]`, body).click(); } });
  render(); sbRefresh = render;
  const m = openModal({ title: '📊 점수판', body, onClose: () => { sbRefresh = null; } }); m.isScore = true;
}

/* =========================================================
 * 설정
 * ========================================================= */
function openSettings(tab = 'photo', setKey) {
  if (modalStack.some(m => m.isSettings)) return;
  const TABS = [['photo', '첫 화면'], ['team', '팀·참가자'], ['game', '게임·사운드'], ['data', '문제 데이터'], ['backup', '백업·초기화']];
  const m = openModal({ title: '⚙ 설정', tabs: true, onClose: () => { if (currentName === 'opening' || currentName === 'menu') go(currentName); else { current && current.refresh && current.refresh(); refreshTeams(); } } });
  m.isSettings = true;
  let cur = tab, dataKey = setKey || 'fourWords';
  m.tabsEl.innerHTML = TABS.map(([k, l]) => `<button data-tab="${k}">${l}</button>`).join('');
  m.tabsEl.addEventListener('click', ev => { const b = ev.target.closest('[data-tab]'); if (b) { Sound.play('click'); show(b.dataset.tab); } });
  function show(k) { cur = k; $$('[data-tab]', m.tabsEl).forEach(b => b.classList.toggle('on', b.dataset.tab === k)); m.body.innerHTML = ''; m.body.scrollTop = 0; m.body.appendChild(({ photo: tabPhoto, team: teamEditor, game: tabGame, data: () => tabData(dataKey, v => { dataKey = v; }), backup: tabBackup })[k]()); }
  show(cur);
}
function tabPhoto() {
  const p = S.settings.photo, s = S.settings;
  const box = el(`<div><div class="grid2"><div>
      <div class="preview"><img alt=""><div class="pv-grad"></div><div class="pv-t"><i class="pv1"></i><span class="pv2"></span></div></div>
      <div class="row"><button class="btn sm yellow" data-p="upload">📷 사진 업로드</button><button class="btn sm ghost" data-p="reset">원본 사진으로 초기화</button></div>
      <div class="note">JPG · JPEG · PNG · WEBP 지원. 업로드한 사진과 설정은 브라우저(IndexedDB)에 저장되어 새로고침하거나 다시 실행해도 유지됩니다. 기본 사진은 <b>assets/group-photo.jpg</b> 입니다.</div>
    </div><div>
      <div class="row"><label class="lbl">가로 위치</label><input type="range" min="0" max="100" value="${p.x}" data-r="x"></div>
      <div class="row"><label class="lbl">세로 위치</label><input type="range" min="0" max="100" value="${p.y}" data-r="y"></div>
      <div class="row"><label class="lbl">확대 비율</label><input type="range" min="100" max="250" value="${Math.round(p.zoom * 100)}" data-r="zoom"></div>
      <div class="row"><label class="lbl">밝기</label><input type="range" min="30" max="140" value="${Math.round(p.brightness * 100)}" data-r="brightness"></div>
      <div class="row"><label class="lbl">흑백 감성</label><label class="chk"><input type="checkbox" data-r="gray" ${p.gray ? 'checked' : ''}> 흑백 필터 적용</label></div>
      <div class="sec">타이틀 문구</div>
      <div class="row"><label class="lbl">윗줄 (노란색)</label><input class="inp" style="flex:1" data-tt="title1" value="${esc(s.title1)}" maxlength="20"></div>
      <div class="row"><label class="lbl">아랫줄 (흰색)</label><input class="inp" style="flex:1" data-tt="title2" value="${esc(s.title2)}" maxlength="24"></div>
    </div></div></div>`);
  const img = $('.preview img', box);
  function upd() {
    img.src = photoURL(); img.style.objectPosition = `${p.x}% ${p.y}%`; img.style.transform = `scale(${p.zoom})`;
    img.style.filter = `${p.gray ? 'grayscale(1) contrast(1.06)' : ''} brightness(${p.brightness})`;
    $('.pv1', box).textContent = s.title1; $('.pv2', box).textContent = s.title2;
  }
  img.onerror = () => { img.style.opacity = 0; box.querySelector('.preview').dataset.empty = '1'; }; img.onload = () => { img.style.opacity = 1; delete box.querySelector('.preview').dataset.empty; };
  box.addEventListener('input', ev => {
    const r = ev.target.dataset.r, tt = ev.target.dataset.tt;
    if (r) { if (r === 'gray') p.gray = ev.target.checked; else if (r === 'zoom' || r === 'brightness') p[r] = ev.target.value / 100; else p[r] = +ev.target.value; save(); upd(); }
    if (tt) { s[tt] = ev.target.value; save(); upd(); }
  });
  box.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-p]'); if (!b) return;
    if (b.dataset.p === 'upload') {
      const f = await pickFile('.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp'); if (!f) return;
      if (!/\.(jpe?g|png|webp)$/i.test(f.name) && !/image\/(jpeg|png|webp)/.test(f.type)) { toast('JPG, PNG, WEBP 사진만 사용할 수 있어요', true); return; }
      try { const url = await resizeImage(f, 2560); const ok = await PhotoDB.set('photo', url); customPhoto = url; upd(); toast(ok ? '사진을 저장했어요' : '사진을 적용했지만 저장에 실패했어요', !ok); }
      catch (e) { toast('사진을 읽을 수 없어요', true); }
    }
    if (b.dataset.p === 'reset') {
      if (!(await confirmBox('원본 사진으로 초기화할까요?', '업로드한 사진과 위치·확대·밝기 설정이 기본값으로 돌아갑니다.', '초기화'))) return;
      await PhotoDB.del('photo'); customPhoto = null; Object.assign(p, defaultState().settings.photo); save();
      $$('[data-r]', box).forEach(i => { const k = i.dataset.r; if (k === 'gray') i.checked = p.gray; else i.value = (k === 'zoom' || k === 'brightness') ? Math.round(p[k] * 100) : p[k]; });
      upd(); toast('원본 사진으로 되돌렸어요');
    }
  });
  upd();
  return box;
}
function resizeImage(file, max) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => { const im = new Image(); im.onload = () => { const sc = Math.min(1, max / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.9)); }; im.onerror = rej; im.src = r.result; };
    r.onerror = rej; r.readAsDataURL(file);
  });
}
function tabGame() {
  const t = S.settings.times, s = S.settings;
  const box = el(`<div>
    <div class="sec">게임별 기본 제한시간</div>
    <div class="row"><label class="lbl">01 네 글자</label><select class="sel" data-tm="g01">${opts([[0, '제한 없음'], [5, '5초'], [10, '10초'], [15, '15초'], [20, '20초'], [30, '30초']], t.g01)}</select>
      <label class="lbl" style="margin-left:30px">01 기본 모드</label><select class="sel" data-mode>${opts([['A', 'A · 전체 단어'], ['B', 'B · 이어 말하기']], s.g01mode)}</select></div>
    <div class="row"><label class="lbl">02 몸으로 말해요</label><input class="inp" type="number" min="5" max="900" value="${t.g02}" data-tm="g02" style="width:160px"> <span class="note">초 (30 / 60 / 90 / 120 또는 직접 입력)</span></div>
    <div class="row"><label class="lbl">03 초성 퀴즈</label><select class="sel" data-tm="g03">${opts([[0, '제한 없음'], [10, '10초'], [20, '20초'], [30, '30초'], [60, '60초']], t.g03)}</select></div>
    <div class="row"><label class="lbl">04 노래</label><select class="sel" data-tm="g04">${opts([[0, '제한 없음'], [10, '10초'], [20, '20초'], [30, '30초'], [60, '60초']], t.g04)}</select></div>
    <div class="row"><label class="lbl">06 5초 안에</label><select class="sel" data-tm="g06">${opts([[5, '5초'], [7, '7초'], [10, '10초'], [15, '15초']], t.g06)}</select></div>
    <div class="sec">사운드</div>
    <div class="row"><label class="lbl">효과음 볼륨</label><input type="range" min="0" max="100" value="${Math.round(s.volume * 100)}" data-vol><b class="vv" style="width:80px">${Math.round(s.volume * 100)}%</b>
      <label class="chk"><input type="checkbox" data-mute ${s.muted ? 'checked' : ''}> 음소거</label><button class="btn sm ghost" data-test>🔊 테스트</button></div>
    <div class="note">효과음은 Web Audio API로 실시간 생성되어 외부 파일·인터넷 없이 작동합니다. 단축키 M으로도 켜고 끌 수 있어요.</div></div>`);
  box.addEventListener('change', ev => {
    const k = ev.target.dataset.tm;
    if (k) { t[k] = k === 'g02' ? clamp(parseInt(ev.target.value, 10) || 60, 5, 900) : +ev.target.value; save(); toast('저장했어요'); }
    if (ev.target.hasAttribute('data-mode')) { s.g01mode = ev.target.value; save(); }
    if (ev.target.hasAttribute('data-mute')) { s.muted = ev.target.checked; save(); Sound.apply(); }
  });
  box.addEventListener('input', ev => { if (ev.target.hasAttribute('data-vol')) { s.volume = ev.target.value / 100; $('.vv', box).textContent = ev.target.value + '%'; save(); Sound.apply(); } });
  box.addEventListener('click', ev => { if (ev.target.closest('[data-test]')) { Sound.unlock(); Sound.play('correct'); } });
  return box;
}
function tabData(key, setKey) {
  const box = el('<div></div>'); let q = '';
  function form(set) {
    const catSel = `<select class="sel" data-in="cat" style="height:64px">${opts(set.cats, set.def)}</select>`;
    if (set.kind === 'music') return `<div class="row"><input class="inp" data-in="title" placeholder="노래 제목" style="flex:1"><input class="inp" data-in="artist" placeholder="가수" style="width:260px">
      <select class="sel" data-in="decade" style="height:64px">${opts(MUSIC_CATS.slice(0, 4), '2000년대')}</select>
      ${['아이돌', '발라드', '노래방'].map(t => `<label class="chk"><input type="checkbox" data-tag="${t}">${t}</label>`).join('')}<button class="btn sm yellow" data-d="add">추가</button></div>`;
    if (set.kind === 'lyrics') return `<div class="row"><textarea class="inp" data-in="front" rows="2" placeholder="앞부분 가사 (화면에 보여줄 부분)" style="flex:1"></textarea><textarea class="inp" data-in="answer" rows="2" placeholder="이어지는 가사 (정답)" style="flex:1"></textarea></div>
      <div class="row"><input class="inp" data-in="title" placeholder="노래 제목 (힌트)" style="flex:1"><input class="inp" data-in="artist" placeholder="가수 (힌트)" style="width:260px"><select class="sel" data-in="category" style="height:64px">${opts(set.cats, set.def)}</select><button class="btn sm yellow" data-d="add">추가</button></div>`;
    return `<div class="row"><input class="inp" data-in="w" placeholder="${key === 'fourWords' ? '한글 4글자 단어 (예: 군고구마)' : '새 문제 입력'}" style="flex:1" maxlength="${key === 'fourWords' ? 8 : 80}">${catSel}<button class="btn sm yellow" data-d="add">추가</button></div>`;
  }
  function render() {
    const set = SETS[key], items = getItems(key), b = getBuiltin(key);
    const custom = (S.custom[key] || []).length, hidden = (S.removed[key] || []).length;
    const used = set.usedKeys.reduce((a, k) => a + (S.used[k] || []).length, 0);
    const rp = REPORT[key];
    const ql = q.trim().toLowerCase();
    const shown = items.filter(it => !ql || (itemText(key, it) + ' ' + itemCat(key, it)).toLowerCase().includes(ql)).sort((a, c) => (a.builtin === c.builtin ? 0 : a.builtin ? 1 : -1));
    box.innerHTML = `<div class="row"><select class="sel" data-ds style="height:68px">${opts(Object.entries(SETS).map(([k, s]) => [k, `${s.game} · ${s.label}`]), key)}</select>
        <span class="pill">사용 가능 <b>${items.length.toLocaleString()}</b></span><span class="note">기본 ${b.length.toLocaleString()} · 직접 추가 ${custom} · 숨긴 기본 ${hidden} · 이미 사용 ${used}</span></div>
      ${key === 'fourWords' ? `<div class="note">✅ 4음절 검증: 원본 ${rp.raw.toLocaleString()}개 중 통과 ${rp.count.toLocaleString()}개 · 4글자 아님 제외 ${rp.bad}개 · 중복 제거 ${rp.dup}개 (앱 실행 시 자동 검증)</div>` : `<div class="note">중복 검증: 원본 ${rp.raw}개 · 중복 제거 ${rp.dup}개 · 형식 오류 ${rp.bad}개</div>`}
      ${key === 'lyrics' ? `<div class="note" style="color:var(--mint)">저작권 보호를 위해 가사는 기본 포함하지 않습니다. 직접 보유한 가사만 입력해주세요. CSV 열 순서: 앞부분 가사, 다음 가사, 제목, 가수, 카테고리</div>` : ''}
      <div class="sec">문제 추가</div>${form(set)}
      <div class="row"><button class="btn sm blue" data-d="import">📥 CSV·JSON 가져오기</button><button class="btn sm ghost" data-d="csv">CSV 내보내기</button><button class="btn sm ghost" data-d="json">JSON 내보내기</button>
        <button class="btn sm ghost" data-d="resetUsed">사용 기록 초기화</button>${hidden ? `<button class="btn sm ghost" data-d="restore">숨긴 기본 문제 ${hidden}개 복원</button>` : ''}</div>
      <div class="note">CSV 형식: ${FIELDS[set.kind].map(f => f[1]).join(', ')} (첫 줄 머리글 선택). JSON: 문자열 배열 또는 같은 키를 가진 객체 배열.</div>
      <div class="sec">문제 목록</div>
      <div class="row"><input class="inp" data-q placeholder="🔍 검색" value="${esc(q)}" style="flex:1"><span class="note">${shown.length.toLocaleString()}개 ${shown.length > 300 ? '(상위 300개 표시)' : ''}</span></div>
      <div class="list">${shown.slice(0, 300).map(it => `<div class="list-item"><span class="tag" style="background:${it.builtin ? 'rgba(255,255,255,.12)' : 'var(--blue)'}">${it.builtin ? '기본' : '추가'}</span><span class="t">${esc(itemText(key, it))}</span><span class="c">${esc(itemCat(key, it))}</span><button data-del="${esc(it.id)}">삭제</button></div>`).join('') || '<div class="note">항목이 없어요</div>'}</div>`;
  }
  box.addEventListener('change', ev => { if (ev.target.hasAttribute('data-ds')) { key = ev.target.value; setKey(key); q = ''; render(); } });
  box.addEventListener('input', ev => { if (ev.target.hasAttribute('data-q')) { q = ev.target.value; const pos = ev.target.selectionStart; render(); const i = $('[data-q]', box); i.focus(); i.setSelectionRange(pos, pos); } });
  box.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.dataset.in && ev.target.tagName === 'INPUT') { ev.preventDefault(); $('[data-d="add"]', box).click(); } });
  box.addEventListener('click', async ev => {
    const del = ev.target.closest('[data-del]');
    if (del) {
      const it = getItems(key).find(i => i.id === del.dataset.del); if (!it) return;
      if (await confirmBox('이 문제를 삭제할까요?', itemText(key, it) + (it.builtin ? '  (기본 문제는 숨김 처리되며 나중에 복원할 수 있어요)' : ''), '삭제')) { deleteItem(key, it); render(); toast('삭제했어요'); }
      return;
    }
    const b = ev.target.closest('[data-d]'); if (!b) return;
    const d = b.dataset.d;
    if (d === 'add') {
      const raw = {}; $$('[data-in]', box).forEach(i => { raw[i.dataset.in] = i.value; });
      raw.tags = $$('[data-tag]:checked', box).map(i => i.dataset.tag);
      const err = addCustom(key, raw);
      if (err) { toast(err, true); Sound.play('wrong'); return; }
      Sound.play('coin'); toast('추가했어요'); render(); $('[data-in]', box)?.focus();
    }
    if (d === 'csv' || d === 'json') exportSet(key, d);
    if (d === 'import') {
      const f = await pickFile('.csv,.json,text/csv,application/json'); if (!f) return;
      try {
        const text = await readText(f); const recs = recordsFromText(key, text, /\.json$/i.test(f.name) || /^\s*[[{]/.test(text));
        let ok = 0, bad = 0; for (const r of recs) { if (addCustom(key, r)) bad++; else ok++; }
        render(); toast(`가져오기 완료: ${ok}개 추가${bad ? `, ${bad}개 제외(중복·형식 오류)` : ''}`);
      } catch (e) { toast('파일을 읽을 수 없어요. 형식을 확인해주세요', true); }
    }
    if (d === 'resetUsed') { if (await confirmBox('사용 기록을 초기화할까요?', '이미 나온 문제가 다시 나올 수 있게 됩니다.', '초기화')) { SETS[key].usedKeys.forEach(k => { S.used[k] = []; }); save(); render(); toast('사용 기록을 초기화했어요'); } }
    if (d === 'restore') { if (await confirmBox('숨긴 기본 문제를 복원할까요?', '', '복원', false)) { S.removed[key] = []; invalidate(key); save(); render(); } }
  });
  render();
  return box;
}
function tabBackup() {
  const box = el(`<div>
    <div class="sec">백업 및 복원</div>
    <div class="note">팀 정보, 점수, 설정, 직접 등록한 문제, 사용한 문제 기록, 지목 기록, 첫 화면 사진까지 하나의 JSON 파일로 저장합니다.</div>
    <div class="row"><button class="btn sm yellow" data-b="backup">💾 전체 백업 다운로드</button><button class="btn sm blue" data-b="restore">📂 백업 파일로 복원</button></div>
    <div class="sec">초기화</div>
    <div class="row"><button class="btn sm ghost" data-b="score">점수 초기화</button><button class="btn sm ghost" data-b="used">사용한 문제 기록 전체 초기화</button><button class="btn sm ghost" data-b="picks">지목 기록 초기화</button></div>
    <div class="row"><button class="btn sm red" data-b="all">⚠ 전체 설정 초기화 (공장 초기화)</button></div>
    <div class="note">전체 설정 초기화는 사진, 팀, 점수, 직접 추가한 문제를 모두 지우고 처음 상태로 되돌립니다. 필요하면 먼저 백업하세요.</div></div>`);
  box.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-b]'); if (!b) return;
    const k = b.dataset.b;
    if (k === 'backup') {
      const photo = await PhotoDB.get('photo');
      const d = new Date(), stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
      download(`GM27_백업_${stamp}.json`, JSON.stringify({ app: 'GM27-PARTY', version: 1, exportedAt: d.toISOString(), state: S, photo: photo || null }));
      toast('백업 파일을 저장했어요');
    }
    if (k === 'restore') {
      const f = await pickFile('.json,application/json'); if (!f) return;
      try {
        const data = JSON.parse(await readText(f));
        if (data.app !== 'GM27-PARTY' || !data.state) { toast('GM27 백업 파일이 아니에요', true); return; }
        if (!(await confirmBox('백업으로 복원할까요?', '현재 데이터가 백업 파일 내용으로 바뀝니다.', '복원'))) return;
        S = deepMerge(defaultState(), data.state); save(true);
        if (data.photo) await PhotoDB.set('photo', data.photo); else await PhotoDB.del('photo');
        toast('복원 완료! 다시 불러옵니다'); setTimeout(() => location.reload(), 700);
      } catch (e) { toast('백업 파일을 읽을 수 없어요', true); }
    }
    if (k === 'score' && await confirmBox('점수를 초기화할까요?', '모든 팀 점수와 게임별 점수 기록이 지워집니다.', '초기화')) { S.history = []; save(); refreshTeams(); toast('점수를 초기화했어요'); }
    if (k === 'used' && await confirmBox('사용한 문제 기록을 모두 초기화할까요?', '모든 게임에서 이미 나온 문제가 다시 나올 수 있게 됩니다.', '초기화')) { S.used = {}; save(); toast('초기화했어요'); }
    if (k === 'picks' && await confirmBox('지목 기록을 초기화할까요?', '', '초기화')) { S.picks = {}; S.pickLog = []; save(); toast('초기화했어요'); }
    if (k === 'all' && await confirmBox('정말 전체 설정을 초기화할까요?', '사진·팀·점수·직접 추가한 문제가 모두 삭제되며 되돌릴 수 없어요.', '전체 초기화')) {
      try { localStorage.removeItem(KEY); } catch (e) {}
      await PhotoDB.del('photo'); S = defaultState(); save(true); location.reload();
    }
  });
  return box;
}

/* =========================================================
 * 전체화면 / 키보드
 * ========================================================= */
const isFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
let selfFs = false;
function toggleFs() {
  selfFs = true; setTimeout(() => { selfFs = false; }, 800);
  const d = document.documentElement;
  if (isFs()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  else { const r = d.requestFullscreen || d.webkitRequestFullscreen; if (r) { const p = r.call(d); if (p && p.catch) p.catch(() => toast('전체화면을 사용할 수 없어요', true)); } }
}
function toggleMute() { S.settings.muted = !S.settings.muted; save(); Sound.apply(); if (!S.settings.muted) Sound.play('click'); toast(S.settings.muted ? '🔇 사운드 OFF' : '🔊 사운드 ON'); }
function escape() {
  const m = topModal(); if (m) { m.close(); return; }
  if (isFs()) { selfFs = true; setTimeout(() => { selfFs = false; }, 800); (document.exitFullscreen || document.webkitExitFullscreen).call(document); }
  if (currentName !== 'menu' && currentName !== 'opening') { Sound.play('click'); go('menu'); }
}
document.addEventListener('fullscreenchange', () => {
  /* 전체화면 중 ESC는 브라우저가 먼저 처리하므로 keydown이 오지 않을 수 있다 → 같은 동작 수행 */
  if (!isFs() && !selfFs) { const m = topModal(); if (m) m.close(); else if (currentName !== 'menu' && currentName !== 'opening') go('menu'); }
});
const CODE = { Space: 'space', Enter: 'enter', NumpadEnter: 'enter', ArrowLeft: 'left', ArrowRight: 'right', KeyO: 'o', KeyX: 'x', KeyP: 'p', Escape: 'esc', KeyF: 'f', KeyM: 'm', KeyS: 's', KeyH: 'h', KeyG: 'g' };
for (let i = 1; i <= 6; i++) { CODE['Digit' + i] = String(i); CODE['Numpad' + i] = String(i); }
const isTyping = t => t && (t.tagName === 'INPUT' && !['checkbox', 'range', 'color', 'button'].includes(t.type) || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
document.addEventListener('keydown', e => {
  Sound.unlock();
  const k = CODE[e.code]; if (!k) return;
  if (isTyping(e.target)) { if (k === 'esc') { e.target.blur(); e.preventDefault(); } return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  e.preventDefault();
  if (e.repeat && !['left', 'right'].includes(k)) return;
  const m = topModal();
  if (m) {
    if (m.isConfirm) { if (k === 'enter') m.ok(); if (k === 'esc') m.close(); return; }
    if (k === 'esc') m.close(); else if (k === 's' && m.isScore) m.close(); else if (k === 'f') toggleFs(); else if (k === 'm') toggleMute();
    return;
  }
  if (cdActive && !['f', 'm'].includes(k)) return;
  if (transitioning) return;
  if (k === 'f') return toggleFs();
  if (k === 'm') return toggleMute();
  if (k === 's') { Sound.play('click'); return openScoreboard(); }
  if (k === 'esc') return escape();
  if (/^[1-6]$/.test(k) && currentName.startsWith('g')) { const t = activeTeams()[+k - 1]; if (t) setTeam(t.id); return; }
  const fn = current && current.keys && current.keys[k]; if (fn) fn();
});
document.addEventListener('pointerdown', () => Sound.unlock(), { capture: true });
document.addEventListener('click', e => { if (e.target.closest('.btn,.card,.hud-btn,.g-back')) Sound.unlock(); }, { capture: true });
/* 버튼 클릭 후 포커스가 남아 Space/Enter가 버튼을 다시 누르는 것을 방지 */
document.addEventListener('mouseup', e => { const b = e.target.closest('button'); if (b) setTimeout(() => b.blur(), 0); });

/* HUD */
$('#hudFs').onclick = () => { Sound.play('click'); toggleFs(); };
$('#hudSound').onclick = () => toggleMute();
$('#hudSettings').onclick = () => { Sound.play('click'); openSettings(); };

/* 1920×1080 무대를 화면 크기에 맞춰 축소/확대 (스크롤 없음) */
function fit() { const s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080); $('#stage').style.transform = `translate(-50%,-50%) scale(${s})`; }
window.addEventListener('resize', fit); fit();

/* 시작 */
async function boot() {
  Sound.apply();
  ['fourWords', 'charades', 'consonant', 'music', 'lyrics', 'friends', 'fiveSeconds'].forEach(getItems);
  console.info('[GM27] 데이터 검증', JSON.stringify(REPORT));
  try { const p = await PhotoDB.get('photo'); if (p) customPhoto = p; } catch (e) {}
  go('opening');
}
window.GM27 = { get state() { return S; }, REPORT, getItems, toChosung, go };
boot();
})();
