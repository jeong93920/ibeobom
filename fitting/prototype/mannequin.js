// 키, 몸무게, 체형으로 마네킹 치수를 만들고 SVG로 그린다.
// 좌표는 전부 cm. 가운데가 x = 0, 정수리가 y = 0.
// SVG viewBox도 cm 단위라서 옷 이미지를 cm 그대로 올릴 수 있다.

const BODY_TYPE = { slim: 0.93, normal: 1, chubby: 1.1 };

export function makeBody({ height, weight, bodyType = 'normal', shoulder, waist }) {
  const H = height;
  const bmi = weight / (H / 100) ** 2;
  // 체형 선택 + 몸무게(BMI 22 기준)로 폭을 조금씩 키우거나 줄인다
  const f = (BODY_TYPE[bodyType] ?? 1) * (1 + (bmi - 22) * 0.02);

  const shoulderW = shoulder || H * 0.26 * Math.sqrt(f);
  const hipW = shoulderW * 0.82 * f;

  return {
    height: H,
    factor: f,
    headH: H / 7.5,
    headW: H * 0.085,
    neckW: H * 0.065,
    // 세로 기준선 (정수리에서 아래로)
    neckY: H / 7.5,
    shoulderY: H * 0.18, // 상의를 맞추는 기준선
    chestY: H * 0.27,
    waistY: H * 0.39,
    pantsWaistY: H * 0.42, // 하의를 맞추는 기준선
    hipY: H * 0.49,
    crotchY: H * 0.53,
    kneeY: H * 0.73,
    ankleY: H * 0.96,
    // 가로 폭 (전체 폭)
    shoulderW,
    chestW: shoulderW * 0.8 * f,
    waistW: waist ? waist / 2.9 : shoulderW * 0.66 * f,
    hipW,
    legX: hipW / 4, // 다리 중심
  };
}

function mirror(points) {
  // 왼쪽 절반 점들을 받아서 오른쪽을 거꾸로 붙인다
  const right = points.map(([x, y]) => [-x, y]).reverse();
  return [...points, ...right];
}

function toPath(points) {
  return points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ') + ' Z';
}

export function mannequinSvg(b) {
  const f = b.factor;
  const body = mirror([
    [-b.neckW / 2, b.neckY],
    [-b.neckW / 2, b.neckY + 3],
    [-b.shoulderW / 2, b.shoulderY + 2],
    [-b.chestW / 2, b.chestY],
    [-b.waistW / 2, b.waistY],
    [-b.hipW / 2, b.hipY],
    [-(b.legX + 6 * f), b.kneeY],
    [-(b.legX + 3.8), b.ankleY],
    [-(b.legX - 3.8), b.ankleY],
    [-(b.legX - 5 * f), b.kneeY],
    [-0.5, b.crotchY],
  ]);

  const armOuter = b.shoulderW / 2;
  const armInner = b.chestW / 2 + 0.5;
  const arm = (s) =>
    toPath([
      [s * armOuter, b.shoulderY + 1],
      [s * (armOuter + 4 * f), b.chestY],
      [s * (armOuter + 6 * f), b.height * 0.47],
      [s * (armOuter + 1), b.height * 0.5],
      [s * (armInner + 1), b.height * 0.47],
      [s * armInner, b.chestY + 4],
    ]);

  const footY = b.ankleY + 2.5;
  return `
    <g class="mannequin">
      <path d="${arm(-1)}" />
      <path d="${arm(1)}" />
      <path d="${toPath(body)}" />
      <ellipse cx="0" cy="${b.headH / 2}" rx="${b.headW / 2}" ry="${b.headH / 2}" />
      <ellipse cx="${-b.legX}" cy="${footY}" rx="5" ry="2.5" />
      <ellipse cx="${b.legX}" cy="${footY}" rx="5" ry="2.5" />
    </g>
    <g class="guides">
      <line x1="-60" x2="60" y1="${b.shoulderY}" y2="${b.shoulderY}" />
      <line x1="-60" x2="60" y1="${b.pantsWaistY}" y2="${b.pantsWaistY}" />
    </g>`;
}

export function viewBox(b) {
  const w = b.height * 0.7;
  return `${-w / 2} -4 ${w} ${b.height + 8}`;
}
