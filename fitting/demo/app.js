// 피팅룸 데모 화면. 계산은 전부 fitting/src (서비스와 같은 코드)에 맡기고, 여기서는 화면만 그린다.
import {
  changeSize,
  checkFlatLay,
  cropTo,
  dress,
  emptyOutfit,
  isWearing,
  makeBody,
  mannequinShapes,
  measureGarmentImage,
  pickFlatLay,
  toGeometry,
  toggleWear,
  viewBox,
} from '/lib/index.js';
import { DEMO_PRODUCTS } from './products.js';

const CATEGORY_LABEL = { top: '상의', bottom: '하의', outer: '아우터' };
const WIDTH_LABEL = { top: '가슴단면', outer: '가슴단면', bottom: '허리단면' };
const MAX_SIDE = 600; // 이미지 처리 크기. 이보다 크면 줄여서 처리
const STORE_KEY = 'ibeobom-fitting-demo';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const cm = (v) => `${Math.round(v * 10) / 10}cm`;

// ---------------------------------------------------------------------------
// 상태

const saved = readStore();
const state = {
  bodyInput: saved.bodyInput ?? { heightCm: 175, weightKg: 68, bodyType: 'normal' },
  body: null,
  cart: DEMO_PRODUCTS.map((p) => ({
    ...structuredClone(p),
    selectedSize: saved.sizes?.[p.id] ?? p.selectedSize,
    status: 'loading',
    gallery: [],
    picked: null,
    src: null,
    image: null,
    message: '',
  })),
  outfit: emptyOutfit(),
  wantWorn: new Set(saved.worn ?? []), // 새로고침 전 입고 있던 옷. 이미지 준비가 끝나면 다시 입힘
  pickerItem: null,
};

function readStore() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY)) ?? {};
  } catch {
    return {};
  }
}

function writeStore() {
  const sizes = Object.fromEntries(state.cart.map((c) => [c.id, c.selectedSize]));
  // 이미지 준비가 아직 안 끝나서 다시 입히지 못한 옷도 같이 저장 (안 그러면 새로고침 직후 저장에서 사라짐)
  const worn = [...new Set([...state.outfit.worn.map((w) => w.id), ...state.wantWorn])];
  localStorage.setItem(STORE_KEY, JSON.stringify({ bodyInput: state.bodyInput, sizes, worn }));
}

const itemById = (id) => state.cart.find((c) => c.id === id);

/** 장바구니 항목을 fitting의 FittingItem 모양으로 */
function fittingItem(c) {
  return { id: c.id, category: c.category, sizeTable: c.sizeTable, selectedSize: c.selectedSize, image: c.image };
}

/** 장바구니 항목이 바뀌면 입고 있는 옷에도 반영 */
function syncWorn(c) {
  if (!isWearing(state.outfit, c.id)) return;
  state.outfit = { worn: state.outfit.worn.map((w) => (w.id === c.id ? fittingItem(c) : w)) };
}

// ---------------------------------------------------------------------------
// 이미지 준비 (#12)

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('이미지를 불러오지 못했습니다'));
    // 쇼핑몰 페이지에서 이미 본 이미지는 CORS 없이 캐시돼 있어서 막힐 수 있음. 주소를 조금 바꿔서 새로 받음
    img.src = src.startsWith('blob:') || src.startsWith('data:') ? src : src + (src.includes('?') ? '&' : '?') + 'ibb=1';
  });
}

function toImageData(img) {
  const s = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * s));
  c.height = Math.max(1, Math.round(img.naturalHeight * s));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return ctx.getImageData(0, 0, c.width, c.height);
}

function toDataUrl(rgba) {
  const c = document.createElement('canvas');
  c.width = rgba.width;
  c.height = rgba.height;
  c.getContext('2d').putImageData(new ImageData(rgba.data, rgba.width, rgba.height), 0, 0);
  return c.toDataURL('image/png');
}

