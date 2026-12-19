import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { Icon } from '@/components/ui/Icon';
import { moveSpot, type Spot } from '@/lib/fitting/board';

export interface BoardPiece {
  id: string;
  name: string;
  size: string;
  owned: boolean;
  src: string;
  /** 배경을 지운 옷이 아니라 상품 사진 그대로 */
  isCard: boolean;
  /** 사진의 가로/세로 */
  ratio: number;
  /** 보드 높이에 대한 % */
  height: number;
  spot: Spot;
}

interface CodiBoardProps {
  /** 뒤에 있을수록 위에 그려진다 */
  pieces: BoardPiece[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onMove: (id: string, spot: Spot) => void;
  onRemove: (id: string) => void;
}

const STEP = 2;
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-STEP, 0],
  ArrowRight: [STEP, 0],
  ArrowUp: [0, -STEP],
  ArrowDown: [0, STEP],
};

// 옷을 펼쳐 놓고 끌어서 옮기는 판. 키보드로는 방향키로 옮기고 Delete로 내린다.
export function CodiBoard({ pieces, selectedId, onSelect, onMove, onRemove }: CodiBoardProps) {
  const board = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; x: number; y: number; spot: Spot } | null>(null);

  // 겹친 순서가 바뀌어도 요소 자리는 그대로 둔다. 자리를 옮기면 끌던 손이 놓인다
  const ordered = pieces.map((piece, i) => ({ piece, z: i + 1 })).sort((a, b) => a.piece.id.localeCompare(b.piece.id));

  const onDown = (e: PointerEvent<HTMLButtonElement>, piece: BoardPiece) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: piece.id, x: e.clientX, y: e.clientY, spot: piece.spot };
    onSelect(piece.id);
  };
  const onDrag = (e: PointerEvent<HTMLButtonElement>) => {
    const from = drag.current;
    const rect = board.current?.getBoundingClientRect();
    if (!from || !rect) return;
    onMove(
      from.id,
      moveSpot(from.spot, ((e.clientX - from.x) / rect.width) * 100, ((e.clientY - from.y) / rect.height) * 100),
    );
  };
  const onEnd = () => {
    drag.current = null;
  };
  const onKey = (e: KeyboardEvent, piece: BoardPiece) => {
    const arrow = ARROWS[e.key];
    if (arrow) onMove(piece.id, moveSpot(piece.spot, ...arrow));
    else if (e.key === 'Delete' || e.key === 'Backspace') onRemove(piece.id);
    else return;
    e.preventDefault();
  };

  return (
    <div
      ref={board}
      role="group"
      aria-label="코디 보드"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onSelect(null);
      }}
      className="relative aspect-[4/5] w-full overflow-hidden bg-[#E3E7EC] bg-[radial-gradient(#C7CDD4_1px,transparent_1px)] [background-size:22px_22px] md:aspect-[6/5]"
    >
      {ordered.map(({ piece, z }) => {
        const selected = piece.id === selectedId;
        return (
          <div
            key={piece.id}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${piece.spot.x}%`,
              top: `${piece.spot.y}%`,
              height: `${piece.height}%`,
              aspectRatio: piece.ratio,
              zIndex: z,
            }}
          >
            <button
              type="button"
              aria-label={`${piece.name}${piece.size ? ` ${piece.size}` : ''}, 끌거나 방향키로 옮기기`}
              aria-pressed={selected}
              onPointerDown={(e) => onDown(e, piece)}
              onPointerMove={onDrag}
              onPointerUp={onEnd}
              onPointerCancel={onEnd}
              onFocus={() => onSelect(piece.id)}
              onKeyDown={(e) => onKey(e, piece)}
              className={`pointer-events-auto block h-full w-full cursor-grab touch-none outline-offset-4 active:cursor-grabbing ${
                selected ? 'outline outline-1 outline-[#0F1217]' : 'outline-none'
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={piece.src}
                alt=""
                draggable={false}
                className={`h-full w-full select-none ${
                  piece.isCard
                    ? 'border-4 border-white bg-white object-cover shadow-[0_8px_18px_rgba(15,18,23,0.18)]'
                    : 'drop-shadow-[0_10px_14px_rgba(15,18,23,0.22)]'
                }`}
              />
            </button>
            {selected && (
              <>
                <button
                  type="button"
                  aria-label={`${piece.name} 보드에서 내리기`}
                  onClick={() => onRemove(piece.id)}
                  className="pointer-events-auto absolute right-0 top-0 flex h-8 w-8 items-center justify-center bg-[#0F1217] text-white"
                >
                  <Icon name="close" size={14} />
                </button>
                <span className="absolute bottom-0 left-0 max-w-full truncate bg-white px-2 py-1 text-[11px] text-[#0F1217]">
                  {piece.size && <b>{piece.size} </b>}
                  {piece.name}
                  <span className="text-[#5E6773]"> · {piece.owned ? '내 옷장' : '장바구니'}</span>
                </span>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
