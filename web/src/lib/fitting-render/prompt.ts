// Gemini에 보내는 지시문. 하네스(.spike/smpl/harness/prompts/*-v5.txt)에서 쓰던 것과 같다.
// 그림은 2장: 옷 자리를 회색으로 칠한 초록 마네킹, 상품 사진.
// 선·마스크로 높이를 알려 주면 AI가 무시하고 사진 속 모델 기준으로 그렸다. 그래서 높이는 배꼽·무릎·가랑이 기준 cm로 글에 적는다.

export interface Heights {
  /** 바닥에서 허리선까지 (하의만, cm) */
  waist?: number;
  /** 바닥에서 밑단까지 (cm) */
  hem: number;
}

const TOP = `Image 1 is a mannequin painted flat chroma green, standing straight, front view, on a flat chroma green background. It already wears a flat, untextured placeholder of the garment: a plain colored shape.
Image 2 is the product photo: {desc}. Use only this garment, ignore the person and any other clothes in the photo.

Replace the flat placeholder in image 1 with the real garment from image 2.
- The placeholder is only a guide for position and size. Its flat color is not the final color: paint the real garment fully opaque in the fabric and color of image 2, with natural shading and folds. Nothing of the mannequin shows through the garment.
- Keep the placeholder's exact position and size: neckline, shoulders, sleeve length and width, body width and hem. The bottom hem is exactly the bottom edge of the placeholder and each sleeve ends exactly where the placeholder's sleeve ends. Do not shorten or lengthen it.
- On this mannequin {hem}. The model in the photo may be a different height, so the garment may look longer or shorter than in the photo. That is correct, keep it.
- Regular loose fit: the fabric hangs straight down from the chest and shoulders and fills the whole placeholder width. It does not cling to the body: no chest, abs, nipples or belly shapes show through, only soft vertical folds and a few creases.
- Copy the look of the garment from image 2: fabric, color, neckline, seams, drape and folds.
- Add only this one garment. No trousers, no shoes, no accessories.
- Everything outside the placeholder stays exactly as in image 1: the green head, green hands, green legs, background, lighting and camera do not change. Do not change the color of the mannequin.
- Plain studio lighting, photo-realistic fabric, no text, no outline.`;

const BOTTOM = `Image 1 is a mannequin painted flat chroma green, standing straight, front view, on a flat chroma green background. It already wears a flat, untextured placeholder of the trousers: a plain colored shape.
Image 2 is the product photo: {desc}. Use only these trousers, ignore the person, the top and the shoes in the photo.

Replace the flat placeholder in image 1 with the real trousers from image 2.
- The placeholder is only a guide for position and size. Its flat color is not the final color: paint the real trousers fully opaque in the fabric and color of image 2, with natural shading and folds. Nothing of the mannequin shows through the trousers.
- Keep the placeholder's exact position and size. The top edge of the waistband is exactly the top edge of the placeholder. The hems are exactly the bottom edge of the placeholder. Do not move the waistband up and do not shorten or lengthen the legs.
- On this mannequin {waist}, and {hem}. The model in the photo may be taller, so on this mannequin the trousers may sit lower and look longer than in the photo. That is correct, keep it.
- Copy the look of the trousers from image 2: fabric, color, waistband, drawstring, pockets, seams, drape and folds.
- Add only these trousers. No top, no shoes, no belt, no accessories. The upper body stays bare green.
- Everything outside the placeholder stays exactly as in image 1: the green head, green torso, green arms and hands, green legs and feet, background, lighting and camera do not change. Do not change the color of the mannequin.
- Plain studio lighting, photo-realistic fabric, no text, no outline.`;

const r0 = (v: number) => Math.round(Math.abs(v));

/** 높이 설명. 서 있는 사람의 배꼽은 키의 약 60%, 무릎 가운데는 약 28.5%, 가랑이는 약 47% 높이 */
export function heightText(kind: 'top' | 'bottom', cm: number, h: Heights): { waist: string; hem: string } {
  let waist = '';
  if (kind === 'bottom' && h.waist !== undefined) {
    const d = cm * 0.6 - h.waist;
    waist = `the top edge of the waistband sits about ${r0(d)} cm ${d >= 0 ? 'below' : 'above'} the navel`;
  }
  let hem: string;
  if (kind === 'top') {
    const d = h.hem - cm * 0.47;
    hem = Math.abs(d) >= 2 ? `the bottom hem ends about ${r0(d)} cm ${d >= 0 ? 'above' : 'below'} the crotch` : 'the bottom hem ends at the crotch';
  } else {
    const k = cm * 0.285;
    if (h.hem < 3) hem = 'the hems reach the floor, covering the top of the feet';
    else if (h.hem < 15) hem = `the hems end at the ankles, about ${r0(h.hem)} cm above the floor`;
    else if (Math.abs(h.hem - k) < 2) hem = 'the hems end at the middle of the knee';
    else hem = `the hems end about ${r0(h.hem - k)} cm ${h.hem > k ? 'above' : 'below'} the middle of the knee`;
  }
  return { waist, hem };
}

/**
 * 색상을 고른 옷은 '사진과 같은 색' 문장을 고른 색으로 바꾼다.
 * 문장을 그대로 두고 뒤에 '이 색으로'를 덧붙이면 앞뒤 말이 달라서 Gemini가 그림 없이 답하는 일이 잦았다
 */
const inColor = (base: string, color: string) =>
  base
    .replace('in the fabric and color of image 2', () => `in the fabric of image 2, in the color "${color}"`)
    .replace('from image 2: fabric, color,', 'from image 2: fabric,')
    .replace('- Plain studio lighting', () => `- The garment is sold in several colors. This one is "${color}".\n- Plain studio lighting`);

/**
 * AI가 알아들을 수 있는 색 이름인지 본다. 'CNGR', 'OLNA'처럼 쇼핑몰이 코드로 적은 색은 보내면 아무 색이나 그릴 수 있어서,
 * 이런 옷은 색을 안 고른 것처럼 사진 속 색으로 입힌다
 */
const COLOR_WORDS =
  /[가-힣]|black|white|gr[ae]y|navy|blue|green|yellow|orange|pink|purple|violet|brown|beige|ivory|cream|ecru|khaki|olive|charcoal|burgundy|wine|maroon|silver|gold|mint|lavender|lilac|camel|mocha|coffee|choco|oatmeal|sand|stone|taupe|indigo|denim|coral|peach|mustard|rust|teal|melange|natural|\b(?:red|tan|sky|aqua|rose|plum|lime|nude|bone|oat)\b/i;

export function renderPrompt(kind: 'top' | 'bottom', desc: string, cm: number, h: Heights, color = ''): string {
  const t = heightText(kind, cm, h);
  // 상품 이름은 사용자가 고칠 수 있는 값이라 길이와 글자를 줄여서 넣는다
  const safe = desc.replace(/[\r\n{}]/g, ' ').slice(0, 80).trim() || 'the garment';
  const safeColor = COLOR_WORDS.test(color) ? color.replace(/[\r\n{}"]/g, ' ').slice(0, 40).trim() : '';
  const base = kind === 'top' ? TOP : BOTTOM;
  return (safeColor ? inColor(base, safeColor) : base).replace('{desc}', safe).replace('{waist}', t.waist).replace('{hem}', t.hem);
}
