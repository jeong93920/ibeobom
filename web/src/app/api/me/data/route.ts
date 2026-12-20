import { NextResponse } from 'next/server';
import { deleteMyData, removeFolder } from '@/lib/me/delete-my-data';
import { createAdminClient } from '@/lib/supabase/admin';
import { removeUserFolder } from '@/lib/fitting-render/store';
import { createClient } from '@/lib/supabase/server';

// 내 옷 사진은 이 비공개 버킷의 `{user_id}/파일이름`에 둔다.
const CLOSET_BUCKET = 'closet-images';

export async function DELETE() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: '로그인이 필요해요.' },
        { status: 401 },
      );
    }

    const { failed } = await deleteMyData({
      async deleteRows(table) {
        const { error } = await supabase
          .from(table)
          .delete()
          .eq('user_id', user.id);
        if (error) throw error;
      },
      async deleteBoughtClothes() {
        const { error } = await supabase
          .from('cart_items')
          .delete()
          .eq('user_id', user.id)
          // 옷장에서 먼저 지운 옷은 'deleted'로 남아 있으므로 같이 지운다
          .in('status', ['closet', 'deleted']);
        if (error) throw error;
      },
      async removeFittingImages() {
        await removeUserFolder(user.id);
      },
      async removePhotos() {
        // 폴더 이름은 로그인한 사용자의 id로만 정해서 남의 사진은 건드릴 수 없다.
        const bucket = createAdminClient().storage.from(CLOSET_BUCKET);
        await removeFolder({
          async list() {
            const { data, error } = await bucket.list(user.id);
            if (error) throw error;
            return data.map((file) => ({
              name: file.name,
              isFolder: file.id === null,
            }));
          },
          async remove(names) {
            const { error } = await bucket.remove(
              names.map((name) => `${user.id}/${name}`),
            );
            if (error) throw error;
          },
        });
      },
    });

    if (failed.length > 0) {
      return NextResponse.json(
        {
          error: `아직 지우지 못한 정보가 있어요: ${failed.join(', ')}. 다시 시도해 주세요.`,
          failed,
        },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: '서버 오류가 발생했어요.' },
      { status: 500 },
    );
  }
}
