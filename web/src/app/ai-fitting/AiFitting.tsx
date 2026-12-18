'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import data from '@/lib/ai-fitting/data.json';
import {
  CATEGORY_LABEL,
  diffText,
  drawOrder,
  fitNote,
  layerSrc,
  measureText,
  nearestBody,
  toggleWorn,
  type Category,
  type FitBody,
  type FitGarment,
} from '@/lib/ai-fitting/fit';

// JSON은 튜플 타입을 몰라서 unknown을 거친다
const BODIES = data.bodies as unknown as FitBody[];
const GARMENTS = data.garments as unknown as FitGarment[];
const chip = 'min-w-9 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors';
const pill = (on: boolean) =>
  `rounded-full px-3 py-1.5 text-xs font-semibold ${
    on ? 'bg-[#111111] text-white' : 'bg-[#F5F5F5] text-[#666666] hover:bg-[#E5E5E5]'
  }`;

type Tab = 'all' | Category;

export default function AiFitting() {
  const [bodyId, setBodyId] = useState(BODIES[1].id);
  const [worn, setWorn] = useState<string[]>(['jean', 'tee']);
  // 사용자가 고른 사이즈. 몸을 바꾸면 그 몸의 추천 사이즈로 돌아간다
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<Tab>('all');
  // 마네킹 설정에 저장한 키·몸무게. 있으면 가장 가까운 마네킹으로 시작한다
  const [saved, setSaved] = useState<{ height: number; weight: number; sex?: 'm' | 'f' } | null>(null);
  const touched = useRef(false);

  useEffect(() => {
    let alive = true;
    fetch('/api/body-profile', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { profile: { height: number; weight: number; detail_measurements?: { mannequin?: { sex?: 'm' | 'f' } } | null } | null } | null) => {
        const p = json?.profile;
        if (!alive || !p) return;
        const sex = p.detail_measurements?.mannequin?.sex;
        setSaved({ height: Number(p.height), weight: Number(p.weight), sex });
        // 그사이 사용자가 직접 마네킹을 골랐으면 바꾸지 않는다
        if (!touched.current) setBodyId(nearestBody(BODIES, Number(p.height), Number(p.weight), sex).id);
      })
      .catch(() => {}); // 로그인 안 했거나 실패하면 기본 마네킹 그대로
    return () => {
      alive = false;
    };
  }, []);

  const sizeOf = (g: FitGarment) => picked[g.id] ?? g.fit[bodyId];
  const layers = useMemo(() => drawOrder(GARMENTS, worn), [worn]);
  const body = BODIES.find((b) => b.id === bodyId)!;
  const shown = GARMENTS.filter((g) => tab === 'all' || g.category === tab);
  const tabs: { key: Tab; label: string }[] = [
    { key: 'all', label: `전체 ${GARMENTS.length}` },
    { key: 'top', label: `상의 ${GARMENTS.filter((g) => g.category === 'top').length}` },
    { key: 'bottom', label: `하의 ${GARMENTS.filter((g) => g.category === 'bottom').length}` },
  ];

  return (
    <div className="md:grid md:grid-cols-2 md:items-start md:gap-8">
      {/* 좁은 화면에서는 마네킹이 위에 붙어 있고 옷 목록만 넘어간다 */}
      <section className="sticky top-[var(--site-nav-height,0px)] z-10 -mx-4 bg-white px-4 pb-3 md:mx-0 md:px-0">
        <div className="relative flex h-[50svh] min-h-72 justify-center overflow-hidden rounded-xl border border-[#E5E5E5] bg-[#D9D9D9] md:h-[calc(100svh-var(--site-nav-height,0px)-9rem)]">
          <div
            role="img"
            aria-label={`${body.label} 마네킹${layers.length ? `, 입은 옷: ${layers.map((g) => `${g.name} ${sizeOf(g)}`).join(', ')}` : ''}`}
            className="relative h-full"
            // 마네킹 그림의 배경 가장자리를 틀 배경색으로 부드럽게 흐린다 (경계선이 보였다)
            style={{
              aspectRatio: '600 / 1324',
              maskImage: 'linear-gradient(to right, transparent, #000 10%, #000 90%, transparent)',
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/ai-fitting/${bodyId}/mannequin.webp`} alt="" className="absolute inset-0 h-full w-full" />
            {layers.map((g) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={g.id} src={layerSrc(bodyId, g.id, sizeOf(g))} alt="" className="absolute inset-0 h-full w-full" />
            ))}
          </div>
          {worn.length > 0 && (
            <Button size="sm" variant="outline" className="absolute bottom-3 right-3" onClick={() => setWorn([])}>
              모두 벗기
            </Button>
          )}
        </div>
      </section>

      <section>
        <p className="mb-2 text-xs font-semibold text-[#666666]">마네킹</p>
        {saved ? (
          <p className="mb-2 text-xs text-[#666666]">
            내 마네킹({saved.height}cm · {saved.weight}kg)에 가장 가까운 건{' '}
            <span className="font-semibold text-[#111111]">{nearestBody(BODIES, saved.height, saved.weight, saved.sex).label}</span>이에요.
          </p>
        ) : (
          <p className="mb-2 text-xs text-[#666666]">
            <Link href="/body-profile" className="font-semibold text-[#111111] underline">
              마네킹 설정
            </Link>
            에 키·몸무게를 저장하면 가장 가까운 마네킹으로 시작해요.
          </p>
        )}
        <div role="group" aria-label="마네킹 고르기" className="mb-4 flex flex-wrap gap-1.5">
          {BODIES.map((b) => (
            <button
              key={b.id}
              type="button"
              aria-pressed={b.id === bodyId}
              onClick={() => {
                touched.current = true;
                setBodyId(b.id);
                setPicked({});
              }}
              className={pill(b.id === bodyId)}
            >
              {b.label}
            </button>
          ))}
        </div>

        <div role="group" aria-label="옷 목록 고르기" className="mb-3 flex gap-1.5">
          {tabs.map(({ key, label }) => (
            <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)} className={pill(tab === key)}>
              {label}
            </button>
          ))}
        </div>

        <ul className="flex flex-col gap-2">
          {shown.map((g) => {
            const on = worn.includes(g.id);
            const size = sizeOf(g);
            const rec = g.fit[bodyId];
            const diff = diffText(g, rec, size);
            return (
              <li key={g.id} className={`rounded-xl border bg-white p-3 ${on ? 'border-[#111111]' : 'border-[#E5E5E5]'}`}>
                <button
                  type="button"
                  onClick={() => setWorn((prev) => toggleWorn(GARMENTS, prev, g.id))}
                  aria-pressed={on}
                  className="flex w-full items-center gap-3 text-left"
                >
                  <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#F5F5F5]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/ai-fitting/thumb-${g.id}.webp`} alt="" className="h-full w-full object-contain" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs text-[#666666]">
                      {CATEGORY_LABEL[g.category]} · {g.brand} · 추천 {rec}
                    </span>
                    <span className="block truncate text-sm font-semibold text-[#111111]">{g.name}</span>
                    <span className={`block text-xs ${on ? 'font-semibold text-[#111111]' : 'text-[#666666]'}`}>
                      {on ? `${size} 입는 중 · 누르면 벗겨요` : '누르면 입혀요'}
                    </span>
                  </span>
                </button>

                {on && (
                  <div className="mt-3 border-t border-[#E5E5E5] pt-3">
                    <div role="group" aria-label={`${g.name} 사이즈`} className="mb-2 flex flex-wrap gap-1.5">
                      {g.sizes.map((s) => (
                        <button
                          key={s}
                          type="button"
                          aria-pressed={s === size}
                          onClick={() => setPicked((prev) => ({ ...prev, [g.id]: s }))}
                          className={`${chip} ${
                            s === size
                              ? 'border-[#111111] bg-[#111111] text-white'
                              : s === rec
                                ? 'border-[#111111] bg-white text-[#111111] hover:bg-[#F5F5F5]'
                                : 'border-[#E5E5E5] bg-white text-[#111111] hover:bg-[#F5F5F5]'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                    <p className="text-xs leading-5 text-[#666666]">{measureText(g, size)}</p>
                    {diff && <p className="text-xs font-semibold leading-5 text-[#111111]">{diff}</p>}
                    <p className="text-xs leading-5 text-[#666666]">{fitNote(g, rec, size)}</p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
