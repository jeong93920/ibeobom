// 내 정보 삭제 (F-60). 장바구니와 계정은 지우지 않는다.

export interface MyDataStore {
  deleteRows(table: string): Promise<void>;
  // 장바구니에서 "샀어요"로 옮긴 옷 (cart_items.status = 'closet', #23)
  deleteBoughtClothes(): Promise<void>;
  removePhotos(): Promise<void>;
  // 피팅룸에 저장한 내 마네킹 그림과 입혀 본 옷 그림
  removeFittingImages?(): Promise<void>;
}

const BODY_PROFILE = '체형 정보';

// 다른 정보를 못 지워 실패로 끝나도 체형 정보는 이미 지워졌을 수 있다.
// 그때도 화면의 입력칸을 비워야 다시 저장해서 되살리는 일이 없다.
export function isBodyProfileDeleted(failed: unknown): boolean {
  return Array.isArray(failed) && !failed.includes(BODY_PROFILE);
}

// 하나가 실패해도 나머지는 지운다. 이미 지운 것을 또 지워도 괜찮아서 그대로 다시 시도하면 된다.
export async function deleteMyData(
  store: MyDataStore,
): Promise<{ failed: string[] }> {
  const steps: Array<[label: string, run: () => Promise<void>]> = [
    [BODY_PROFILE, () => store.deleteRows('body_profiles')],
    ['기준 옷 치수', () => store.deleteRows('reference_garments')],
    ['공유 링크', () => store.deleteRows('shares')],
    ['저장한 코디', () => store.deleteRows('looks')],
    ['옷장의 산 옷', () => store.deleteBoughtClothes()],
    [
      '내 옷 사진',
      async () => {
        // 사진을 못 지웠는데 기록만 사라지면 사진이 남은 줄 모르게 되므로 사진이 먼저다.
        await store.removePhotos();
        await store.deleteRows('closet_items');
      },
    ],
  ];

  if (store.removeFittingImages) steps.push(['피팅룸 마네킹 그림', () => store.removeFittingImages!()]);

  const failed: string[] = [];
  for (const [label, run] of steps) {
    try {
      await run();
    } catch (error) {
      console.error(`[me/data] ${label} 삭제 실패`, error);
      failed.push(label);
    }
  }
  return { failed };
}

export interface PhotoFolder {
  list(): Promise<Array<{ name: string; isFolder: boolean }>>;
  remove(names: string[]): Promise<void>;
}

// list()는 한 번에 일부만 주므로 빌 때까지 반복한다.
export async function removeFolder(folder: PhotoFolder): Promise<void> {
  let previous = '';
  for (;;) {
    const entries = await folder.list();
    if (entries.length === 0) return;
    if (entries.some((entry) => entry.isFolder)) {
      throw new Error('사진 폴더 안에 하위 폴더가 있어 모두 지울 수 없습니다.');
    }
    const names = entries.map((entry) => entry.name);
    const current = names.join('\n');
    if (current === previous) throw new Error('사진이 지워지지 않았습니다.');
    previous = current;
    await folder.remove(names);
  }
}