async function prepare(c) {
  c.status = 'loading';
  renderCart();
  const loaded = await Promise.allSettled(c.images.map(loadImage));
  const ok = loaded.flatMap((r, i) => (r.status === 'fulfilled' ? [{ url: c.images[i], img: r.value }] : []));
  if (ok.length === 0) {
    c.status = 'error';
    c.message = '사진을 하나도 불러오지 못했어요. 인터넷 연결이나 이미지 주소를 확인해 주세요.';
    return renderAll();
  }
  const datas = ok.map((o) => toImageData(o.img));
  const pick = pickFlatLay(datas);
  c.gallery = ok.map((o, i) => ({ url: o.url, check: pick.checks[i] }));
  const failed = loaded.length - ok.length;
  if (pick.index === null) {
    c.status = 'noflat';
    c.message = `옷만 찍힌 사진을 못 찾았어요 (사진 ${ok.length}장${failed ? `, ${failed}장 불러오기 실패` : ''})`;
  } else {
    useImage(c, pick.index);
    c.message = `${pick.index + 1}번째 사진을 골랐어요${failed ? ` (${failed}장 불러오기 실패)` : ''}`;
  }
  if (state.wantWorn.has(c.id) && c.status === 'ready') {
    state.wantWorn.delete(c.id);
    state.outfit = toggleWear(state.outfit, fittingItem(c));
  }
  renderAll();
}

function useImage(c, galleryIndex) {
  const { check } = c.gallery[galleryIndex];
  const { image, box } = check.cutout;
  if (!box) {
    c.status = 'noflat';
    c.message = '배경을 지우니 남는 부분이 없어요. 다른 사진을 골라 주세요.';
    return;
  }
  const garment = cropTo(image, box);
  c.image = { width: garment.width, height: garment.height, measure: measureGarmentImage(garment, c.category) };
  c.src = toDataUrl(garment);
  c.picked = galleryIndex;
  c.status = 'ready';
  c.forced = !check.flatLay;
  syncWorn(c);
}

// ---------------------------------------------------------------------------
// 그리기

function renderStage() {
  const b = state.body;
  if (!b) return;
  const shapes = mannequinShapes(b);
  const layers = dress(state.outfit, toGeometry(b));
  const showGuides = $('#guides').checked;
  const [vx, , vw] = viewBox(b).split(' ').map(Number);

  const body =
    shapes.paths.map((d) => `<path d="${d}" fill="var(--skin)" stroke="var(--skin-line)" stroke-width="0.3"/>`).join('') +
    shapes.ellipses
      .map((e) => `<ellipse cx="${e.cx}" cy="${e.cy}" rx="${e.rx}" ry="${e.ry}" fill="var(--skin)" stroke="var(--skin-line)" stroke-width="0.3"/>`)
      .join('');
  const clothes = layers
    .map(({ item, placement: p }) => {
      const c = itemById(item.id);
      return `<image href="${c.src}" x="${p.xCm}" y="${p.yCm}" width="${p.widthCm}" height="${p.heightCm}" preserveAspectRatio="none"><title>${esc(c.name)} ${esc(c.selectedSize)}</title></image>`;
    })
    .join('');
  const guides = showGuides
    ? shapes.guides
        .map((g) => `<line class="guide" x1="${vx}" x2="${vx + vw}" y1="${g.y}" y2="${g.y}"/><text class="guide-label" x="${vx + 1}" y="${g.y - 0.8}">${g.label}</text>`)
        .join('')
    : '';
  const label = `키 ${b.heightCm}cm 마네킹${layers.length ? `, ${layers.map((l) => itemById(l.item.id).name).join(', ')} 착용` : ''}`;
  $('#stage').innerHTML = `<svg viewBox="${viewBox(b)}" role="img" aria-label="${esc(label)}">${body}${clothes}${guides}</svg>`;

  $('#worn-info').innerHTML = layers.length
    ? layers
        .slice()
        .reverse()
        .map(({ item, placement: p }) => {
          const c = itemById(item.id);
          const m = c.sizeTable?.sizes[c.selectedSize];
          const widthM = c.category === 'bottom' ? m?.waist : m?.chest;
          const notes = [];
          if (c.forced) notes.push('옷만 찍힌 사진이 아니라서 사람이 같이 보일 수 있어요');
          else if (p.usedFallback) notes.push('실측표가 없어서 기본 크기로 그렸어요');
          else if (!p.widthFitted) notes.push('사진에서 몸통 폭을 재지 못해서 사진 비율대로 그렸어요');
          return `<li><strong>${CATEGORY_LABEL[c.category]}</strong> ${esc(c.name)} · ${esc(c.selectedSize)}
            <br>${m ? `총장 ${cm(m.length)}${widthM ? `, ${WIDTH_LABEL[c.category]} ${cm(widthM)}` : ''}` : ''}
            <br><span class="muted">화면에 그린 이미지 ${cm(p.widthCm)} × ${cm(p.heightCm)} (소매·여백 포함)</span>
            ${notes.map((n) => `<br><span class="note">${n}</span>`).join('')}</li>`;
        })
        .join('')
    : '<li class="empty">장바구니에서 옷을 눌러 입혀 보세요</li>';
}

