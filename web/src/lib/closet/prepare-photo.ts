// 옷 사진을 올리기 전에 브라우저에서 줄이고 배경을 지운다 (#23).
// 캔버스로 새로 그린 PNG만 올려서, 원본에 든 촬영 위치 같은 정보는 서버로 가지 않는다.
import { cropTo, removeSolidBackground, type RgbaImage } from '@ibeobom/fitting';
import { MAX_PHOTO_BYTES } from './closet';

const MAX_SIDE = 1000;

// removeSolidBackground의 tolerance. null이면 배경을 지우지 않는다
export type Strength = 'weak' | 'normal' | 'strong' | 'keep';
const TOLERANCE: Record<Strength, number | null> = {
  weak: 20,
  normal: 38,
  strong: 60,
  keep: null,
};

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('이 브라우저에서는 사진을 처리할 수 없습니다.');
  return { canvas, ctx };
}

export async function readPhoto(file: File): Promise<RgbaImage> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('이 사진은 열 수 없습니다. JPG나 PNG 사진을 골라 주세요.');
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const { canvas, ctx } = makeCanvas(bitmap.width * scale, bitmap.height * scale);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error('사진을 저장할 수 없습니다.')),
      'image/png',
    );
  });
}

export async function makeCutout(
  photo: RgbaImage,
  strength: Strength,
): Promise<Blob> {
  const tolerance = TOLERANCE[strength];
  let result = photo;
  if (tolerance !== null) {
    const { image, box } = removeSolidBackground(photo, { tolerance });
    if (!box) {
      throw new Error('옷까지 모두 지워졌습니다. 더 약하게 지워 보세요.');
    }
    result = cropTo(image, box);
  }

  const { canvas, ctx } = makeCanvas(result.width, result.height);
  ctx.putImageData(
    new ImageData(new Uint8ClampedArray(result.data), result.width, result.height),
    0,
    0,
  );

  // 무늬가 복잡한 사진은 PNG가 커질 수 있어서 올릴 수 있는 크기까지 줄인다
  let png = await toPng(canvas);
  for (let scale = 0.8; png.size > MAX_PHOTO_BYTES && scale > 0.2; scale *= 0.8) {
    const small = makeCanvas(canvas.width * scale, canvas.height * scale);
    small.ctx.drawImage(canvas, 0, 0, small.canvas.width, small.canvas.height);
    png = await toPng(small.canvas);
  }
  return png;
}
