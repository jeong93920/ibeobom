// 뷰어 시험용 도우미 (로컬 전용). 콘솔에서 import 해서 쓴다
window.__wait = (ms = 900) => new Promise((r) => setTimeout(r, ms));
window.__shot = async (n) => { const c = [...document.querySelectorAll('canvas')].find((c) => c.width === 768); await fetch('http://127.0.0.1:8766/' + n, { method: 'POST', body: c.toDataURL('image/png') }); return n; };
window.__sl = (label, v) => { const lab = [...document.querySelectorAll('label')].find((l) => l.textContent.includes(label)); const r = lab.querySelector('input[type=range]'); r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); };
const bt = (t) => [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === t);
const SL = ['어깨너비', '가슴둘레', '허리둘레', '배', '골반', '허벅지', '팔뚝', '팔'];
window.__set = async (sex, cm, kg, s = {}) => {
  bt(sex === 'f' ? '여자' : '남자').click(); await __wait(500);
  const ns = [...document.querySelectorAll('input[type=number]')];
  ns[0].value = cm; ns[0].dispatchEvent(new Event('input', { bubbles: true })); ns[1].value = kg; ns[1].dispatchEvent(new Event('input', { bubbles: true }));
  bt('AI 마네킹').click(); await __wait(500);
  for (const l of SL) { try { __sl(l, 0); } catch (e) {} }
  for (const [l, v] of Object.entries(s)) { try { __sl(l, v); } catch (e) {} }
  await __wait(1300);
};
window.__run = async (prefix, sex, cm, kg, cases) => { for (const [n, s] of cases) { await __set(sex, cm, kg, s); await __shot(prefix + n); } await __set(sex, cm, kg, {}); return 'ok'; };
window.CASES = [['base', {}], ['chest10', { '가슴둘레': 10 }], ['waist10', { '허리둘레': 10, '배': 10 }], ['shoulder10', { '어깨너비': 10 }], ['arm10', { '팔뚝': 10, '팔': 10 }], ['all-10', { '어깨너비': -10, '가슴둘레': -10, '허리둘레': -10, '배': -10 }], ['hip10', { '골반': 10, '허벅지': 10 }]];
// AI 마네킹 + 옷 윤곽을 합쳐 저장
window.__gshot = async (n) => { const cs = [...document.querySelectorAll('canvas')].filter((c) => c.width === 768 && c.style.display !== 'none'); const t = document.createElement('canvas'); t.width = 768; t.height = 1344; const x = t.getContext('2d'); for (const c of cs) x.drawImage(c, 0, 0); await fetch('http://127.0.0.1:8766/' + n, { method: 'POST', body: t.toDataURL('image/png') }); return n; };
window.__size = (gid, sz) => { const b = document.querySelector(`[data-g=${gid}] [data-sz="${sz}"]`); b.click(); };
// 하네스용: 지금 몸의 상의 윤곽(사이즈별, 그림 픽셀 좌표 + anchors)과 AI 마네킹 그림을 저장
window.__dumpTop = async (name, sizes, gid = 'top') => {
  const cm = state_cm(), zk = Math.min(1, 1.9 / (cm / 100)), PX = 672 * zk, out = { cm, pxPerCm: PX / 100, sizes: {} };
  for (const sz of sizes) {
    __size(gid, sz); await __wait(1200);
    let hit; for (let k = 0; k < 40 && !(hit = window.__garm?.res?.find((r) => r[0].id === gid)); k++) await __wait(250); // 몸·옷을 바꾼 직후엔 윤곽이 아직 없을 수 있다
    if (!hit) throw new Error('윤곽 없음 ' + gid + ' ' + sz);
    const [g, o] = hit;
    out.sizes[sz] = { measure: g.sizes[sz], fit: o.fit, notes: o.notes, polys: o.polys.map((p) => ({ kind: p.kind, side: p.side, anchors: p.anchors, pts: p.pts.map(([x, y]) => [+(384 + x * PX).toFixed(2), +(1290 - y * PX).toFixed(2)]) })) };
  }
  const post = (n, body) => fetch('http://127.0.0.1:8766/' + n, { method: 'POST', body });
  await post(name + '-outline', 'data:x;base64,' + btoa(unescape(encodeURIComponent(JSON.stringify(out)))));
  const cs = [...document.querySelectorAll('canvas')].filter((c) => c.width === 768);
  await post(name + '-mannequin', cs.find((c) => c.style.pointerEvents !== 'none').toDataURL('image/png'));
  return Object.keys(out.sizes);
};
const state_cm = () => +document.querySelectorAll('input[type=number]')[0].value;
