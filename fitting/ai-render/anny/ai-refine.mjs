// 윤곽에 맞게 늘여 둔 마네킹 그림(-fit)을 Gemini가 같은 윤곽 그대로 자연스럽게 다시 그리게 한다.
// 기준 사진만 주고 "몸매만 바꿔라"로 시키면 Gemini가 기준 사진의 몸을 거의 그대로 따라 그려서 몸무게 단계가 다 비슷했다.
// 이미 몸 모양이 맞는 그림을 주면 몸을 바꿀 필요가 없고, 늘어난 티(뱃살·가슴·허벅지 입체감)만 새로 그리면 된다.
// node ai-refine.mjs <이름> <성별> <키> <몸무게>  →  fit-smpl/<이름>r-raw.png (그 뒤 ai-fit.mjs <이름>r ... 로 다시 맞춘다)
import { copyFileSync } from 'node:fs';
import { gen } from '../gen.mjs';
const [name, sex, cm, kg] = process.argv.slice(2), base = `fit-smpl/${name}`, bmi = kg / (cm / 100) ** 2;
// ("극도로 마른·저체중" 같은 표현은 Gemini 안전 필터에 걸려 그림이 안 나온다. 마른 정도는 윤곽이 정하게 둔다)
const build = bmi < 17.8 ? 'very thin and bony: a narrow flat chest, visible collarbones, a hint of ribs, a small flat waist, narrow hips, thin stick-like arms and legs with a clear gap between the thighs. It must look clearly skinny, not athletic and not average'
  : bmi < 20.8 ? 'slim and lean: a flat stomach, slender arms and legs, little body fat, lightly built'
  : bmi < 24 ? 'of average build'
  : bmi < 27.5 ? 'slightly overweight: a small soft belly, a softer chest and waist, somewhat thicker thighs'
  : bmi < 31 ? 'overweight: a soft rounded belly, a fuller chest, love handles and thick thighs'
  : 'obese: a large round protruding belly, a soft full chest, love handles, heavy thighs and arms';
await gen({
  images: [`${base}-fit.png`, `${base}-shade.png`], out: `${base}r-raw.png`,
  prompt: `The first image is a photo of a retail display ${sex === 'm' ? 'male' : 'female'} mannequin whose body was digitally stretched to the outline of a ${cm} cm, ${kg} kg ${sex === 'm' ? 'man' : 'woman'}, so its surface shading looks flat and stretched. The second image is a gray 3D render of that same body, showing its real volumes.
Re-render the first image as a natural photo of the same mannequin with this body: ${build}. Keep the silhouette of the first image EXACTLY, pixel for pixel: the same outline, the same width at every height, the same pose, arms, hands, feet, head, position and size in the frame. Change only the surface shading inside the outline so the body volumes look real for this weight (belly, chest, waist, hips, thighs follow the 3D render).
Keep everything else identical to the first image: the same matte light-beige material and color, featureless egg-shaped head, soft studio lighting, plain light-gray background, soft floor shadow, camera and framing. One seamless piece: no seams, no nipples, no face. No clothes, no text.`,
});
for (const k of ['shade', 'mask', 'parts']) copyFileSync(`${base}-${k}.png`, `${base}r-${k}.png`);