function stateText(c) {
  switch (c.status) {
    case 'loading':
      return '<span class="state">사진 준비 중…</span>';
    case 'error':
      return `<span class="state err">${esc(c.message)}</span>`;
    case 'noflat':
      return `<span class="state warn">${esc(c.message)}</span>`;
    default:
      return `<span class="state ${c.forced ? 'warn' : 'ok'}">${esc(c.forced ? '직접 고른 사진 (착용컷)' : c.message)}</span>`;
  }
}

function renderCart() {
  $('#cart').innerHTML = state.cart
    .map((c) => {
      const worn = isWearing(state.outfit, c.id);
      const ready = c.status === 'ready';
      const sizes = c.sizeTable ? Object.keys(c.sizeTable.sizes) : [];
      const thumb =
        c.status === 'loading'
          ? '<span class="spinner" aria-hidden="true"></span>'
          : c.src
            ? `<img src="${c.src}" alt="">`
            : '<span class="state">사진 없음</span>';
      return `<li class="card ${worn ? 'worn' : ''}">
        <button class="card-main" data-act="wear" data-id="${c.id}" aria-pressed="${worn}" ${ready ? '' : 'disabled'}
          aria-label="${esc(c.name)} ${worn ? '벗기기' : '입히기'}">
          <span class="thumb">${thumb}</span>
          <span class="meta">
            <span class="mall">${esc(c.mall)} · ${CATEGORY_LABEL[c.category]}</span>
            <span class="name">${esc(c.name)}</span>
            ${stateText(c)}
          </span>
        </button>
        ${
          sizes.length
            ? `<div class="sizes" role="group" aria-label="${esc(c.name)} 사이즈">${sizes
                .map((s) => `<button type="button" data-act="size" data-id="${c.id}" data-size="${esc(s)}" aria-pressed="${s === c.selectedSize}">${esc(s)}</button>`)
                .join('')}</div>`
            : '<p class="banner">실측표가 없어서 기본 크기로 입혀져요</p>'
        }
        <div class="card-actions">
          ${c.gallery.length || c.status === 'noflat' ? `<button type="button" class="ghost" data-act="pick" data-id="${c.id}">사진 고르기</button>` : ''}
          ${c.status === 'error' ? `<button type="button" class="ghost" data-act="retry" data-id="${c.id}">다시 시도</button>` : ''}
          ${c.url ? `<a href="${esc(c.url)}" target="_blank" rel="noopener">상품 페이지</a>` : ''}
          ${c.custom ? `<button type="button" class="ghost" data-act="remove" data-id="${c.id}">빼기</button>` : ''}
        </div>
      </li>`;
    })
    .join('');
}

