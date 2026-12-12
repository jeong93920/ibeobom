// 렌더 결과에서 바지 밑단 줄 찾기: 허리부터 내려가다가 옷 픽셀이 25개 미만인 줄이 10줄 이어지는 곳 (발밑 그림자 제외)
import { readPng, bodyBox, isGreen } from './png.mjs';
export function measureHem(resFile, greenFile, fromY) {
  const res = readPng(resFile), base = readPng(greenFile), box = bodyBox(base); let hem = 0;
  for (let y = fromY; y < res.height; y++) {
    let n = 0;
    for (let x = box.cx - 200; x < box.cx + 200; x++) {
      const i = (y * res.width + x) * 4, r = res.data[i], g = res.data[i+1], b = res.data[i+2];
      const d = Math.abs(r - base.data[i]) + Math.abs(g - base.data[i+1]) + Math.abs(b - base.data[i+2]);
      if (!isGreen(r, g, b) && d > 90 && Math.max(r, g, b) < 200) n++;
    }
    if (n >= 25) hem = y; else if (hem && y - hem >= 10) break;
  }
  return hem;
}
if (process.argv[2]) console.log(measureHem(process.argv[2], process.argv[3], Number(process.argv[4])));
