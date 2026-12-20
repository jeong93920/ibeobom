'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

// 마네킹 만들기 화면(public/mannequin, SMPL 몸)을 띄우고 값을 주고받는다.
// 화면 안에서 몸을 바꿀 때마다 지금 값과 재 본 치수가 오고, 저장된 값은 처음 한 번 넣어 준다.
// 확정하면 지금 그려진 내 마네킹 그림(PNG)도 같이 넘긴다. 피팅룸은 이 그림 위에 옷을 입힌다.

export interface BuilderBody {
  sex: 'm' | 'f';
  cm: number;
  kg: number;
  u: Record<string, number>;
  bodyType: string | null;
  measures: Record<string, number>;
}

const SEX_LABEL = { m: '남자', f: '여자' } as const;

export function MannequinBuilder({
  initial,
  saving,
  confirmed,
  message,
  onSave,
}: {
  initial: Partial<BuilderBody> | null;
  saving: boolean;
  /** 피팅룸에 쓸 마네킹으로 확정했는지 */
  confirmed: boolean;
  message: { type: 'success' | 'error'; text: string } | null;
  onSave: (body: BuilderBody, png: string) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [body, setBody] = useState<BuilderBody | null>(null);
  const [ready, setReady] = useState(false);
  const readyRef = useRef(false);
  const opened = useRef(false);
  // 안쪽 화면 높이에 맞춰 늘려서 iframe 안에 스크롤이 생기지 않게 한다
  const [height, setHeight] = useState<number | null>(null);
  const shot = useRef<((png: string | null) => void) | null>(null);
  const initialRef = useRef(initial);
  useEffect(() => {
    initialRef.current = initial;
  }, [initial]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      if (e.data?.type === 'ibeobom-ready') {
        readyRef.current = true;
        setReady(true);
        if (initialRef.current) {
          frame.current?.contentWindow?.postMessage(
            { type: 'ibeobom-load', body: initialRef.current },
            window.location.origin,
          );
        }
      }
      if (e.data?.type === 'ibeobom-snapshot-done') {
        shot.current?.(typeof e.data.png === 'string' ? e.data.png : null);
        shot.current = null;
      }
      if (e.data?.type === 'ibeobom-body') {
        setBody(e.data.body as BuilderBody);
        if (typeof e.data.height === 'number') setHeight(e.data.height);
      }
    };
    window.addEventListener('message', onMessage);
    // 준비되기 전에 다른 메뉴에 다녀오면 그사이 온 '준비됐다'는 답을 놓친다. 안쪽 화면을 다시 열어 답을 다시 받는다
    if (opened.current && !readyRef.current && frame.current) frame.current.setAttribute('src', frame.current.src);
    opened.current = true;
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const m = body?.measures;
  // 바꾼 몸이 저장된 값과 다르면 다시 확정해야 AI 피팅에 반영된다
  const changed =
    !!body &&
    !!initial &&
    (body.sex !== initial.sex ||
      body.cm !== initial.cm ||
      body.kg !== initial.kg ||
      JSON.stringify(body.u ?? {}) !== JSON.stringify(initial.u ?? {}));

  const confirm = async () => {
    if (!body) return;
    const png = await new Promise<string | null>((resolve) => {
      shot.current = resolve;
      frame.current?.contentWindow?.postMessage({ type: 'ibeobom-snapshot' }, window.location.origin);
      setTimeout(() => resolve(null), 5000);
    });
    if (png) onSave(body, png);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        {!ready && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-white/80 text-xs text-[#5E6773]">
            마네킹을 불러오는 중이에요 (처음 한 번은 몇 초 걸려요)
          </div>
        )}
        <iframe
          ref={frame}
          src={`/mannequin/index.html?sex=${initial?.sex === 'f' ? 'f' : 'm'}`}
          title="내 마네킹 만들기"
          className="h-[1120px] w-full border-0 min-[701px]:h-[660px]"
          style={height ? { height } : undefined}
        />
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-[#E2E6EB] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-xs leading-5 text-[#5E6773]">
          {body ? (
            <>
              <p className="font-semibold text-[#0F1217]">
                {SEX_LABEL[body.sex]} · {body.cm}cm · {body.kg}kg · {body.bodyType ?? '직접 조절'}
              </p>
              {m && (
                <p>
                  {body.sex === 'f' && m.bust ? `가슴 ${Math.round(m.bust)} · ` : ''}
                  허리 {Math.round(m.waist)}cm (바지 {Math.round(m.waist / 2.54)}인치) · 엉덩이 {Math.round(m.hip)} · 허벅지{' '}
                  {Math.round(m.thigh)} · 팔 {Math.round(m.arm)} · 다리 길이 {Math.round(m.leg)}cm
                </p>
              )}
            </>
          ) : (
            <p>성별, 키·몸무게, 체형을 정해 주세요.</p>
          )}
          {!message && (
            <p className={confirmed && !changed ? 'text-[#0F1217]' : 'font-semibold text-[#0F1217]'}>
              {confirmed && !changed
                ? '확정한 마네킹이에요.'
                : '확정해야 AI 피팅에서 쓸 수 있어요.'}
            </p>
          )}
          {message && (
            <p className={message.type === 'success' ? 'text-[#0F1217]' : 'text-[#DC2626]'}>{message.text}</p>
          )}
        </div>
        <div className="flex shrink-0 gap-2">
          <Link
            href="/ai-fitting"
            className="inline-flex h-10 items-center rounded-lg border border-[#E2E6EB] px-4 text-sm font-semibold text-[#0F1217] hover:bg-[#F3F5F8]"
          >
            AI 피팅 가기
          </Link>
          <button
            type="button"
            disabled={!body || saving}
            onClick={() => void confirm()}
            className="h-10 rounded-lg bg-[#0F1217] px-5 text-sm font-semibold text-white hover:bg-[#262C35] disabled:opacity-40"
          >
            {saving ? '확정하는 중…' : '이 마네킹으로 확정'}
          </button>
        </div>
      </div>
    </div>
  );
}
