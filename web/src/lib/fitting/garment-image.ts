// 상품 사진에서 입힐 옷 이미지를 만든다 (#19). 배경 지우기와 단독컷 판별은 fitting/(B)의 함수가 한다.
// 쇼핑몰과 Supabase의 이미지 서버가 다른 사이트에서 읽는 것을 허용해서 브라우저에서 바로 처리한다.
import {
  checkFlatLay,
  contentBox,
  cropTo,
  measureGarmentImage,
  removeSolidBackground,
  type GarmentImageMeasure,
  type RgbaImage,
} from '@ibeobom/fitting';
import type { GarmentCategory } from '../../../../shared/size-types.ts';
import type { RoomItem } from './room-items';

const MAX_SIDE = 600;

export interface GarmentPhoto {
  src: string;
  width: number;
  height: number;
  measure: GarmentImageMeasure;
  /** 쓴 사진의 주소 */
  from: string;
  /** 옷만 찍힌 사진이 아니라서 사람이나 배경이 같이 보일 수 있음 */
  rough: boolean;
}

export type PhotoState =
  | { status: 'loading' }
  | { status: 'ready'; photo: GarmentPhoto }
  /** 옷만 찍힌 사진을 못 찾음. 사용자가 사진을 고른다 */
  | { status: 'choose' }
  | { status: 'error'; message: string };

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('사진을 불러오지 못했어요.'));
    // 목록 썸네일로 이미 받은 이미지는 캐시 때문에 픽셀 읽기가 막힐 수 있어서 주소를 조금 바꾼다
    img.src = `${src}${src.includes('?') ? '&' : '?'}ibb=1`;
  });
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('이 브라우저에서는 사진을 처리할 수 없어요.');
  return { canvas, ctx };
}

async function readPixels(src: string): Promise<RgbaImage> {
  const img = await loadImage(src);
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const { canvas, ctx } = canvasOf(img.naturalWidth * scale, img.naturalHeight * scale);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function toPhoto(garment: RgbaImage, category: GarmentCategory, from: string, rough: boolean): GarmentPhoto {
  const { canvas, ctx } = canvasOf(garment.width, garment.height);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(garment.data), garment.width, garment.height), 0, 0);
  return {
    src: canvas.toDataURL('image/png'),
    width: garment.width,
    height: garment.height,
    measure: measureGarmentImage(garment, category),
    from,
    rough,
  };
}

/** 사용자가 고른 사진 한 장으로 옷 이미지를 만든다 */
export async function cutPhoto(src: string, category: GarmentCategory): Promise<GarmentPhoto> {
  const pixels = await readPixels(src);
  const { flatLay } = checkFlatLay(pixels);
  const { image, box } = removeSolidBackground(pixels);
  if (!box) throw new Error('배경을 지우니 남는 부분이 없어요. 다른 사진을 골라 주세요.');
  return toPhoto(cropTo(image, box), category, src, !flatLay);
}

/** 옷만 찍힌 사진을 앞에서부터 찾아 배경을 지운다. 찾으면 나머지 사진은 받지 않는다 */
export async function preparePhoto(item: RoomItem): Promise<PhotoState> {
  const { category, images, pickedImage } = item;
  if (!category || images.length === 0) return { status: 'error', message: '입힐 사진이 없어요.' };

  try {
    if (item.isCutout) {
      const pixels = await readPixels(images[0]);
      const box = contentBox(pixels);
      if (!box) return { status: 'error', message: '사진에서 옷을 찾지 못했어요.' };
      return { status: 'ready', photo: toPhoto(cropTo(pixels, box), category, images[0], false) };
    }
    if (pickedImage) return { status: 'ready', photo: await cutPhoto(pickedImage, category) };
  } catch (e) {
    return { status: 'error', message: e instanceof Error ? e.message : '사진을 준비하지 못했어요.' };
  }

  let loaded = 0;
  for (const src of images) {
    try {
      const pixels = await readPixels(src);
      loaded += 1;
      const { flatLay, cutout } = checkFlatLay(pixels);
      if (flatLay && cutout.box) {
        return { status: 'ready', photo: toPhoto(cropTo(cutout.image, cutout.box), category, src, false) };
      }
    } catch {
      // 한 장을 못 받아도 다음 사진을 본다
    }
  }
  return loaded > 0 ? { status: 'choose' } : { status: 'error', message: '사진을 불러오지 못했어요.' };
}
