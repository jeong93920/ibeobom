// AI 마네킹 기준 사진의 손만 자연스럽게 다시 그린다.
// 사진을 뽑을 때 "fingers together"라고 시켰더니 Gemini가 손가락을 한 덩어리로 붙여 노처럼 꾸불꾸불한 손을 그렸다.
// 이 손을 손목에서 잘라 모든 몸무게 단계 사진에 똑같이 붙인다 (smpl_ai.py). 그래서 기준 사진 한 장만 다시 그리면 된다.
// node ai-hands.mjs <이름> <손 참고 사진 이름>  →  fit-smpl/<이름>h-raw.png
import { gen } from '../gen.mjs';
const [name, ref] = process.argv.slice(2);
await gen({
  images: [`fit-smpl/${name}-raw.png`, 'fit-smpl/hands-ref.png'], out: `fit-smpl/${name}h-raw.png`,
  prompt: `Edit the first image, a photo of a retail display mannequin. Replace its two hands (below the wrists) with hands shaped exactly like the mannequin hands in the second image: relaxed, the four fingers gently curled inward with each finger clearly shaped, the thumb resting in front of the index finger, palms facing the thighs.
The new hands must have the same skin color, matte material and soft lighting as the rest of the first mannequin, the same size as its current hands, and hang from the same wrists at the same position.
Do not change anything else in the first image: body, arms, wrists, head, pose, outline, colors, lighting, background, floor shadow, camera and framing stay identical. No highlight, no color overlay, no seams, no text.`,
});
