import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RgbaImage, Rgb } from './cutout.ts';
import { cutFromFloor } from './floor-cutout.ts';

/** 오른쪽 아래로 갈수록 어두워지는 바닥. paint로 물건을 그린다 */
function floorPhoto(paint: (x: number, y: number) => Rgb | null): RgbaImage {
  const width = 120;
  const height = 160;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const shade = 225 - (x / width) * 45 - (y / height) * 45;
      const c = paint(x, y) ?? [shade, shade - 3, shade - 10];
      data.set([...c, 255], (y * width + x) * 4);
    }
  }
  return { width, height, data };
}
const inside = (x: number, y: number, x0: number, y0: number, x1: number, y1: number) => x >= x0 && x < x1 && y >= y0 && y < y1;
const alpha = (img: RgbaImage, x: number, y: number) => img.data[(y * img.width + x) * 4 + 3];

test('바닥이 자리마다 달라도 지우고, 모서리 물건과 발은 빼고 옷만 남긴다', () => {
  const photo = floorPhoto((x, y) => {
    if (inside(x, y, 35, 40, 85, 110)) return [40, 45, 60];
    if (inside(x, y, 0, 0, 25, 20)) return [10, 10, 12];
    if (inside(x, y, 100, 60, 120, 100)) return [15, 15, 15];
    if (inside(x, y, 45, 135, 55, 160) || inside(x, y, 65, 135, 75, 160)) return [200, 140, 110];
    return null;
  });
  const { image, box } = cutFromFloor(photo);
  assert.deepEqual(box, { x: 35, y: 40, width: 50, height: 70 });
  assert.equal(alpha(image, 60, 75), 255);
  for (const [x, y] of [[5, 5], [110, 80], [50, 150], [118, 158], [60, 20]]) assert.equal(alpha(image, x, y), 0);
});

test('옷 안의 바닥과 비슷한 색 무늬는 남긴다', () => {
  const photo = floorPhoto((x, y) => {
    if (inside(x, y, 50, 60, 70, 80)) return [200, 197, 190];
    return inside(x, y, 35, 40, 85, 110) ? [40, 45, 60] : null;
  });
  assert.equal(alpha(cutFromFloor(photo).image, 60, 70), 255);
});

test('바닥만 찍힌 사진은 남는 부분이 없다', () => {
  assert.equal(cutFromFloor(floorPhoto(() => null)).box, null);
});
