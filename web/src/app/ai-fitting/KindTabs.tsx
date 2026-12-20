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

/** 종류 고르기. 칸마다 지금 입은 옷을 보여 줘서, 다른 종류를 보고 있어도 무엇을 입었는지 알 수 있다 */
export function KindTabs({ items, worn, active, onPick, statusOf }: KindTabsProps) {
  return (
    <div role="group" aria-label="옷 종류" className="mb-4 grid grid-cols-3 gap-2">
      {KINDS.map((kind) => {
        const list = items.filter((i) => i.category === kind);
        const wearing = list.find((i) => worn.includes(i.id));
        const img = wearing && (wearing.pickedImage ?? wearing.images[0]);
        const on = kind === active;
        return (
          <button
            key={kind}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(kind)}
            className={`min-w-0 rounded-xl border p-2 text-left transition-colors ${
              on ? 'border-[#0F1217] bg-[#0F1217] text-white' : 'border-[#E2E6EB] bg-white text-[#0F1217] hover:bg-[#F3F5F8]'
            }`}
          >
            <span className="flex items-center justify-between gap-1 text-sm font-semibold">
              {KIND_LABEL[kind]}
              <span className={`text-xs font-normal ${on ? 'text-white/80' : 'text-[#5E6773]'}`}>{list.length}벌</span>
            </span>
            <span className="mt-2 flex items-center gap-2">
              <span className={`h-9 w-9 shrink-0 overflow-hidden rounded-md ${img ? 'bg-white' : `border border-dashed ${on ? 'border-white/50' : 'border-[#C7CDD4]'}`}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {img && <img src={img} alt="" className="h-full w-full object-cover" />}
              </span>
              <span className={`line-clamp-2 min-w-0 text-[11px] leading-4 ${on ? 'text-white/90' : 'text-[#5E6773]'}`}>
                {wearing ? (statusOf(wearing) ?? wearing.name) : '안 입음'}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
