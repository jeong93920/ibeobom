import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { Icon } from '@/components/ui/Icon';
import { moveSpot, resizeSpot, type Spot } from '@/lib/fitting/board';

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
  /** 옮기거나 크기를 바꿨을 때 */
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

// 옷을 펼쳐 놓고 끌어서 옮기는 판. 고른 옷은 오른쪽 아래 모서리를 끌어서 크기를 바꾼다.
// 키보드로는 방향키로 옮기고, +와 -로 크기를 바꾸고, Delete로 내린다.
export function CodiBoard({ pieces, selectedId, onSelect, onMove, onRemove }: CodiBoardProps) {
  const board = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; x: number; y: number; spot: Spot } | null>(null);
  const resize = useRef<{ id: string; from: number; spot: Spot } | null>(null);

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
  /** 옷 가운데에서 손가락(마우스)까지의 거리 */
  const reach = (e: PointerEvent, spot: Spot) => {
    const rect = board.current!.getBoundingClientRect();
    return Math.hypot(e.clientX - rect.left - (spot.x / 100) * rect.width, e.clientY - rect.top - (spot.y / 100) * rect.height);
  };
  const onResizeDown = (e: PointerEvent<HTMLButtonElement>, piece: BoardPiece) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    resize.current = { id: piece.id, from: Math.max(1, reach(e, piece.spot)), spot: piece.spot };
  };
  const onResize = (e: PointerEvent<HTMLButtonElement>) => {
    const r = resize.current;
    if (r) onMove(r.id, resizeSpot(r.spot, reach(e, r.spot) / r.from));
  };
  const onResizeEnd = () => {
    resize.current = null;
  };
  const onKey = (e: KeyboardEvent, piece: BoardPiece) => {
    const arrow = ARROWS[e.key];
    if (arrow) onMove(piece.id, moveSpot(piece.spot, ...arrow));
    else if (e.key === '+' || e.key === '=') onMove(piece.id, resizeSpot(piece.spot, 1.1));
    else if (e.key === '-') onMove(piece.id, resizeSpot(piece.spot, 1 / 1.1));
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
              height: `${piece.height * (piece.spot.scale ?? 1)}%`,
              aspectRatio: piece.ratio,
              zIndex: z,
            }}
          >
            <button
              type="button"
              aria-label={`${piece.name}${piece.size ? ` ${piece.size}` : ''}, 끌거나 방향키로 옮기기, 더하기와 빼기로 크기 바꾸기`}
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
                  className="pointer-events-auto absolute -right-4 -top-4 flex h-8 w-8 items-center justify-center bg-[#0F1217] text-white"
                >
                  <Icon name="close" size={14} />
                </button>
                <button
                  type="button"
                  aria-label={`${piece.name} 크기 바꾸기`}
                  onPointerDown={(e) => onResizeDown(e, piece)}
                  onPointerMove={onResize}
                  onPointerUp={onResizeEnd}
                  onPointerCancel={onResizeEnd}
                  onKeyDown={(e) => onKey(e, piece)}
                  className="pointer-events-auto absolute -bottom-4 -right-4 flex h-8 w-8 cursor-nwse-resize touch-none items-center justify-center bg-[#0F1217] text-white"
                >
                  <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M3 8V3h5M13 8v5H8M3 3l10 10" />
                  </svg>
                </button>
                <span className="absolute bottom-0 left-0 max-w-[calc(100%-1rem)] truncate bg-white px-2 py-1 text-[11px] text-[#0F1217]">
                  {piece.size && <b>{piece.size} </b>}
                  {piece.name}
                  <span className="text-[#5E6773]"> · {piece.owned ? '옷장' : '장바구니'}</span>
                </span>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
