import { NextResponse } from 'next/server';
import {
  effectiveItem,
  normalizeOverrides,
  normalizeSizeTable,
} from '@/lib/cart/effective';
import {
  CATEGORY_LABELS,
  CLOSET_BUCKET,
  ClosetError,
  MAX_PHOTO_BYTES,
  isOwnPhoto,
  isPng,
  parseClothes,
  photoPath,
  type ClosetCategory,
} from '@/lib/closet/closet';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

const LINK_SECONDS = 600;
// 사진 말고 종류, 실측, 구분선이 차지하는 몫
const FORM_OVERHEAD_BYTES = 64 * 1024;

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

interface PurchasedRow {
  id: string;
  selected_size: string;
  overrides: unknown;
  created_at: string;
  product: {
    name: string;
    brand: string;
    category: string;
    images: string[];
    size_table: unknown;
    info_status: 'pending' | 'ready';
  } | null;
}

interface UploadedRow {
  id: string;
  category: ClosetCategory;
  cutout_image_path: string;
  measurements: Record<string, number> | null;
  created_at: string;
}

async function signPhotos(userId: string, rows: UploadedRow[]) {
  const links = new Map<string, string>();
  const paths = rows
    .map((row) => row.cutout_image_path)
    .filter((path) => isOwnPhoto(userId, path));
  if (paths.length === 0) return links;

  const { data, error } = await createAdminClient()
    .storage.from(CLOSET_BUCKET)
    .createSignedUrls(paths, LINK_SECONDS);
  if (error) throw error;
  for (const { path, signedUrl } of data) {
    if (path && signedUrl) links.set(path, signedUrl);
  }
  return links;
}

// 응답 모양은 docs/design/23-closet.md
export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return errorResponse('로그인이 필요합니다.', 401);

    const [purchased, uploaded] = await Promise.all([
      supabase
        .from('cart_items')
        .select(
          'id, selected_size, overrides, created_at, product:products(name, brand, category, images, size_table, info_status)',
        )
        .eq('user_id', user.id)
        .eq('status', 'closet'),
      supabase
        .from('closet_items')
        .select('id, category, cutout_image_path, measurements, created_at')
        .eq('user_id', user.id)
        .eq('source', 'uploaded'),
    ]);
    if (purchased.error) throw purchased.error;
    if (uploaded.error) throw uploaded.error;

    const uploadedRows = uploaded.data as UploadedRow[];
    const links = await signPhotos(user.id, uploadedRows);

    const items = [
      ...(purchased.data as unknown as PurchasedRow[]).flatMap((row) => {
        if (!row.product) return [];
        const effective = effectiveItem(
          {
            selected_size: row.selected_size,
            overrides: normalizeOverrides(row.overrides),
          },
          {
            ...row.product,
            size_table: normalizeSizeTable(row.product.size_table),
          },
        );
        return [
          {
            id: row.id,
            source: 'purchased' as const,
            category: effective.category,
            name: effective.name,
            brand: effective.brand || null,
            image_url: effective.image,
            selected_size: effective.selectedSize || null,
            size_table: effective.sizeTable,
            measurements: null,
            created_at: row.created_at,
          },
        ];
      }),
      ...uploadedRows.map((row) => ({
        id: row.id,
        source: 'uploaded' as const,
        category: row.category,
        name: `내 ${CATEGORY_LABELS[row.category] ?? '옷'}`,
        brand: null,
        image_url: links.get(row.cutout_image_path) ?? null,
        selected_size: null,
        size_table: null,
        measurements: row.measurements,
        created_at: row.created_at,
      })),
    ].sort((a, b) => b.created_at.localeCompare(a.created_at));

    return NextResponse.json({ items });
  } catch (error) {
    console.error('[closet] 조회 실패', error);
    return errorResponse('옷장을 불러오지 못했습니다.', 500);
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return errorResponse('로그인이 필요합니다.', 401);

    const tooBig = '사진이 너무 큽니다. 4MB까지 올릴 수 있습니다.';
    if (
      Number(request.headers.get('content-length')) >
      MAX_PHOTO_BYTES + FORM_OVERHEAD_BYTES
    ) {
      return errorResponse(tooBig, 413);
    }

    const form = await request.formData().catch(() => null);
    const photo = form?.get('photo');
    if (!form || !(photo instanceof File)) {
      return errorResponse('옷 사진을 골라 주세요.', 400);
    }
    if (photo.size > MAX_PHOTO_BYTES) return errorResponse(tooBig, 413);

    const clothes = parseClothes(form.get('category'), form.get('measurements'));
    const bytes = new Uint8Array(await photo.arrayBuffer());
    if (!isPng(bytes)) return errorResponse('PNG 사진만 저장할 수 있습니다.', 400);

    const id = crypto.randomUUID();
    const path = photoPath(user.id, id);
    const bucket = createAdminClient().storage.from(CLOSET_BUCKET);

    const { error: uploadError } = await bucket.upload(path, bytes, {
      contentType: 'image/png',
    });
    if (uploadError) throw uploadError;

    const { error: insertError } = await supabase.from('closet_items').insert({
      id,
      user_id: user.id,
      category: clothes.category,
      cutout_image_path: path,
      measurements: clothes.measurements,
      source: 'uploaded',
    });
    if (insertError) {
      // 기록 없이 사진만 남지 않게 되돌린다
      const { error: undoError } = await bucket.remove([path]);
      if (undoError) console.error('[closet] 올린 사진 되돌리기 실패', undoError);
      throw insertError;
    }

    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    if (error instanceof ClosetError) return errorResponse(error.message, 400);
    console.error('[closet] 등록 실패', error);
    return errorResponse('옷을 저장하지 못했습니다. 다시 시도해 주세요.', 500);
  }
}
