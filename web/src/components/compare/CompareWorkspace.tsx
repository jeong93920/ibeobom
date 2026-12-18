'use client';

/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  makeBody,
  mannequinShapes,
  viewBox,
  type BodyInput,
  type BodyType,
} from '@ibeobom/fitting';
import {
  buildFittingRoomHref,
  CATEGORY_LABEL,
  formatMeasureText,
  formatSizeDiffText,
  hydrateLookItems,
  mapCartApiToGarments,
  mapClosetApiToGarments,
  serializeSlotToLookItems,
  toggleSlotGarment,
  type CompareSlot,
  type SavedLook,
  type SelectableGarment,
} from '@/lib/looks/compare';

const DEFAULT_BODY_INPUT: BodyInput = {
  heightCm: 170,
  weightKg: 65,
  bodyType: 'normal',
};

const SLOT_LABELS = ['코디 A', '코디 B', '코디 C'];

function createInitialSlots(): CompareSlot[] {
  return [
    { id: 'slot-0', label: SLOT_LABELS[0], items: [] },
    { id: 'slot-1', label: SLOT_LABELS[1], items: [] },
  ];
}

function MiniMannequin({ input }: { input: BodyInput }) {
  const { shapes, svgViewBox } = useMemo(() => {
    const computed = makeBody(input);
    return {
      shapes: mannequinShapes(computed),
      svgViewBox: viewBox(computed),
    };
  }, [input]);

  return (
    <svg
      viewBox={svgViewBox}
      className="h-44 w-auto max-w-full"
      role="img"
      aria-label="마네킹 실루엣"
    >
      {shapes.paths.map((d, index) => (
        <path
          key={index}
          d={d}
          fill="#E7E5E4"
          stroke="#78716C"
          strokeWidth={0.6}
          strokeLinejoin="round"
        />
      ))}
      {shapes.ellipses.map((ellipse, index) => (
        <ellipse
          key={index}
          cx={ellipse.cx}
          cy={ellipse.cy}
          rx={ellipse.rx}
          ry={ellipse.ry}
          fill="#E7E5E4"
          stroke="#78716C"
          strokeWidth={0.6}
        />
      ))}
    </svg>
  );
}

