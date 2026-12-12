/* =========================================================
 * GM27 첫 화면 (오프닝)
 * 디자인 값은 GM27DesignStore에서 읽고, 값이 바뀌면 즉시 다시 그린다.
 * app.js는 create()로 화면을 받아 쓰기만 한다.
 * ========================================================= */
(() => {
  'use strict';
  const store = () => window.GM27DesignStore;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let grain = null;
  function grainURL() {
    if (grain) return grain;
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); const d = x.createImageData(256, 256);
    for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0); return (grain = c.toDataURL());
  }

  function create({ onStart } = {}) {
    const el = document.createElement('div');
    el.className = 'screen op2';
    el.innerHTML = `
      <div class="op2-photo"><div class="op2-ken"><img alt="" draggable="false"></div></div>
      <div class="op2-grad"></div>
      <div class="op2-grain" style="background-image:url(${grainURL()})"></div>
      <div class="op2-title" data-drag="title"><div class="op2-t1"></div><div class="op2-t2"></div></div>
      <button class="op2-btn" data-drag="button"></button>`;
    const img = el.querySelector('img');
    let nat = null;

    function layoutPhoto() {
      const d = store().get().photo;
      if (!nat) return;
      const s0 = Math.max(1920 / nat.w, 1080 / nat.h) * d.zoom;
      const w = nat.w * s0, h = nat.h * s0;
      img.style.width = w + 'px'; img.style.height = h + 'px';
      img.style.left = (960 + d.ox / 100 * 1920 - w / 2) + 'px';
      img.style.top = (540 + d.oy / 100 * 1080 - h / 2) + 'px';
    }
    function apply() {
      const st = store(), d = st.get(), F = st.FONTS;
      const f1 = F[d.title.font1] || F.brush, f2 = F[d.title.font2] || F.pretendard;
      const v = el.style;
      v.setProperty('--op-bg', d.photo.bg);
      v.setProperty('--gh', d.grad.height + '%');
      v.setProperty('--go', d.grad.opacity);
      v.setProperty('--tx', d.title.x + '%'); v.setProperty('--ty', d.title.y + '%');
      v.setProperty('--f1', f1.family); v.setProperty('--w1', f1.weight); v.setProperty('--lh1', f1.lh || .95);
      v.setProperty('--f2', f2.family); v.setProperty('--w2', f2.weight);
      v.setProperty('--s1', d.title.size1 + 'px'); v.setProperty('--s2', d.title.size2 + 'px');
      v.setProperty('--c1', d.title.color1); v.setProperty('--c2', d.title.color2);
      v.setProperty('--ls2', d.title.spacing2 + 'em');
      v.setProperty('--bx', d.button.x + '%'); v.setProperty('--by', d.button.y + '%');
      v.setProperty('--bw', d.button.w + 'px'); v.setProperty('--bh', d.button.h + 'px');
      v.setProperty('--bb', d.button.bg); v.setProperty('--bc', d.button.color);
      el.querySelector('.op2-t1').textContent = d.title.text1;
      el.querySelector('.op2-t2').textContent = d.title.text2;
      el.querySelector('.op2-btn').textContent = d.button.text || '▶ 시작하기';
      el.classList.toggle('noanim', !d.anim);
      img.style.filter = `${d.photo.gray ? 'grayscale(1) ' : ''}brightness(${d.photo.brightness})`;
      const url = st.photoURL();
      if (img.dataset.src !== url) { img.dataset.src = url; nat = null; img.src = url; }
      layoutPhoto();
    }
    img.onload = () => { nat = { w: img.naturalWidth, h: img.naturalHeight }; el.classList.remove('no-photo'); layoutPhoto(); };
    img.onerror = () => { el.classList.add('no-photo'); };

    function replay() {
      el.classList.add('replay'); void el.offsetWidth; el.classList.remove('replay');
    }
    el.querySelector('.op2-btn').addEventListener('click', e => { if (el.classList.contains('editing')) { e.preventDefault(); return; } onStart && onStart(); });
    const off = store().onChange(apply);
    apply();
    return { el, apply, replay, layoutPhoto, destroy: off };
  }
  window.GM27Opening = { create };
})();
