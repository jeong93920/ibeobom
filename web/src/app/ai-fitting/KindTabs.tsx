import { Icon } from '@/components/ui/Icon';
import type { RoomItem } from '@/lib/fitting/room-items';

export type Kind = NonNullable<RoomItem['category']>;
export const KINDS: Kind[] = ['top', 'bottom', 'outer'];
export const KIND_LABEL: Record<Kind, string> = { top: '상의', bottom: '하의', outer: '아우터' };

interface KindTabsProps {
  items: RoomItem[];
  worn: string[];
  active: Kind;
  onPick: (kind: Kind) => void;
  /** 입히는 중이거나 실패한 옷이면 이름 대신 보여 줄 말 */
  statusOf: (item: RoomItem) => string | null;
}

/** 종류 고르기. 탭마다 지금 입은 옷 사진을 보여 줘서, 다른 종류를 보고 있어도 무엇을 입었는지 알 수 있다 */
export function KindTabs({ items, worn, active, onPick, statusOf }: KindTabsProps) {
  return (
    <div role="group" aria-label="옷 종류" className="grid grid-cols-3 border-b border-[#E2E6EB]">
      {KINDS.map((kind) => {
        const list = items.filter((i) => i.category === kind);
        const wearing = list.find((i) => worn.includes(i.id));
        const img = wearing && (wearing.pickedImage ?? wearing.images[0]);
        const status = wearing && statusOf(wearing);
        const on = kind === active;
        return (
          <button
            key={kind}
            type="button"
            aria-pressed={on}
            aria-label={`${KIND_LABEL[kind]} ${list.length}벌, ${wearing ? `입은 옷 ${wearing.name}` : '안 입음'}${status ? `, ${status}` : ''}`}
            onClick={() => onPick(kind)}
            className={`-mb-px flex min-w-0 items-center gap-2.5 border-b-2 pb-3 pt-1 text-left transition-colors ${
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
              <span className={`block text-sm ${on ? 'font-bold' : 'font-medium'}`}>{KIND_LABEL[kind]}</span>
              <span className="block truncate text-xs text-[#5E6773]">{status ?? `${list.length}벌`}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
