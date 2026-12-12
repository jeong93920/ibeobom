// 마네킹을 그릴 도형 데이터. 화면 프레임워크와 상관없이 SVG path 문자열과 타원만 돌려준다.
// React에서는 <svg viewBox={viewBox(body)}> 안에 path, ellipse로 그리면 된다.

import type { Body } from './body.ts';

export interface MannequinShapes {
  paths: string[]; // 팔 2개 + 몸통·다리
  ellipses: { cx: number; cy: number; rx: number; ry: number }[]; // 머리, 발 2개
  guides: { y: number; label: string }[]; // 옷을 맞추는 기준선
}

type Point = [number, number];

function mirror(left: Point[]): Point[] {
  const right = left.map(([x, y]): Point => [-x, y]).reverse();
  return [...left, ...right];
}

function toPath(points: Point[]): string {
  return points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ') + ' Z';
}

export function mannequinShapes(b: Body): MannequinShapes {
  const f = b.factor;
  const torsoAndLegs = mirror([
    [-b.neckWidth / 2, b.neckY],
    [-b.neckWidth / 2, b.neckY + 3],
    [-b.shoulderWidth / 2, b.shoulderY + 2],
    [-b.chestWidth / 2, b.chestY],
    [-b.waistWidth / 2, b.waistY],
    [-b.hipWidth / 2, b.hipY],
    [-(b.legX + 6 * f), b.kneeY],
    [-(b.legX + 3.8), b.ankleY],
    [-(b.legX - 3.8), b.ankleY],
    [-(b.legX - 5 * f), b.kneeY],
    [-0.5, b.crotchY],
  ]);

  const armOuter = b.shoulderWidth / 2;
  const armInner = b.chestWidth / 2 + 0.5;
  const arm = (side: 1 | -1) =>
    toPath([
      [side * armOuter, b.shoulderY + 1],
      [side * (armOuter + 4 * f), b.chestY],
      [side * (armOuter + 6 * f), b.heightCm * 0.47],
      [side * (armOuter + 1), b.heightCm * 0.5],
      [side * (armInner + 1), b.heightCm * 0.47],
      [side * armInner, b.chestY + 4],
    ]);

  const footY = b.ankleY + 2.5;
  return {
    paths: [arm(-1), arm(1), toPath(torsoAndLegs)],
    ellipses: [
      { cx: 0, cy: b.headHeight / 2, rx: b.headWidth / 2, ry: b.headHeight / 2 },
      { cx: -b.legX, cy: footY, rx: 5, ry: 2.5 },
      { cx: b.legX, cy: footY, rx: 5, ry: 2.5 },
    ],
    guides: [
      { y: b.shoulderY, label: '어깨선' },
      { y: b.pantsWaistY, label: '하의 허리선' },
    ],
  };
}

// 마네킹 전체가 들어가는 SVG viewBox (cm). 옷 이미지도 같은 cm 좌표로 올린다.
export function viewBox(b: Body): string {
  const width = b.heightCm * 0.7;
  return `${-width / 2} -4 ${width} ${b.heightCm + 8}`;
}