function renderAll() {
  renderStage();
  renderCart();
  writeStore();
}

// ---------------------------------------------------------------------------
// 체형 입력

const form = $('#body-form');

function fillForm() {
  for (const [k, v] of Object.entries(state.bodyInput)) {
    const el = form.elements[k];
    if (!el) continue;
    if (el instanceof RadioNodeList) el.value = v;
    else el.value = v ?? '';
  }
}

function readForm() {
  const num = (name) => {
    const v = form.elements[name].value.trim();
    return v === '' ? undefined : Number(v);
  };
  return {
    heightCm: num('heightCm'),
    weightKg: num('weightKg'),
    bodyType: form.elements.bodyType.value || 'normal',
    shoulderCm: num('shoulderCm'),
    waistCircumferenceCm: num('waistCircumferenceCm'),
  };
}

function updateBody() {
  const input = readForm();
  const err = $('#body-error');
  for (const el of form.querySelectorAll('input[type=number]')) el.removeAttribute('aria-invalid');
  try {
    if (input.heightCm === undefined) throw new Error('키를 입력해 주세요');
    if (input.weightKg === undefined) throw new Error('몸무게를 입력해 주세요');
    state.body = makeBody(input);
    state.bodyInput = input;
    err.hidden = true;
  } catch (e) {
    // 틀린 값을 넣는 중에는 마지막으로 맞았던 마네킹을 그대로 둔다
    err.textContent = e.message;
    err.hidden = false;
    const field = /키/.test(e.message) ? 'heightCm' : /몸무게/.test(e.message) ? 'weightKg' : /어깨/.test(e.message) ? 'shoulderCm' : /허리/.test(e.message) ? 'waistCircumferenceCm' : null;
    if (field) form.elements[field].setAttribute('aria-invalid', 'true');
  }
  renderAll();
}

form.addEventListener('input', updateBody);
form.addEventListener('submit', (e) => e.preventDefault());
$('#guides').addEventListener('change', renderStage);
$('#undress').addEventListener('click', () => {
  state.outfit = emptyOutfit();
  state.wantWorn.clear();
  renderAll();
});

// ---------------------------------------------------------------------------
// 장바구니

$('#cart').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const c = itemById(btn.dataset.id);
  if (!c) return;
  switch (btn.dataset.act) {
    case 'wear':
      if (c.status !== 'ready') return;
      state.wantWorn.delete(c.id);
      state.outfit = toggleWear(state.outfit, fittingItem(c));
      break;
    case 'size':
      c.selectedSize = btn.dataset.size;
      if (isWearing(state.outfit, c.id)) state.outfit = changeSize(state.outfit, c.id, c.selectedSize);
      break;
    case 'pick':
      return openPicker(c);
    case 'retry':
      return prepare(c);
    case 'remove':
      state.wantWorn.delete(c.id);
      state.cart = state.cart.filter((x) => x !== c);
      state.outfit = { worn: state.outfit.worn.filter((w) => w.id !== c.id) };
      break;
  }
  renderAll();
  // 다시 그린 뒤에도 누른 버튼에 초점을 둔다 (키보드로 쓸 때)
  const sel = btn.dataset.act === 'size' ? `[data-act=size][data-id="${c.id}"][data-size="${CSS.escape(btn.dataset.size)}"]` : `[data-act=wear][data-id="${c.id}"]`;
  document.querySelector(sel)?.focus();
});

// ---------------------------------------------------------------------------
// 사진 고르기

const picker = $('#picker');

function openPicker(c) {
  state.pickerItem = c;
  $('#picker-title').textContent = `${c.name} - 입힐 사진 고르기`;
  $('#picker-list').innerHTML = c.gallery.length
    ? c.gallery
        .map(
          (g, i) => `<li><button type="button" data-index="${i}" aria-pressed="${c.picked === i}">
            <img src="${esc(g.url.startsWith('http') ? g.url + '?ibb=1' : g.url)}" alt="${i + 1}번째 사진" crossorigin="anonymous">
            ${g.check.flatLay ? '단독컷' : '착용컷 또는 판별 실패'}</button></li>`,
        )
        .join('')
    : '<li class="hint">불러온 사진이 없어요. 아래에서 사진을 올려 주세요.</li>';
  $('#picker-file').value = '';
  picker.showModal();
}

