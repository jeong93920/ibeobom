import { gen } from './gen.mjs';
// 속옷도 초록 마네킹에 레이어로 입힌다. 몸을 다시 그리지 않게 하려고
const p = 'This mannequin is painted flat chroma green. Add ONLY tight-fitting short boxer briefs (trunks that hug the skin like a second layer, very short legs, flat smooth front with no bulge) in plain light nude-beige (#E6D3BE) matte cotton, no logos. Keep the mannequin pose, body shape and size, position, framing, lighting and white background EXACTLY the same; the body stays chroma green. No other clothes.';
await Promise.all([
  gen({ images: ['mq-photo-b-green.png'], prompt: p, out: 'mq-photo-b-under.png' }),
  gen({ images: ['mq-photo-d-green.png'], prompt: p + ' The body has a round belly; the waistband sits under the belly.', out: 'mq-photo-d-under.png' }),
]);
