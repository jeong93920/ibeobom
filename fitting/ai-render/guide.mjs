// 아이디어: 코드가 cm로 계산한 허리선과 밑단 위치를 마네킹 그림에 선으로 그려서 AI에 같이 준다.
// 렌더 후에는 밑단이 실제로 어디 그려졌는지 픽셀로 재서 계산값과 비교한다.
import { gen } from './gen.mjs';
import { readPng, writePng, bodyBox, isGreen } from './png.mjs';
const [greenFile, heightCm, url, lengthCm, waistRatio, desc, out] = process.argv.slice(2);
const im = readPng(greenFile), box = bodyBox(im), pxPerCm = (box.bottom - box.top) / Number(heightCm);
const waistY = Math.round(box.top + Number(waistRatio) * (box.bottom - box.top));
const hemWant = waistY + Number(lengthCm) * pxPerCm, floor = box.bottom;
const pools = hemWant > floor, hemY = Math.round(Math.min(hemWant, floor));
const extraCm = Math.round((hemWant - floor) / pxPerCm);
const guide = { ...im, data: new Uint8ClampedArray(im.data) };
const line = (y, rgb) => { for (let t = -2; t <= 2; t++) for (let x = 0; x < im.width; x++) { const i = ((y + t) * im.width + x) * 4; guide.data[i] = rgb[0]; guide.data[i+1] = rgb[1]; guide.data[i+2] = rgb[2]; } };
line(waistY, [0, 60, 255]); line(hemY, [255, 0, 0]);
writePng(out + '-guide.png', guide);
console.log(`1cm=${pxPerCm.toFixed(2)}px 허리 y=${waistY} 밑단 목표 y=${Math.round(hemWant)} 바닥 y=${floor} ${pools ? `→ 바닥보다 ${extraCm}cm 김` : ''}`);
const hemText = pools
  ? `The trousers are ${extraCm} cm longer than the leg, so the hem reaches the floor at the RED line and the extra fabric piles up in soft folds over the feet (stacking/pooling at the ankles). Do NOT roll up or crop the hem.`
  : `The hem must end exactly at the RED line. Do not roll up or crop the hem.`;
await gen({ images: [out + '-guide.png', url], prompt: `The first image is a fixed mannequin painted flat chroma green, with two guide lines drawn on it: the BLUE line is where the trousers' waistband sits, the RED line is where the hem ends. Dress this exact mannequin in the trousers from the second image (${desc}).
${hemText}
Rules: keep the mannequin pose, body shape, size, position, camera framing, lighting and white background exactly the same; the body stays chroma green. Reproduce the trousers faithfully (color, fabric, seams, details). Natural drape, realistic folds and shadows. Leave the upper body bare. REMOVE both guide lines completely from the output image.`, out: out + '.png' });
// 검사: 다리 영역에서 옷(초록도 배경도 아닌) 픽셀이 있는 가장 아래 줄
const res = readPng(out + '.png'); let hemGot = 0;
for (let y = waistY; y < res.height; y++) for (let x = box.cx - 160; x < box.cx + 160; x++) {
  const i = (y * res.width + x) * 4, r = res.data[i], g = res.data[i+1], b = res.data[i+2], j = i;
  const bg = r > 225 && g > 225 && b > 225, red = r > 200 && g < 80 && b < 80, blue = b > 200 && r < 80;
  if (!bg && !isGreen(r, g, b) && !red && !blue && Math.abs(r - im.data[j]) + Math.abs(g - im.data[j+1]) + Math.abs(b - im.data[j+2]) > 60) hemGot = y;
}
console.log(`밑단: 목표 y=${hemY}, 실제 y=${hemGot}, 차이 ${((hemGot - hemY) / pxPerCm).toFixed(1)}cm`);