$('#picker-list').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-index]');
  const c = state.pickerItem;
  if (!btn || !c) return;
  const i = Number(btn.dataset.index);
  useImage(c, i);
  c.message = `${i + 1}번째 사진으로 바꿨어요`;
  picker.close();
  renderAll();
});

async function fileToGallery(file) {
  const url = URL.createObjectURL(file);
  const img = await loadImage(url);
  return { url, check: checkFlatLay(toImageData(img)) };
}

$('#picker-file').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  const c = state.pickerItem;
  if (!file || !c) return;
  try {
    c.gallery.push(await fileToGallery(file));
    useImage(c, c.gallery.length - 1);
    c.message = '올린 사진으로 바꿨어요';
  } catch {
    c.message = '올린 파일을 이미지로 읽지 못했어요';
  }
  picker.close();
  renderAll();
});

// ---------------------------------------------------------------------------
// 옷 추가

const addDialog = $('#add');
const addForm = $('#add-form');
let customCount = 0;

$('#add-open').addEventListener('click', () => {
  addForm.reset();
  $('#add-error').hidden = true;
  addDialog.showModal();
});

/** "M 70 56" 줄들을 실측표로. 틀린 줄이 있으면 몇 번째 줄인지 알려준다 */
function parseSizes(text, category) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return null;
  const sizes = {};
  lines.forEach((line, i) => {
    const [name, len, width] = line.split(/\s+/);
    const length = Number(len);
    const w = width === undefined ? undefined : Number(width);
    if (!name || !(length > 0 && length < 200) || (w !== undefined && !(w > 0 && w < 100))) {
      throw new Error(`실측 ${i + 1}번째 줄을 읽지 못했어요: "${line}"`);
    }
    sizes[name] = category === 'bottom' ? { length, waist: w } : { length, chest: w };
  });
  return { category, unit: 'cm', sizes };
}

$('#add-submit').addEventListener('click', async (e) => {
  e.preventDefault();
  const f = addForm.elements;
  const err = $('#add-error');
  try {
    const name = f.name.value.trim();
    if (!name) throw new Error('이름을 적어 주세요');
    const category = f.category.value;
    const images = f.images.value.split('\n').map((s) => s.trim()).filter(Boolean);
    for (const u of images) if (!/^https?:\/\//.test(u)) throw new Error(`이미지 주소가 http로 시작하지 않아요: ${u}`);
    const file = f.file.files?.[0];
    if (!images.length && !file) throw new Error('이미지 주소나 사진 파일 중 하나는 있어야 해요');
    const sizeTable = parseSizes(f.sizes.value, category);
    const c = {
      id: `custom-${++customCount}`,
      mall: '직접 추가',
      name,
      category,
      sizeTable,
      selectedSize: sizeTable ? Object.keys(sizeTable.sizes)[0] : 'FREE',
      images,
      custom: true,
      status: 'loading',
      gallery: [],
      picked: null,
      src: null,
      image: null,
      message: '',
    };
    state.cart.unshift(c);
    addDialog.close();
    if (file) {
      c.gallery.push(await fileToGallery(file));
      useImage(c, 0);
      c.message = c.forced ? '올린 사진이 단독컷으로 보이지 않아요' : '올린 사진을 썼어요';
      renderAll();
    } else {
      await prepare(c);
    }
  } catch (ex) {
    err.textContent = ex.message;
    err.hidden = false;
  }
});

// ---------------------------------------------------------------------------
// 시작

fillForm();
updateBody();
state.cart.forEach((c) => prepare(c));
