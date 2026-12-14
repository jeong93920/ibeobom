// 옷 이미지 배경 제거. 시제품에서는 두 가지 방법을 비교한다.
//  1) simple: 가장자리에서부터 배경색과 비슷한 픽셀을 지움 (단색 배경 단독컷용, 외부 모델 없음)
//  2) ai: @imgly/background-removal (브라우저에서 도는 AI 모델, 처음 한 번 모델을 내려받음, AGPL)

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('이미지를 불러오지 못했습니다 (쇼핑몰 이미지라면 다른 사이트에서 가져오는 걸 막았을 수 있음)'));
    img.src = src;
  });
}

function toCanvas(img, maxSide = 800) {
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, c.width, c.height);
  return c;
}

export function removeBgSimple(img, tolerance = 38) {
  const c = toCanvas(img);
  const ctx = c.getContext('2d');
  const { width: w, height: h } = c;
  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;

  // 네 모서리 평균을 배경색으로 본다
  const corners = [0, w - 1, (h - 1) * w, h * w - 1];
  const bg = [0, 1, 2].map((k) => corners.reduce((s, i) => s + px[i * 4 + k], 0) / 4);
  const isBg = (i) =>
    Math.abs(px[i * 4] - bg[0]) + Math.abs(px[i * 4 + 1] - bg[1]) + Math.abs(px[i * 4 + 2] - bg[2]) < tolerance * 3;

  // 가장자리에서 시작해서 이어진 배경만 지운다 (옷 안쪽의 흰 무늬는 남김)
  const seen = new Uint8Array(w * h);
  const stack = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop();
    if (seen[i] || !isBg(i)) continue;
    seen[i] = 1;
    px[i * 4 + 3] = 0;
    const x = i % w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w);
    if (i < w * (h - 1)) stack.push(i + w);
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

let aiModule;
export async function removeBgAi(img, onProgress) {
  aiModule ??= await import('https://esm.sh/@imgly/background-removal@1');
  const src = toCanvas(img, 1024);
  const blob = await new Promise((r) => src.toBlob(r, 'image/png'));
  const out = await aiModule.removeBackground(blob, {
    progress: (key, current, total) => onProgress?.(`${key} ${Math.round((current / total) * 100)}%`),
  });
  return toCanvas(await loadImage(URL.createObjectURL(out)));
}

// 투명하지 않은 부분만 남기고 잘라낸다. 마네킹에 올릴 때 이 상자를 실측에 맞춘다.
export function cropToContent(canvas) {
  const { width: w, height: h } = canvas;
  const px = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (px[(y * w + x) * 4 + 3] > 16) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) throw new Error('남은 부분이 없습니다. 배경 제거가 옷까지 지웠어요');
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1;
  out.height = y1 - y0 + 1;
  out.getContext('2d').drawImage(canvas, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return { canvas: out, aspect: out.width / out.height };
}

// 실제 상품 이미지 없이도 확인할 수 있게 흰 배경 위에 옷을 그린다
export function sampleGarment(category) {
  const c = document.createElement('canvas');
  c.width = 600;
  c.height = 700;
  const g = c.getContext('2d');
  g.fillStyle = '#fbfbfb';
  g.fillRect(0, 0, c.width, c.height);
  g.beginPath();
  if (category === 'top') {
    g.fillStyle = '#3d5a80';
    // 반팔 티셔츠
    g.moveTo(230, 60); g.quadraticCurveTo(300, 110, 370, 60);
    g.lineTo(520, 120); g.lineTo(560, 260); g.lineTo(470, 280); g.lineTo(450, 210);
    g.lineTo(450, 640); g.lineTo(150, 640); g.lineTo(150, 210);
    g.lineTo(130, 280); g.lineTo(40, 260); g.lineTo(80, 120);
  } else {
    g.fillStyle = '#2b2d42';
    // 긴바지
    g.moveTo(170, 40); g.lineTo(430, 40); g.lineTo(450, 660); g.lineTo(330, 660);
    g.lineTo(300, 230); g.lineTo(270, 660); g.lineTo(150, 660);
  }
  g.closePath();
  g.fill();
  return c;
}
