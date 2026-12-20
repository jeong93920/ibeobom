import { Icon } from '@/components/ui/Icon';
import type { RoomItem } from '@/lib/fitting/room-items';

export type Kind = NonNullable<RoomItem['category']>;
export const KINDS: Kind[] = ['top', 'bottom', 'outer'];
export const KIND_LABEL: Record<Kind, string> = { top: '상의', bottom: '하의', outer: '아우터' };
/** 코디 보드에는 가방·신발처럼 종류가 없는 것도 올릴 수 있다 */
export type BoardKind = Kind | 'etc';
const LABEL: Record<BoardKind, string> = { ...KIND_LABEL, etc: '기타' };

interface KindTabsProps<T extends BoardKind> {
  kinds: T[];
  items: RoomItem[];
  worn: string[];
  active: T;
  onPick: (kind: T) => void;
  /** 입히는 중이거나 실패한 옷이면 이름 대신 보여 줄 말 */
  statusOf?: (item: RoomItem) => string | null;
  /** 고른 옷을 부르는 말 (화면을 읽어 주는 기능에서 쓴다) */
  wornLabel?: string;
}

/** 종류 고르기. 탭마다 지금 입은 옷 사진을 보여 줘서, 다른 종류를 보고 있어도 무엇을 입었는지 알 수 있다 */
export function KindTabs<T extends BoardKind>({
  kinds, items, worn, active, onPick, statusOf, wornLabel = '입은 옷',
}: KindTabsProps<T>) {
  // 네 칸이면 좁은 화면에서 글자가 잘려서 사진 아래에 글자를 놓는다
  const stacked = kinds.length > 3;
  return (
    <div role="group" aria-label="옷 종류" className={`grid border-b border-[#E2E6EB] ${stacked ? 'grid-cols-4' : 'grid-cols-3'}`}>
      {kinds.map((kind) => {
        const list = items.filter((i) => (i.category ?? 'etc') === kind);
        const wearing = list.find((i) => worn.includes(i.id));
        const img = wearing && (wearing.pickedImage ?? wearing.images[0]);
        const status = wearing && statusOf?.(wearing);
        const on = kind === active;
        return (
          <button
            key={kind}
            type="button"
            aria-pressed={on}
            aria-label={`${LABEL[kind]} ${list.length}벌, ${wornLabel} ${wearing ? wearing.name : '없음'}${status ? `, ${status}` : ''}`}
            onClick={() => onPick(kind)}
            className={`-mb-px flex min-w-0 items-center border-b-2 pb-3 pt-1 transition-colors ${stacked ? 'flex-col gap-1.5 text-center' : 'gap-2.5 text-left'} ${
              on ? 'border-[#0F1217] text-[#0F1217]' : 'border-transparent text-[#5E6773] hover:text-[#0F1217]'
            }`}
          >
            <span
              className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#F3F5F8] transition-opacity ${
                on ? '' : 'opacity-60'
              }`}
            >
              {img ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={img} alt="" className="h-full w-full object-cover" />
              ) : (
                <Icon name="hanger" size={20} />
              )}
            </span>
            <span className="min-w-0">
              <span className={`block text-sm ${on ? 'font-bold' : 'font-medium'}`}>{LABEL[kind]}</span>
              <span className="block truncate text-xs text-[#5E6773]">{status ?? `${list.length}벌`}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
