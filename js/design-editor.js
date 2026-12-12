/* =========================================================
 * GM27 디자인 편집기 — D 키
 * - 첫 화면 위에 편집 패널을 띄우고 모든 변경을 실시간 미리보기로 반영
 * - 사진/제목/버튼을 화면에서 직접 드래그
 * - [저장하기] 로컬 저장 + (배포 사이트) 관리자 비밀번호로 클라우드 저장
 * - [취소] 편집 전 상태로 복원, [기본값 복원] 기본 디자인으로
 * - 패널을 닫으면 편집용 UI는 DOM에서 완전히 제거된다
 * ========================================================= */
(() => {
  'use strict';
  const S = () => window.GM27DesignStore;
  const ui = () => (window.GM27 && window.GM27.ui) || {};
  const clone = o => JSON.parse(JSON.stringify(o));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PW_KEY = 'gm27-admin-pw';

  let panel = null, guide = null, opening = null, draft = null, draftPhoto, dirty = false, dragOff = null;

  const get = (o, p) => p.split('.').reduce((a, k) => a[k], o);
  const set = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; };

  function preview() { dirty = true; S().preview(draft, draftPhoto); }

  /* ---------- 컨트롤 ---------- */
  const range = (label, path, min, max, step, fmt = v => v) => `<div class="de-row"><label>${label}</label><input type="range" min="${min}" max="${max}" step="${step}" data-p="${path}" data-t="num"><span class="val" data-v="${path}" data-fmt="${fmt.name || ''}"></span></div>`;
  const color = (label, path) => `<div class="de-row"><label>${label}</label><input type="color" data-p="${path}" data-t="str"><input type="text" data-p="${path}" data-t="str" maxlength="7" style="max-width:130px"></div>`;
  const text = (label, path, max = 30) => `<div class="de-row"><label>${label}</label><input type="text" data-p="${path}" data-t="str" maxlength="${max}"></div>`;
  const select = (label, path, opts) => `<div class="de-row"><label>${label}</label><select data-p="${path}" data-t="str">${opts.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select></div>`;
  const toggle = (label, path, on, off) => `<div class="de-row"><label>${label}</label><div class="de-tog" data-tog="${path}"><button data-val="1">${on}</button><button data-val="0">${off}</button></div></div>`;
  const FMT = { pct: v => (+v).toFixed(1) + '%', px: v => Math.round(v) + 'px', x: v => Math.round(v * 100) + '%', em: v => (+v).toFixed(2) };

  function build() {
    const fonts = Object.entries(S().FONTS).map(([k, f]) => [k, f.label]);
    panel = document.createElement('div');
    panel.id = 'design-editor';
    panel.innerHTML = `
      <div class="de-head"><h2>🎨 디자인 편집</h2>
        <button class="de-ic" data-a="side" title="패널 위치 바꾸기">⇄</button>
        <button class="de-ic" data-a="collapse" title="패널 접기/펴기 (미리보기 넓게)">◧</button>
        <button class="de-ic" data-a="replay" title="오프닝 애니메이션 다시 보기">▶</button></div>
      <div class="de-status"></div>
      <div class="de-body">
        <div class="de-note">사진·제목·버튼은 화면에서 직접 끌어서 옮길 수 있어요. 노란 점선은 사진 60% / 제목 40% 기준선입니다.</div>

        <div class="de-sec">배경 사진</div>
        <div class="de-row"><button class="de-btn y" data-a="upload">📷 사진 업로드·교체</button><button class="de-btn" data-a="defaultPhoto">기본 단체사진</button></div>
        <div class="de-note photo-name"></div>
        ${range('확대·축소', 'photo.zoom', 0.6, 3, 0.01, FMT.x)}
        ${range('가로 위치', 'photo.ox', -60, 60, 0.1, FMT.pct)}
        ${range('세로 위치', 'photo.oy', -60, 60, 0.1, FMT.pct)}
        ${range('밝기', 'photo.brightness', 0.3, 1.6, 0.01, FMT.x)}
        ${toggle('색감', 'photo.gray', '흑백', '컬러')}
        ${color('빈 곳 채움색', 'photo.bg')}

        <div class="de-sec">그라데이션</div>
        ${range('농도', 'grad.opacity', 0, 1, 0.01, FMT.x)}
        ${range('높이', 'grad.height', 10, 100, 1, v => Math.round(v) + '%')}

        <div class="de-sec">메인 타이틀</div>
        ${text('문구', 'title.text1', 24)}
        ${select('폰트', 'title.font1', fonts)}
        ${range('크기', 'title.size1', 60, 300, 1, FMT.px)}
        ${color('색상', 'title.color1')}

        <div class="de-sec">서브 타이틀</div>
        ${text('문구', 'title.text2', 30)}
        ${select('폰트', 'title.font2', fonts)}
        ${range('크기', 'title.size2', 24, 120, 1, FMT.px)}
        ${range('자간', 'title.spacing2', -0.05, 0.5, 0.01, FMT.em)}
        ${color('색상', 'title.color2')}

        <div class="de-sec">타이틀 위치</div>
        ${range('가로', 'title.x', 5, 95, 0.1, FMT.pct)}
        ${range('세로', 'title.y', 5, 98, 0.1, FMT.pct)}

        <div class="de-sec">시작하기 버튼</div>
        ${text('문구', 'button.text', 16)}
        ${color('배경색', 'button.bg')}
        ${color('글자색', 'button.color')}
        ${range('너비', 'button.w', 160, 700, 1, FMT.px)}
        ${range('높이', 'button.h', 50, 160, 1, FMT.px)}
        ${range('가로 위치', 'button.x', 5, 95, 0.1, FMT.pct)}
        ${range('세로 위치', 'button.y', 5, 98, 0.1, FMT.pct)}

        <div class="de-sec">애니메이션</div>
        ${toggle('오프닝 효과', 'anim', 'ON', 'OFF')}
        <div class="de-note">ON: 사진 서서히 등장 → 0.8초 타이틀 → 1.3초 서브 타이틀 → 1.8초 버튼, 사진 20초간 3% 확대</div>

        <div class="de-sec">클라우드 저장 (관리자)</div>
        <div class="de-row"><label>관리자 비밀번호</label><input type="password" data-a-pw autocomplete="off" placeholder="저장할 때 필요"></div>
        <div class="de-note">배포 사이트에서 저장하면 다른 컴퓨터에서도 같은 디자인이 열립니다. 관리자 비밀번호가 없으면 이 브라우저에만 저장돼요.</div>
      </div>
      <div class="de-foot"><button class="de-save" data-a="save">저장하기</button><button class="de-cancel" data-a="cancel">취소</button><button class="de-reset" data-a="reset">기본값 복원</button></div>`;
    panel.querySelector('[data-a-pw]').value = sessionStorage.getItem(PW_KEY) || '';
    panel.addEventListener('input', onInput);
    panel.addEventListener('change', onInput);
    panel.addEventListener('click', onClick);
    panel.addEventListener('keydown', e => e.stopPropagation());
    return panel;
  }
  function sync() {
    if (!panel) return;
    panel.querySelectorAll('[data-p]').forEach(i => {
      if (document.activeElement === i && i.type === 'text') return;
      const v = get(draft, i.dataset.p); i.value = v;
    });
    panel.querySelectorAll('[data-v]').forEach(s => {
      const p = s.dataset.v, v = get(draft, p), inp = panel.querySelector(`input[type=range][data-p="${p}"]`);
      const f = { 'photo.zoom': FMT.x, 'photo.brightness': FMT.x, 'grad.opacity': FMT.x, 'title.spacing2': FMT.em }[p] || (/size|\.w$|\.h$/.test(p) ? FMT.px : p === 'grad.height' ? (x => Math.round(x) + '%') : FMT.pct);
      s.textContent = f(v); if (inp) inp.value = v;
    });
    panel.querySelectorAll('[data-tog]').forEach(t => { const v = !!get(draft, t.dataset.tog); t.querySelectorAll('button').forEach(b => b.classList.toggle('on', (b.dataset.val === '1') === v)); });
    panel.querySelector('.photo-name').textContent = (draftPhoto !== undefined ? draftPhoto : S().hasCustomPhoto()) ? '업로드한 사진 사용 중' : '기본 단체사진 (assets/group-photo.jpg) 사용 중';
    status();
  }
  function status(msg) {
    const st = S(), el = panel && panel.querySelector('.de-status'); if (!el) return;
    if (msg) { el.innerHTML = msg; return; }
    const c = st.cloud;
    el.innerHTML = !st.isWeb() ? '💻 로컬 실행 중 — 저장하면 <b>이 브라우저</b>에만 보관돼요.'
      : !c.checked ? '☁ 클라우드 확인 중…'
      : c.available ? `☁ 클라우드 연결됨 · ${c.updatedAt ? '마지막 저장 <b>' + new Date(c.updatedAt).toLocaleString('ko-KR') + '</b>' : '아직 저장된 디자인 없음'}`
      : '⚠ 클라우드에 연결할 수 없어요 — 이 브라우저에만 저장됩니다.';
  }
  function onInput(e) {
    const i = e.target;
    if (i.hasAttribute('data-a-pw')) return;
    const p = i.dataset.p; if (!p) return;
    let v = i.value;
    if (i.dataset.t === 'num') v = parseFloat(v);
    if (i.type === 'text' && /color|\.bg$/.test(p)) { if (!/^#[0-9a-f]{6}$/i.test(v)) return; }
    set(draft, p, v); preview(); sync();
  }
  async function onClick(e) {
    const tg = e.target.closest('[data-tog] button');
    if (tg) { set(draft, tg.parentElement.dataset.tog, tg.dataset.val === '1'); preview(); sync(); return; }
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'side') panel.classList.toggle('left');
    if (a === 'collapse') panel.classList.toggle('collapsed');
    if (a === 'replay') opening && opening.replay();
    if (a === 'upload') upload();
    if (a === 'defaultPhoto') { draftPhoto = null; draft.photo.ox = 0; draft.photo.oy = S().DEFAULTS.photo.oy; draft.photo.zoom = 1; preview(); sync(); }
    if (a === 'save') save();
    if (a === 'cancel') close(false);
    if (a === 'reset') {
      if (ui().confirm && !(await ui().confirm('기본 디자인으로 되돌릴까요?', '지금 편집 중인 값이 기본값으로 바뀝니다. 저장하기를 눌러야 반영돼요.', '기본값 복원'))) return;
      draft = S().defaults(); draftPhoto = null; preview(); sync();
    }
  }
  function upload() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';
    inp.onchange = () => {
      const f = inp.files[0]; if (!f) return;
      if (!/\.(jpe?g|png|webp)$/i.test(f.name) && !/image\/(jpeg|png|webp)/.test(f.type)) { ui().toast && ui().toast('JPG, PNG, WEBP 사진만 사용할 수 있어요', true); return; }
      const fr = new FileReader();
      fr.onload = () => {
        const im = new Image();
        im.onload = () => {
          const sc = Math.min(1, 2560 / Math.max(im.width, im.height)); const c = document.createElement('canvas');
          c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          draftPhoto = c.toDataURL('image/jpeg', 0.9); draft.photo.ox = 0; draft.photo.oy = 0; draft.photo.zoom = 1;
          preview(); sync(); ui().toast && ui().toast('사진을 불러왔어요. 저장하기를 눌러야 적용돼요');
        };
        im.onerror = () => ui().toast && ui().toast('사진을 읽을 수 없어요', true);
        im.src = fr.result;
      };
      fr.readAsDataURL(f);
    };
    inp.click();
  }
  async function save() {
    const st = S();
    st.preview(draft, draftPhoto);
    await st.saveLocal();
    let msg = '이 브라우저에 저장했어요';
    if (st.isWeb()) {
      const pw = panel.querySelector('[data-a-pw]').value.trim();
      if (pw) {
        status('☁ 클라우드에 저장 중…');
        const r = await st.saveCloud(pw);
        if (r.ok) { sessionStorage.setItem(PW_KEY, pw); msg = '저장 완료! 다른 컴퓨터에서도 같은 디자인이 열려요'; }
        else if (r.reason === 'auth') { status('⚠ 관리자 비밀번호가 맞지 않아요. 이 브라우저에만 저장됐어요.'); ui().toast && ui().toast('관리자 비밀번호가 맞지 않아 클라우드에는 저장하지 못했어요', true); dirty = false; return; }
        else { status('⚠ 클라우드 저장 실패 (' + esc(r.reason) + '). 이 브라우저에만 저장됐어요.'); ui().toast && ui().toast('클라우드 저장에 실패했어요. 이 브라우저에는 저장됐어요', true); dirty = false; return; }
      } else msg = '이 브라우저에만 저장했어요 (클라우드 저장은 관리자 비밀번호 필요)';
    }
    dirty = false;
    ui().toast && ui().toast(msg);
    close(true);
  }
  async function close(saved) {
    if (!panel) return;
    if (!saved && dirty && ui().confirm && !(await ui().confirm('편집을 취소할까요?', '저장하지 않은 변경 내용은 사라집니다.', '취소하고 닫기'))) return;
    if (!saved) S().revert(); else S().finishEdit();
    teardown();
    window.GM27 && window.GM27.onDesignSaved && window.GM27.onDesignSaved();
  }
  function teardown() {
    if (opening) { opening.el.classList.remove('editing'); opening.el.removeEventListener('pointerdown', onDown); }
    panel && panel.remove(); guide && guide.remove();
    panel = guide = opening = draft = null; draftPhoto = undefined; dirty = false;
  }

  /* ---------- 화면에서 직접 드래그 ---------- */
  function scale() { const r = document.getElementById('stage').getBoundingClientRect(); return r.width / 1920; }
  function onDown(e) {
    if (!draft || e.button !== 0) return;
    const t = e.target.closest('[data-drag]');
    const kind = t ? t.dataset.drag : 'photo';
    const sc = scale(), start = { x: e.clientX, y: e.clientY };
    const base = kind === 'photo' ? { a: draft.photo.ox, b: draft.photo.oy } : kind === 'title' ? { a: draft.title.x, b: draft.title.y } : { a: draft.button.x, b: draft.button.y };
    opening.el.classList.add('dragging');
    e.preventDefault();
    const move = ev => {
      const dx = (ev.clientX - start.x) / sc / 1920 * 100, dy = (ev.clientY - start.y) / sc / 1080 * 100;
      const r = v => Math.round(v * 10) / 10;
      if (kind === 'photo') { draft.photo.ox = r(Math.max(-60, Math.min(60, base.a + dx))); draft.photo.oy = r(Math.max(-60, Math.min(60, base.b + dy))); }
      else if (kind === 'title') { draft.title.x = r(Math.max(5, Math.min(95, base.a + dx))); draft.title.y = r(Math.max(5, Math.min(98, base.b + dy))); }
      else { draft.button.x = r(Math.max(5, Math.min(95, base.a + dx))); draft.button.y = r(Math.max(5, Math.min(98, base.b + dy))); }
      preview(); sync();
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); opening && opening.el.classList.remove('dragging'); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  }

  /* ---------- 공개 API ---------- */
  window.GM27DesignEditor = {
    isOpen: () => !!panel,
    open(op) {
      if (panel || !op) return;
      opening = op; draft = clone(S().get()); draftPhoto = undefined; dirty = false;
      opening.el.classList.add('editing'); opening.el.addEventListener('pointerdown', onDown);
      const stage = document.getElementById('stage');
      guide = document.createElement('div'); guide.className = 'de-guide'; stage.appendChild(guide);
      stage.appendChild(build()); sync();
    },
    requestClose: () => close(false),
    refreshStatus: () => status()
  };
})();