export function CompareWorkspace() {
  const [bodyInput, setBodyInput] = useState<BodyInput>(DEFAULT_BODY_INPUT);
  const [cartGarments, setCartGarments] = useState<SelectableGarment[]>([]);
  const [closetGarments, setClosetGarments] = useState<SelectableGarment[]>([]);
  const [savedLooks, setSavedLooks] = useState<SavedLook[]>([]);

  const [slots, setSlots] = useState<CompareSlot[]>(createInitialSlots);
  const [activeSlotId, setActiveSlotId] = useState<string>('slot-0');
  const [pickerTab, setPickerTab] = useState<'cart' | 'closet'>('cart');

  const [savingSlotId, setSavingSlotId] = useState<string | null>(null);
  const [lookNameInput, setLookNameInput] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(true);
  const [needsLogin, setNeedsLogin] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const allGarments = useMemo(
    () => [...cartGarments, ...closetGarments],
    [cartGarments, closetGarments],
  );

  useEffect(() => {
    let cancelled = false;

    async function loadAll() {
      try {
        const [cartRes, closetRes, bodyRes, looksRes] = await Promise.all([
          fetch('/api/cart', { cache: 'no-store' }),
          fetch('/api/closet', { cache: 'no-store' }),
          fetch('/api/body-profile', { cache: 'no-store' }),
          fetch('/api/looks', { cache: 'no-store' }),
        ]);

        if (cancelled) return;

        if (
          cartRes.status === 401 ||
          closetRes.status === 401 ||
          looksRes.status === 401
        ) {
          setNeedsLogin(true);
          return;
        }

        setNeedsLogin(false);

        if (cartRes.ok) {
          const cartData = await cartRes.json();
          if (!cancelled) {
            setCartGarments(mapCartApiToGarments(cartData.items ?? []));
          }
        }

        if (closetRes.ok) {
          const closetData = await closetRes.json();
          if (!cancelled) {
            setClosetGarments(mapClosetApiToGarments(closetData.items ?? []));
          }
        }

        if (bodyRes.ok) {
          const bodyData = await bodyRes.json();
          if (!cancelled && bodyData.profile) {
            const p = bodyData.profile;
            setBodyInput({
              heightCm: p.height,
              weightKg: p.weight,
              bodyType: (p.body_type ?? 'normal') as BodyType,
              shoulderCm: p.detail_measurements?.shoulder_cm,
              waistCircumferenceCm: p.detail_measurements?.waist_cm,
            });
          }
        }

        if (looksRes.ok) {
          const looksData = await looksRes.json();
          if (!cancelled) {
            setSavedLooks(looksData.looks ?? []);
          }
        }
      } catch {
        if (!cancelled) {
          setErrorMessage('데이터를 불러오는 중 오류가 발생했습니다.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadAll();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeSlot =
    slots.find((slot) => slot.id === activeSlotId) ?? slots[0];

  function handleAddSlot() {
    if (slots.length >= 3) return;
    const nextIndex = slots.length;
    const nextId = `slot-${Date.now()}`;
    setSlots((prev) => [
      ...prev,
      {
        id: nextId,
        label: SLOT_LABELS[nextIndex] ?? `코디 ${nextIndex + 1}`,
        items: [],
      },
    ]);
    setActiveSlotId(nextId);
  }

  function handleRemoveSlot(slotId: string) {
    if (slots.length <= 2) return;
    const nextSlots = slots
      .filter((s) => s.id !== slotId)
      .map((s, idx) => ({
        ...s,
        label: SLOT_LABELS[idx] ?? `코디 ${idx + 1}`,
      }));
    setSlots(nextSlots);
    if (activeSlotId === slotId) {
      setActiveSlotId(nextSlots[0].id);
    }
  }

  function handleToggleGarment(garment: SelectableGarment) {
    setNotice(null);
    setSlots((prev) =>
      prev.map((slot) =>
        slot.id === activeSlot.id
          ? { ...slot, items: toggleSlotGarment(slot.items, garment) }
          : slot,
      ),
    );
  }

  function handleChangeItemSize(
    slotId: string,
    garmentId: string,
    source: string,
    nextSize: string,
  ) {
    setSlots((prev) =>
      prev.map((slot) => {
        if (slot.id !== slotId) return slot;
        return {
          ...slot,
          items: slot.items.map((entry) =>
            entry.garment.id === garmentId && entry.garment.source === source
              ? { ...entry, selectedSize: nextSize }
              : entry,
          ),
        };
      }),
    );
  }

  function handleClearSlot(slotId: string) {
    setSlots((prev) =>
      prev.map((slot) => (slot.id === slotId ? { ...slot, items: [] } : slot)),
    );
  }

  function handleCopyToNextSlot(sourceSlot: CompareSlot) {
    const sourceIndex = slots.findIndex((s) => s.id === sourceSlot.id);
    const targetSlot = slots[(sourceIndex + 1) % slots.length];
    if (!targetSlot) return;

    const clonedItems = sourceSlot.items.map((entry) => ({ ...entry }));
    setSlots((prev) =>
      prev.map((slot) =>
        slot.id === targetSlot.id ? { ...slot, items: clonedItems } : slot,
      ),
    );
    setActiveSlotId(targetSlot.id);
    setNotice(
      `${sourceSlot.label}의 코디를 ${targetSlot.label}로 복사했습니다. 사이즈를 바꿔 비교해 보세요.`,
    );
  }

  async function handleSaveLook(slot: CompareSlot) {
    const trimmed = lookNameInput.trim();
    if (!trimmed) {
      setErrorMessage('저장할 코디 이름을 입력해 주세요.');
      return;
    }
    if (slot.items.length === 0) {
      setErrorMessage('코디에 옷을 1개 이상 입힌 뒤 저장해 주세요.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      const res = await fetch('/api/looks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmed,
          items: serializeSlotToLookItems(slot.items),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error ?? '코디 저장에 실패했습니다.');
        return;
      }
      setSavedLooks((prev) => [data.look, ...prev]);
      setSavingSlotId(null);
      setLookNameInput('');
      setNotice(`"${trimmed}" 코디를 저장했습니다.`);
    } catch {
      setErrorMessage('코디 저장 중 네트워크 오류가 발생했습니다.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleApplySavedLook(look: SavedLook, targetSlotId: string) {
    const { items, missingCount } = hydrateLookItems(look.items, allGarments);
    setSlots((prev) =>
      prev.map((slot) =>
        slot.id === targetSlotId ? { ...slot, items } : slot,
      ),
    );
    setActiveSlotId(targetSlotId);
    const targetLabel =
      slots.find((s) => s.id === targetSlotId)?.label ?? '슬롯';
    if (missingCount > 0) {
      setNotice(
        `"${look.name}" 코디를 ${targetLabel}에 불러왔습니다. (장바구니/옷장에서 삭제된 옷 ${missingCount}개 제외)`,
      );
    } else {
      setNotice(`"${look.name}" 코디를 ${targetLabel}에 불러왔습니다.`);
    }
  }

  async function handleDeleteSavedLook(look: SavedLook) {
    setErrorMessage(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/looks/${look.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setErrorMessage(data.error ?? '코디를 삭제하지 못했습니다.');
        return;
      }
      setSavedLooks((prev) => prev.filter((item) => item.id !== look.id));
      setNotice(`"${look.name}" 코디를 삭제했습니다.`);
    } catch {
      setErrorMessage('코디 삭제 중 오류가 발생했습니다.');
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-[#E5E5E5] bg-white p-8 text-center text-sm text-[#666666]">
        코디 비교 데이터를 불러오는 중...
      </div>
    );
  }

  if (needsLogin) {
    return (
      <div className="rounded-xl border border-[#E5E5E5] bg-white p-8 text-center">
        <p className="text-sm font-medium text-[#111111]">
          나란히 비교와 코디 저장 기능은 로그인 후 사용할 수 있습니다.
        </p>
        <Link
          href="/login"
          className="mt-4 inline-flex rounded-lg bg-[#111111] px-4 py-2 text-sm font-medium text-white hover:bg-[#333333]"
        >
          로그인하러 가기
        </Link>
      </div>
    );
  }

  const pickerList = pickerTab === 'cart' ? cartGarments : closetGarments;

  return (
    <div className="space-y-6">
      {/* 상단 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#111111]">
            나란히 비교 &amp; 코디 저장
          </h1>
          <p className="mt-1 text-sm text-[#666666]">
            같은 옷의 M/L 사이즈를 비교하거나, 서로 다른 코디 2~3개를 나란히 놓고 저장하세요.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {slots.length < 3 && (
            <button
              type="button"
              onClick={handleAddSlot}
              className="rounded-lg border border-[#111111] bg-white px-3 py-1.5 text-xs font-semibold text-[#111111] hover:bg-[#F5F5F5]"
            >
              + 비교 슬롯 추가 ({slots.length}/3)
            </button>
          )}
        </div>
      </div>

      {/* 안내 / 에러 배너 */}
      {notice && (
        <div className="rounded-lg border border-[#D4D4D4] bg-[#FAFAFA] px-4 py-2.5 text-xs text-[#111111]">
          {notice}
        </div>
      )}
      {errorMessage && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {errorMessage}
        </div>
      )}

      {/* 나란히 비교 슬롯 그리드 */}
      <div
        className={`grid grid-cols-1 gap-4 ${
          slots.length === 3 ? 'lg:grid-cols-3' : 'md:grid-cols-2'
        }`}
      >
        {slots.map((slot) => {
          const isActive = slot.id === activeSlot.id;
          const totalPrice = slot.items.reduce(
            (sum, entry) => sum + (entry.garment.price ?? 0),
            0,
          );
          const fittingHref = buildFittingRoomHref(
            slot.items.map((entry) => entry.garment.id),
          );

          return (
            <section
              key={slot.id}
              onClick={() => setActiveSlotId(slot.id)}
              className={`flex flex-col rounded-xl border bg-white p-4 transition ${
                isActive
                  ? 'border-[#111111] ring-1 ring-[#111111]'
                  : 'border-[#E5E5E5] hover:border-[#BDBDBD]'
              }`}
            >
              {/* 슬롯 상단 바 */}
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[#111111]">
                    {slot.label}
                  </span>
                  {isActive && (
                    <span className="rounded-full bg-[#111111] px-2 py-0.5 text-[10px] font-medium text-white">
                      편집 중
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCopyToNextSlot(slot);
                    }}
                    disabled={slot.items.length === 0}
                    className="rounded border border-[#E5E5E5] px-2 py-1 text-[11px] text-[#333333] hover:bg-[#F5F5F5] disabled:opacity-40"
                    title="같은 코디를 옆 슬롯으로 복사해 사이즈만 바꿔 비교할 수 있습니다"
                  >
                    옆 슬롯 복사
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleClearSlot(slot.id);
                    }}
                    disabled={slot.items.length === 0}
                    className="rounded border border-[#E5E5E5] px-2 py-1 text-[11px] text-[#666666] hover:bg-[#F5F5F5] disabled:opacity-40"
                  >
                    비우기
                  </button>
                  {slots.length > 2 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveSlot(slot.id);
                      }}
                      className="rounded border border-[#E5E5E5] px-2 py-1 text-[11px] text-red-600 hover:bg-red-50"
                    >
                      닫기
                    </button>
                  )}
                </div>
              </div>

              {/* 마네킹 + 착용 옷 미리보기 */}
              <div className="flex flex-col items-center gap-3 rounded-lg bg-[#FAFAFA] p-3 sm:flex-row sm:items-start">
                <div className="flex shrink-0 flex-col items-center">
                  <MiniMannequin input={bodyInput} />
                  <span className="mt-1 text-[10px] text-[#666666]">
                    {bodyInput.heightCm}cm · {bodyInput.weightKg}kg
                  </span>
                </div>

                <div className="w-full flex-1 space-y-2">
                  {slot.items.length === 0 ? (
                    <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-[#D4D4D4] bg-white p-3 text-center text-xs text-[#666666]">
                      아래 옷 목록에서 {slot.label}에 입힐 옷을 선택하세요.
                    </div>
                  ) : (
                    slot.items.map(({ garment, selectedSize }) => {
                      const measure = formatMeasureText(
                        garment.sizeTable,
                        selectedSize,
                        garment.category,
                      );
                      const firstSlotMatch = slots[0]?.items.find(
                        (entry) =>
                          entry.garment.id === garment.id &&
                          entry.garment.source === garment.source,
                      );
                      const compareBaseSize =
                        slot.id !== slots[0]?.id &&
                        firstSlotMatch &&
                        firstSlotMatch.selectedSize !== selectedSize
                          ? firstSlotMatch.selectedSize
                          : garment.defaultSize;
                      const diff = formatSizeDiffText(
                        garment,
                        selectedSize,
                        compareBaseSize,
                      );

                      return (
                        <div
                          key={`${garment.source}-${garment.id}`}
                          className="flex items-center gap-2.5 rounded-lg border border-[#E5E5E5] bg-white p-2"
                        >
                          {garment.imageUrl ? (
                            <img
                              src={garment.imageUrl}
                              alt={garment.name}
                              className="h-12 w-12 shrink-0 rounded object-cover"
                            />
                          ) : (
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded bg-[#F0F0F0] text-[10px] text-[#666666]">
                              사진 없음
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <span className="rounded bg-[#F3F3F3] px-1.5 py-0.5 text-[10px] font-medium text-[#555555]">
                                {CATEGORY_LABEL[garment.category]}
                              </span>
                              {garment.brand && (
                                <span className="truncate text-[10px] text-[#666666]">
                                  {garment.brand}
                                </span>
                              )}
                            </div>
                            <p className="truncate text-xs font-medium text-[#111111]">
                              {garment.name}
                            </p>

                            <div className="mt-1 flex items-center gap-2">
                              {garment.availableSizes.length > 0 ? (
                                <select
                                  value={selectedSize}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={(e) =>
                                    handleChangeItemSize(
                                      slot.id,
                                      garment.id,
                                      garment.source,
                                      e.target.value,
                                    )
                                  }
                                  aria-label={`${garment.name} 사이즈 선택`}
                                  className="rounded border border-[#D4D4D4] bg-white px-1.5 py-0.5 text-[11px] font-medium text-[#111111]"
                                >
                                  {garment.availableSizes.map((size) => (
                                    <option key={size} value={size}>
                                      {size}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span className="text-[11px] text-[#666666]">
                                  {selectedSize || '사이즈 정보 없음'}
                                </span>
                              )}

                              {garment.price !== null && (
                                <span className="text-[11px] text-[#666666]">
                                  {garment.price.toLocaleString()}원
                                </span>
                              )}
                            </div>

                            {measure && (
                              <p className="mt-1 text-[10px] text-[#666666]">
                                {measure}
                              </p>
                            )}
                            {diff && (
                              <p className="mt-0.5 text-[10px] font-medium text-[#111111]">
                                {diff}
                              </p>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSlots((prev) =>
                                prev.map((s) =>
                                  s.id === slot.id
                                    ? {
                                        ...s,
                                        items: toggleSlotGarment(
                                          s.items,
                                          garment,
                                        ),
                                      }
                                    : s,
                                ),
                              );
                            }}
                            className="shrink-0 rounded px-1.5 py-1 text-[11px] text-[#666666] hover:bg-[#F5F5F5]"
                            aria-label={`${garment.name} 벗기기`}
                          >
                            ✕
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* 슬롯 하단 요약 및 저장 */}
              <div className="mt-3 flex flex-col gap-2 border-t border-[#EFEFEF] pt-3">
                <div className="flex items-center justify-between text-xs text-[#666666]">
                  <span>착용 {slot.items.length}개</span>
                  <span className="font-semibold text-[#111111]">
                    합계 {totalPrice.toLocaleString()}원
                  </span>
                </div>

                {savingSlotId === slot.id ? (
                  <div
                    className="flex items-center gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="text"
                      value={lookNameInput}
                      onChange={(e) => setLookNameInput(e.target.value)}
                      placeholder="예: 출근용 M 사이즈 코디"
                      maxLength={50}
                      className="min-w-0 flex-1 rounded-lg border border-[#D4D4D4] px-2.5 py-1.5 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleSaveLook(slot)}
                      className="rounded-lg bg-[#111111] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#333333] disabled:opacity-50"
                    >
                      {submitting ? '저장 중' : '확인'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSavingSlotId(null);
                        setLookNameInput('');
                      }}
                      className="rounded-lg border border-[#E5E5E5] px-2.5 py-1.5 text-xs text-[#666666]"
                    >
                      취소
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    {fittingHref && (
                      <Link
                        href={fittingHref}
                        onClick={(e) => e.stopPropagation()}
                        className="flex-1 rounded-lg border border-[#111111] bg-white py-2 text-center text-xs font-semibold text-[#111111] hover:bg-[#F5F5F5]"
                      >
                        피팅룸에서 보기
                      </Link>
                    )}
                    <button
                      type="button"
                      disabled={slot.items.length === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSavingSlotId(slot.id);
                        setLookNameInput(`${slot.label} 조합`);
                      }}
                      className="flex-1 rounded-lg bg-[#111111] py-2 text-xs font-semibold text-white hover:bg-[#333333] disabled:bg-[#CCCCCC]"
                    >
                      이 코디 저장하기
                    </button>
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* 옷 선택 영역 (장바구니 / 내 옷장) */}
      <section className="rounded-xl border border-[#E5E5E5] bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#111111]">
              {activeSlot.label}에 입힐 옷 선택
            </h2>
            <p className="text-xs text-[#666666]">
              옷을 클릭하면 현재 편집 중인 슬롯({activeSlot.label})에 입히거나 벗길 수 있습니다.
            </p>
          </div>

          <div className="flex rounded-lg border border-[#E5E5E5] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setPickerTab('cart')}
              className={`rounded-md px-3 py-1 font-medium ${
                pickerTab === 'cart'
                  ? 'bg-[#111111] text-white'
                  : 'text-[#666666] hover:text-[#111111]'
              }`}
            >
              장바구니 ({cartGarments.length})
            </button>
            <button
              type="button"
              onClick={() => setPickerTab('closet')}
              className={`rounded-md px-3 py-1 font-medium ${
                pickerTab === 'closet'
                  ? 'bg-[#111111] text-white'
                  : 'text-[#666666] hover:text-[#111111]'
              }`}
            >
              내 옷장 ({closetGarments.length})
            </button>
          </div>
        </div>

        {pickerList.length === 0 ? (
          <div className="rounded-lg bg-[#FAFAFA] p-6 text-center text-xs text-[#666666]">
            {pickerTab === 'cart'
              ? '장바구니에 담긴 옷이 없습니다. 먼저 상품을 담아 주세요.'
              : '내 옷장에 등록된 옷이 없습니다.'}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {pickerList.map((garment) => {
              const worn = activeSlot.items.some(
                (entry) =>
                  entry.garment.id === garment.id &&
                  entry.garment.source === garment.source,
              );

              return (
                <button
                  key={`${garment.source}-${garment.id}`}
                  type="button"
                  onClick={() => handleToggleGarment(garment)}
                  className={`flex flex-col rounded-lg border p-2 text-left transition ${
                    worn
                      ? 'border-[#111111] bg-[#FAFAFA] ring-1 ring-[#111111]'
                      : 'border-[#E5E5E5] bg-white hover:border-[#BDBDBD]'
                  }`}
                >
                  <div className="relative mb-2 aspect-square w-full overflow-hidden rounded bg-[#F5F5F5]">
                    {garment.imageUrl ? (
                      <img
                        src={garment.imageUrl}
                        alt={garment.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[11px] text-[#666666]">
                        사진 없음
                      </div>
                    )}
                    {worn && (
                      <span className="absolute right-1.5 top-1.5 rounded bg-[#111111] px-1.5 py-0.5 text-[10px] font-medium text-white">
                        착용 중
                      </span>
                    )}
                  </div>

                  <span className="text-[10px] font-medium text-[#666666]">
                    {CATEGORY_LABEL[garment.category]}
                    {garment.defaultSize ? ` · ${garment.defaultSize}` : ''}
                  </span>
                  <span className="line-clamp-2 text-xs font-medium text-[#111111]">
                    {garment.name}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 저장된 코디 목록 */}
      <section className="rounded-xl border border-[#E5E5E5] bg-white p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#111111]">
            저장된 코디 ({savedLooks.length})
          </h2>
        </div>

        {savedLooks.length === 0 ? (
          <p className="rounded-lg bg-[#FAFAFA] p-6 text-center text-xs text-[#666666]">
            아직 저장된 코디가 없습니다. 위 슬롯에서 옷을 조합한 뒤 &ldquo;이 코디 저장하기&rdquo;를 눌러 보세요.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {savedLooks.map((look) => {
              const lookFittingHref = buildFittingRoomHref(
                look.items.map((item) => item.item_id),
              );

              return (
                <div
                  key={look.id}
                  className="flex flex-col justify-between rounded-lg border border-[#E5E5E5] p-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#111111]">
                        {look.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => handleDeleteSavedLook(look)}
                        className="text-[11px] text-red-600 hover:underline"
                      >
                        삭제
                      </button>
                    </div>
                    <p className="mt-1 text-[11px] text-[#666666]">
                      옷 {look.items.length}개 ·{' '}
                      {new Date(look.created_at).toLocaleDateString('ko-KR')}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {look.items.map((item, idx) => (
                        <span
                          key={`${item.item_id}-${idx}`}
                          className="rounded bg-[#F5F5F5] px-1.5 py-0.5 text-[10px] text-[#555555]"
                        >
                          {CATEGORY_LABEL[
                            item.category === 'outer' ||
                            item.category === 'top' ||
                            item.category === 'bottom'
                              ? item.category
                              : 'other'
                          ]}
                          {item.selected_size ? ` (${item.selected_size})` : ''}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#EFEFEF] pt-2.5">
                    {lookFittingHref && (
                      <Link
                        href={lookFittingHref}
                        className="rounded border border-[#111111] bg-[#111111] px-2 py-1 text-[11px] font-medium text-white hover:bg-[#333333]"
                      >
                        피팅룸에서 보기
                      </Link>
                    )}
                    {slots.map((slot) => (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => handleApplySavedLook(look, slot.id)}
                        className="rounded border border-[#D4D4D4] px-2 py-1 text-[11px] font-medium text-[#111111] hover:bg-[#F5F5F5]"
                      >
                        {slot.label}에 불러오기
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}