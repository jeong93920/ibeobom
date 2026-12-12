// Anny 윤곽(회색 음영 그림)을 기준으로 AI가 사진 같은 매장 마네킹을 그리게 한다
import { gen } from '../gen.mjs';
import { readPng } from '../png.mjs';
const [name, style, mode = 'shade'] = process.argv.slice(2); // mode: shade(회색 음영) | mask(초록 윤곽)
const first = mode === 'mask'
  ? 'The first image is a flat green silhouette mask. It defines the EXACT body outline: proportions, belly, shoulders, arm and leg positions, height and position in the frame. Completely repaint it: nothing green may remain.'
  : 'The first image is a gray 3D body render that defines the EXACT body: silhouette, proportions, belly, shoulders, arm and leg positions, height and position in the frame.';
await gen({ images: [`${name}-${mode}.png`, style], prompt: `${first} The second image shows the visual style we want.
Render a photorealistic product photo of a retail display mannequin with EXACTLY the body of the first image: same outline pixel for pixel, same belly size, same stance, same framing and scale. Do not slim or idealize the body.
Style like the second image: smooth seamless matte light-beige mannequin, featureless egg-shaped head with no face, no ears, no nipples, no navel, flat feet with heels on the floor, soft studio lighting, plain white background, soft floor shadow. No clothes.`, out: `${name}-ai-${mode}.png` });
// 윤곽 일치율: Anny 윤곽과 AI 마네킹(배경이 아닌 곳)을 겹쳐 비교
const m = readPng(`${name}-mask.png`), a = readPng(`${name}-ai-${mode}.png`); let inter = 0, uni = 0;
for (let i = 0; i < m.width * m.height; i++) {
  const A = m.data[i * 4 + 1] === 255 && m.data[i * 4] === 0, r = a.data[i * 4], g = a.data[i * 4 + 1], b = a.data[i * 4 + 2];
  const B = !(r > 222 && g > 222 && b > 222) && !(Math.max(r, g, b) - Math.min(r, g, b) < 10 && r > 150); // 흰 배경·옅은 회색 그림자 제외
  if (A && B) inter++; if (A || B) uni++;
}
console.log(`윤곽 일치율(IoU) ${(inter / uni * 100).toFixed(1)}%`);
