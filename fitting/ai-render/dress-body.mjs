import { gen } from './gen.mjs';
const [body] = process.argv.slice(2);
const P = {
  waffle: ['https://image.msscdn.net/images/goods_img/20220830/2754627/2754627_1_500.jpg', 'top', 'a long-sleeve waffle-knit button top, FREE size: body length 54 cm, chest width 40 cm flat (slim, stretchy), sleeves 59 cm'],
  crew: ['https://image.msscdn.net/images/goods_img/20200514/1446348/1446348_17049484666627_500.jpg', 'top', 'a crew-neck long-sleeve t-shirt, size M: body length about 71 cm, chest width about 54 cm flat. The reference photo shows it worn by a model; use only the garment, ignore the person'],
  cinch: ['https://img.29cm.co.kr/item/202611/11f1e3e1e29b215aaa2d753fa639a778.jpg', 'bottom', 'washed cinch-back trousers, size M: total length 105 cm, waist width 36.5 cm flat'],
  calf: ['https://img.29cm.co.kr/item/202509/11f0936c94fee886be1789743232b3a9.jpg', 'bottom', 'calf-shirring denim trousers, size L: total length 107 cm, waist width 42 cm flat'],
};
const rule = `The first image is a fixed reference mannequin painted flat chroma green. Dress this exact mannequin in the garment shown in the second image.
Rules:
- Keep the mannequin's pose, body shape, size, position in the frame, camera angle, lighting and the white background EXACTLY the same. Do not move, crop, rescale or reshape the body.
- Add ONLY this one garment. No other clothes, no shoes, no accessories.
- Reproduce the garment faithfully: same color, fabric texture, pattern, buttons, seams and details as the product photo.
- The garment is a fixed real size, so it must fit THIS body realistically: if the body is larger than the garment, it stretches tight, rides up or pulls; if smaller, it hangs loose. Natural drape, folds and realistic shadows.
- Garment: `;
const entries = Object.entries(P);
for (let i = 0; i < entries.length; i += 2) {
  await Promise.all(entries.slice(i, i + 2).map(([k, [url, cat, desc]]) =>
    gen({ images: [`${body}-green.png`, url], prompt: rule + desc + (cat === 'top' ? '. Leave the legs bare.' : '. Leave the upper body bare.'), out: `${body}-${k}.png` })
      .catch((e) => console.log(k, 'FAIL', e.message.slice(0, 100)))));
}
