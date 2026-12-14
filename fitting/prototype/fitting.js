// 실측표 + 고른 사이즈 + 마네킹 → 옷을 올릴 위치와 크기 (cm)
// 원래 C(sehun) 담당인 변환 함수 자리. 함수 모양을 합의하기 전까지 쓰는 임시 버전.
//
// 규칙 (docs/SPEC.md "마네킹과 옷 크기 맞추기")
//  - 잘라낸 이미지 상자의 높이 = 실측 총장
//  - 가로는 이미지 비율 그대로
//  - 상의는 상자 윗변을 어깨선 조금 위(목 부분)에, 하의는 하의 허리선에 맞춤

const COLLAR_ABOVE_SHOULDER = 3; // 상의 목 부분이 어깨선보다 이만큼 위로 올라옴 (cm)

export function placeGarment(body, garment, size) {
  const m = garment.sizes[size];
  if (!m?.length) throw new Error(`${size} 사이즈에 총장(length)이 없습니다`);
  const height = m.length;
  const width = height * garment.aspect;
  const top = garment.category === 'bottom' ? body.pantsWaistY : body.shoulderY - COLLAR_ABOVE_SHOULDER;
  return { x: -width / 2, y: top, width, height };
}

// 실측 가슴단면·허리단면과 이미지 비율로 계산된 폭을 비교해서, 얼마나 어긋나는지 보여준다
// (이미지 비율만 믿어도 되는지 확인하려는 용도)
export function widthCheck(garment, size, placed) {
  const m = garment.sizes[size];
  const flat = garment.category === 'bottom' ? m.waist : m.chest;
  if (!flat) return null;
  return { measured: flat, fromImage: placed.width, key: garment.category === 'bottom' ? '허리단면' : '가슴단면' };
}

// 하의 → 상의 순서로 겹친다 (아우터, 신발은 #20에서)
export const LAYER_ORDER = ['bottom', 'top'];
