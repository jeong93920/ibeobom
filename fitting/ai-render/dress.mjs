import { gen } from './gen.mjs';
const P = {
  waffle: ['https://image.msscdn.net/images/goods_img/20220830/2754627/2754627_1_500.jpg', 'top', 'a long-sleeve waffle-knit button top. Body length 54 cm (short, ends around the waist/top of hips), chest width 40 cm flat (slim fit), sleeves 59 cm'],
  crew: ['https://image.msscdn.net/images/goods_img/20200514/1446348/1446348_17049484666627_500.jpg', 'top', 'a crew-neck long-sleeve t-shirt. Size M: body length about 71 cm (covers the hips), chest width about 54 cm flat (relaxed fit). The reference photo shows it worn by a model; use only the garment, ignore the person'],
  cinch: ['https://img.29cm.co.kr/item/202611/11f1e3e1e29b215aaa2d753fa639a778.jpg', 'bottom', 'washed cinch-back trousers. Size M: total length 105 cm (full length to the ankle), waist width 36.5 cm flat'],
  calf: ['https://img.29cm.co.kr/item/202509/11f0936c94fee886be1789743232b3a9.jpg', 'bottom', 'calf-shirring denim trousers. Size L: total length 107 cm (full length), waist width 42 cm flat (relaxed)'],
};
const rule = `The first image is a fixed reference mannequin (about 170 cm tall, painted flat chroma green). Dress this exact mannequin in the garment shown in the second image.
Rules:
- Keep the mannequin's pose, body shape, size, position in the frame, camera angle, lighting and the white background EXACTLY the same. Do not move, crop or rescale anything.
- Add ONLY this one garment. No other clothes, no shoes, no accessories.
- Reproduce the garment faithfully: same color, fabric texture, pattern, buttons, seams, logos and details as the product photo.
- The garment must look actually worn: natural drape, folds and wrinkles from the body, realistic fabric shadows and contact shadows on the body.
- Garment: `;
const jobs = Object.entries(P).map(([k, [url, cat, desc]]) => gen({ images: ['base-green.png', url], prompt: rule + desc + (cat === 'top' ? '. Leave the legs bare.' : '. Leave the upper body bare.'), out: `green-${k}.png` }).catch((e) => console.log(k, 'FAIL', e.message.slice(0, 150))));
await Promise.all(jobs);
