import { gen } from './gen.mjs';
// 체형별 기본 마네킹 다시 만들기: 살구색 마네킹 발 고치기 → 그걸 초록으로 칠하기 → 초록 위에 속옷 레이어
// 초록을 살구색에서 바로 만들어야 두 그림의 발 모양까지 맞는다
const keep = 'Keep everything else exactly the same and pixel-aligned: pose, legs, body shape, size, position, framing, lighting, white background.';
const feet = `The feet of this mannequin look pointed downward like standing on tiptoe. Replace ONLY the feet with natural flat human feet seen from the front: the whole sole rests flat on the floor, the top of the foot visible and foreshortened toward the camera, sculpted toes touching the floor, feet turned slightly outward, a soft contact shadow under each foot. The leg continues smoothly into the foot with NO joint line or seam at the ankle. Same color and material as the mannequin. ${keep}`;
const green = `Recolor the mannequin in this image to a flat, uniform chroma-key green (#00FF00) with no shading variation. ${keep}`;
const smooth = 'smooth opaque matte cotton in plain light nude-beige (#E6D3BE), no logos, no seams that show anatomy, nothing of the body shape shows through the fabric';
const under = {
  f: `Add ONLY women's basic underwear: a seamless molded T-shirt bra with smooth padded cups (round smooth shape, no points), and matching mid-rise full-coverage women's briefs (classic women's panty cut: the leg openings curve up toward the hip bones, no fabric on the thighs, NOT boy shorts, flat smooth front), ${smooth}.`,
  m: `Add ONLY tight-fitting short men's boxer briefs (hug the skin, very short legs, flat smooth front with no bulge), ${smooth}. No top.`,
};
const bodies = { f: ['base-beige.png', 'f'], fp: ['mq-input-a-beige.png', 'f'], m: ['mq-photo-b-beige.png', 'm'], mp: ['mq-photo-d-beige.png', 'm'] };
async function one(k) {
  const [src, sex] = bodies[k];
  await gen({ images: [src], prompt: feet, out: `v2-${k}-beige.png` });
  await gen({ images: [`v2-${k}-beige.png`], prompt: green, out: `v2-${k}-green.png` });
  await gen({ images: [`v2-${k}-green.png`], prompt: `This mannequin is painted flat chroma green. ${under[sex]} The body stays chroma green. ${k === 'mp' ? 'The body has a round belly; the waistband sits under the belly. ' : ''}${keep}`, out: `v2-${k}-under.png` });
}
const ks = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(bodies);
for (let i = 0; i < ks.length; i += 2) await Promise.all(ks.slice(i, i + 2).map(one));
