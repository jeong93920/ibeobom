'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StateView } from '@/components/ui/StateView';
import { boardSummary } from '@/lib/fitting/board';
import { hasMeasures, outlineMeasures, STANDARD_SIZE, wearMeasures } from '@/lib/fitting-render/measures';
import {
  fittingStart,
  fromCart,
  fromCloset,
  measureText,
  sizesOf,
  toggleWorn,
  type CartEntry,
  type ClosetEntry,
  type RoomItem,
} from '@/lib/fitting/room-items';
import { KIND_LABEL, KINDS, KindTabs, type Kind } from './KindTabs';

// 피팅룸: 마네킹 설정에서 확정한 내 마네킹에 장바구니 옷과 내 옷장의 옷(산 옷, 직접 올린 옷)을 섞어 입힌다.
// 아직 입혀 본 적 없는 옷(사이즈)은 자동으로 Gemini에 맡긴다. 순서는
//   1. 숨겨 둔 마네킹 화면(public/mannequin)이 실측으로 옷 자리를 계산해 초록 마네킹 그림을 만든다
//   2. 서버(/api/fitting/render)가 그 그림과 상품 사진으로 Gemini를 부른다 (하루 상한 있음)
//   3. 마네킹 화면이 받은 그림에서 옷만 오려 내고, 옷 자리를 잘 채웠는지 검사한다 (떨어지면 한 번 더)
//   4. 오린 그림을 저장한다(/api/fitting/layer). 다음부터는 바로 입혀진다

interface FitState {
  version: string;
  mannequin: string;
  layers: Record<string, string>;
  body: { sex: 'm' | 'f'; cm: number; kg: number; u: Record<string, number>; bodyType: string | null };
}

type Job = { state: 'waiting' | 'running' | 'failed'; text: string };
type Phase = 'loading' | 'login' | 'unconfirmed' | 'ready' | 'error';

const chip = 'min-w-9 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors';
// 아래에 그릴수록 먼저
const Z = { bottom: 0, top: 1, outer: 2 } as const;
const SOURCES = [
  { source: 'cart', title: '장바구니' },
  { source: 'closet', title: '내 옷장' },
] as const;
const AUTO_COUNT = 6;
const UPLOAD_NOTICE =
  '직접 올린 옷이에요. AI로 입히려면 배경을 지운 옷 사진을 구글 AI(Gemini)로 보내야 해요. 보내고 입혀 볼까요?';

/** 서버의 layerName과 같은 규칙: {장바구니 id}-{대문자 사이즈의 UTF-8 16진수} */
function layerKey(id: string, size: string): string {
  const hex = Array.from(new TextEncoder().encode(size.trim().toUpperCase()), (b) => b.toString(16).padStart(2, '0')).join('');
  return `${id}-${hex.slice(0, 40)}`;
}

/** 그림을 저장하고 찾을 때 쓰는 사이즈. 실측이 없는 옷은 어느 사이즈든 보통 치수 그림 한 장을 쓴다 */
const drawnSize = (item: RoomItem, size: string) =>
  item.category && hasMeasures(item.category, item.sizeTable, item.name) ? size : STANDARD_SIZE;

/** 저장된 그림 주소를 data URL로 (마네킹 화면에 넘겨 비율 맞추기에 쓴다) */
async function toDataUrl(url: string): Promise<string> {
  if (url.startsWith('data:')) return url;
  const blob = await (await fetch(url)).blob();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('옷 그림을 읽지 못했어요.'));
    r.readAsDataURL(blob);
  });
}

async function readError(res: Response, fallback: string): Promise<string> {
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  return body?.error ?? fallback;
}

type RoomData =
  | { kind: 'login' | 'error' | 'unconfirmed' }
  | { kind: 'ready'; fit: FitState; entries: CartEntry[]; cartOk: boolean; closet: ClosetEntry[]; closetOk: boolean };

async function readRoom(): Promise<RoomData> {
  try {
    const res = await fetch('/api/fitting', { cache: 'no-store' });
    if (res.status === 401) return { kind: 'login' };
    if (!res.ok) return { kind: 'error' };
    const data = (await res.json()) as ({ confirmed: true } & FitState) | { confirmed: false };
    if (!data.confirmed) return { kind: 'unconfirmed' };
    const [cart, closet] = await Promise.all(['/api/cart', '/api/closet'].map((url) => fetch(url, { cache: 'no-store' })));
    const entries = cart.ok ? (((await cart.json()) as { items?: CartEntry[] }).items ?? []) : [];
    // 옷장을 못 불러와도 장바구니 옷은 입혀 볼 수 있게 한다
    const owned = closet.ok ? (((await closet.json().catch(() => null)) as { items?: ClosetEntry[] } | null)?.items ?? []) : [];
    return { kind: 'ready', fit: data, entries, cartOk: cart.ok, closet: owned, closetOk: closet.ok };
  } catch {
    return { kind: 'error' };
  }
}

/** 마네킹이나 장바구니가 바뀌었는지 비교할 값 */
const signature = (room: RoomData) =>
  room.kind === 'ready' ? JSON.stringify([
        room.fit.version,
        room.cartOk,
        room.entries,
        room.closetOk,
        // 올린 사진의 주소는 부를 때마다 바뀌어서 뺀다
        room.closet.map((e) => (e.source === 'uploaded' ? { ...e, image_url: null } : e)),
      ]) : room.kind;

const askedItems = () => new URLSearchParams(window.location.search).get('items') ?? '';

// 다른 메뉴로 가도 Next가 이 화면을 지우지 않고 숨겨 두었다가 그대로 다시 보여 준다(cacheComponents).
// 그사이 마네킹이나 장바구니가 바뀌었으면 key를 바꿔 처음부터 다시 띄운다
export default function MyFitting() {
  const [round, setRound] = useState(0);
  const restart = useCallback(() => setRound((r) => r + 1), []);
  return <Room key={round} onStale={restart} />;
}

function Room({ onStale }: { onStale: () => void }) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [fit, setFit] = useState<FitState | null>(null);
  const [items, setItems] = useState<RoomItem[]>([]);
  const [sizes, setSizes] = useState<Record<string, string>>({});
  const [worn, setWorn] = useState<string[]>([]);
  const [kind, setKind] = useState<Kind>('top');
  const [missing, setMissing] = useState(0);
  const [closetFailed, setClosetFailed] = useState(false);
  const [jobs, setJobs] = useState<Record<string, Job>>({});
  const [removing, setRemoving] = useState<string | null>(null);
  const [genReady, setGenReady] = useState(false);
  const [bases, setBases] = useState<Record<string, string>>({});
  const [fitLabels, setFitLabels] = useState<Record<string, Record<string, string>>>({});

  const gen = useRef<HTMLIFrameElement>(null);
  const waiters = useRef(new Map<string, (data: Record<string, unknown>) => void>());
  const queue = useRef<{ item: RoomItem; size: string }[]>([]);
  const busy = useRef(false);
  const fitRef = useRef<FitState | null>(null);
  const genReadyRef = useRef(false);
  // 처음 불러온 내용. 화면으로 돌아왔을 때 지금 서버 내용과 비교한다
  const loaded = useRef<Promise<{ room: RoomData; asked: string }> | null>(null);
  const baseRef = useRef<Record<string, string>>({});
  // 사진을 구글 AI로 보내도 된다고 동의한, 직접 올린 옷
  const agreed = useRef(new Set<string>());

  const setJob = (key: string, job: Job | null) =>
    setJobs((prev) => {
      const next = { ...prev };
      if (job) next[key] = job;
      else delete next[key];
      return next;
    });

  /** 숨긴 마네킹 화면에 일을 시키고 답을 기다린다 */
  const ask = useCallback((type: string, payload: Record<string, unknown>, timeout = 30000) => {
    const id = `${type}-${Math.random().toString(36).slice(2)}`;
    return new Promise<Record<string, unknown>>((resolve, reject) => {
      const timer = setTimeout(() => {
        waiters.current.delete(id);
        reject(new Error('마네킹 화면이 응답하지 않아요.'));
      }, timeout);
      waiters.current.set(id, (data) => {
        clearTimeout(timer);
        if (typeof data.error === 'string') reject(new Error(data.error));
        else resolve(data);
      });
      gen.current?.contentWindow?.postMessage({ type, id, ...payload }, window.location.origin);
    });
  }, []);

  /** 지금 몸에 맞는 추천 사이즈 (AI는 이 사이즈만 그린다) */
  const pickBase = useCallback(
    async (item: RoomItem) => {
      if (baseRef.current[item.id]) return baseRef.current[item.id];
      const kind = item.category === 'bottom' ? 'bottom' : 'top';
      const list = sizesOf(item.sizeTable)
        .map((size) => ({ size, m: outlineMeasures(item.category!, item.sizeTable, size, item.name) }))
        .filter((x) => x.m);
      if (!list.length) return null;
      const r = await ask('ibeobom-pick', { kind, list });
      const size = typeof r.size === 'string' ? r.size : list[0].size;
      baseRef.current[item.id] = size;
      setBases((prev) => ({ ...prev, [item.id]: size }));
      if (r.labels && typeof r.labels === 'object') setFitLabels((prev) => ({ ...prev, [item.id]: r.labels as Record<string, string> }));
      return size;
    },
    [ask],
  );

  const saveLayer = useCallback(async (item: RoomItem, size: string, layer: string) => {
    const f = fitRef.current!;
    const key = layerKey(item.id, size);
    const saved = await fetch('/api/fitting/layer', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: f.version, cartItemId: item.id, size, layer }),
    });
    if (!saved.ok) throw new Error(await readError(saved, '옷 그림을 저장하지 못했어요.'));
    const { url } = (await saved.json()) as { url: string | null };
    if (url) {
      setFit((prev) => (prev ? { ...prev, layers: { ...prev.layers, [key]: url } } : prev));
      if (fitRef.current) fitRef.current = { ...fitRef.current, layers: { ...fitRef.current.layers, [key]: url } };
    }
    return url;
  }, []);

  /** 추천 사이즈를 AI로 입힌다 */
  const aiRender = useCallback(
    async (item: RoomItem, size: string, key: string) => {
      const kind = item.category === 'bottom' ? 'bottom' : 'top';
      const m = wearMeasures(item.category!, item.sizeTable, size, item.name)!;
      setJob(key, { state: 'running', text: '옷 자리를 계산하는 중…' });
      const prep = await ask('ibeobom-prep', { kind, m });
      let best: { layer: string; cover: number } | null = null;
      for (let attempt = 1; attempt <= 2; attempt++) {
        setJob(key, { state: 'running', text: attempt === 1 ? 'AI가 옷을 입히는 중… (보통 15~30초)' : '한 번 더 입혀 보는 중…' });
        // 구글 쪽이 바쁘다고 하면(429, 1분에 부를 수 있는 양이 적다) 조금씩 더 기다렸다 다시 부른다
        let res: Response | null = null;
        for (let wait = 0; wait < 4; wait++) {
          res = await fetch('/api/fitting/render', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ cartItemId: item.id, fill: prep.fill, heights: prep.heights, cm: prep.cm, sendPhoto: agreed.current.has(item.id) }),
          });
          if (res.status !== 429 || (await res.clone().text()).includes('다 썼어요')) break;
          setJob(key, { state: 'running', text: '입히려는 옷이 많아서 잠깐 기다리는 중…' });
          await new Promise((r) => setTimeout(r, 20000 * (wait + 1)));
          setJob(key, { state: 'running', text: 'AI가 옷을 입히는 중… (보통 15~30초)' });
        }
        if (!res || !res.ok) throw new Error(res ? await readError(res, '옷을 입히지 못했어요.') : '옷을 입히지 못했어요.');
        const { raw } = (await res.json()) as { raw: string };
        setJob(key, { state: 'running', text: '옷만 오려 내는 중…' });
        // prep을 만든 id로 오린다 (마네킹 화면이 그때 계산한 옷 자리를 기억한다)
        const cut = await ask('ibeobom-cut', { prepId: prep.id, raw });
        if (!best || Number(cut.cover) > best.cover) best = { layer: String(cut.layer), cover: Number(cut.cover) };
        if (cut.pass) break;
      }
      if (!best || best.cover < 0.6) throw new Error('AI가 옷을 제자리에 그리지 못했어요. 다시 시도해 주세요.');
      await saveLayer(item, size, best.layer);
      return best.layer;
    },
    [ask, saveLayer],
  );

  const renderOne = useCallback(
    async (item: RoomItem, size: string) => {
      const f = fitRef.current;
      if (!f || !item.category) return;
      const key = layerKey(item.id, size);
      const m = wearMeasures(item.category, item.sizeTable, size, item.name);
      if (!m) {
        setJob(key, { state: 'failed', text: '담은 사이즈의 실측이 없어요. 옷을 누르고 다른 사이즈를 골라 주세요.' });
        return;
      }
      const kind = item.category === 'bottom' ? 'bottom' : 'top';
      try {
        setJob(key, { state: 'running', text: '맞는 사이즈를 찾는 중…' });
        const base = (await pickBase(item)) ?? size;
        const baseKey = layerKey(item.id, base);
        // 1. 추천 사이즈 그림: 저장된 게 있으면 쓰고, 없으면 AI로 입힌다
        let baseLayer: string;
        const baseUrl = fitRef.current?.layers[baseKey];
        if (baseUrl) baseLayer = await toDataUrl(baseUrl);
        else {
          if (base !== size) setJob(key, { state: 'running', text: `내 몸에 맞는 ${base}를 먼저 AI가 입히는 중… (보통 15~30초)` });
          baseLayer = await aiRender(item, base, base === size ? key : baseKey);
          if (base !== size) setJob(baseKey, null);
        }
        // 2. 다른 사이즈는 실측 비율대로 늘이거나 줄인다 (AI를 다시 부르지 않는다)
        if (base !== size) {
          setJob(key, { state: 'running', text: `${base} 그림을 실측 비율대로 맞추는 중…` });
          const mBase = outlineMeasures(item.category, item.sizeTable, base, item.name);
          const scaled = await ask('ibeobom-scale', { kind, mBase, m, layer: baseLayer });
          await saveLayer(item, size, String(scaled.layer));
        }
        setJob(key, null);
      } catch (err) {
        setJob(key, { state: 'failed', text: err instanceof Error ? err.message : '옷을 입히지 못했어요.' });
        // 하루 상한에 걸리면 남은 옷도 못 하니 줄을 비운다
        if (err instanceof Error && err.message.includes('다 썼어요')) {
          for (const q of queue.current.splice(0)) setJob(layerKey(q.item.id, q.size), { state: 'failed', text: err.message });
        }
      }
    },
    [ask, pickBase, aiRender, saveLayer],
  );

  const pump = useCallback(async () => {
    if (busy.current || !genReadyRef.current) return;
    const next = queue.current.shift();
    if (!next) return;
    busy.current = true;
    try {
      await renderOne(next.item, next.size);
    } finally {
      busy.current = false;
      void pump();
    }
  }, [renderOne]);

  /** 아직 그림이 없는 옷이면 입히기 줄에 넣는다. 직접 올린 옷은 사진을 보내도 되는지 먼저 물어보고, 거절하면 false */
  const ensure = useCallback(
    (item: RoomItem, picked: string) => {
      const size = drawnSize(item, picked);
      const key = layerKey(item.id, size);
      if (!item.category || fitRef.current?.layers[key]) return true;
      if (queue.current.some((q) => layerKey(q.item.id, q.size) === key)) return true;
      if (item.isCutout && !agreed.current.has(item.id)) {
        if (!window.confirm(UPLOAD_NOTICE)) return false;
        agreed.current.add(item.id);
      }
      queue.current.push({ item, size });
      setJob(key, { state: 'waiting', text: '입힐 차례를 기다리는 중…' });
      void pump();
      return true;
    },
    [pump],
  );

  // 숨긴 마네킹 화면의 답
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== gen.current?.contentWindow || !e.data) return;
      const d = e.data as Record<string, unknown>;
      if (d.type === 'ibeobom-ready' && fitRef.current) {
        // 저장한 몸을 다 그렸다는 답을 받은 뒤에만 옷 자리와 추천 사이즈를 계산한다
        // (전에는 1.5초만 기다려서, 느릴 때 기본 몸으로 계산해 추천 사이즈가 달라졌다)
        ask('ibeobom-load', { body: fitRef.current.body })
          .then(() => {
            genReadyRef.current = true;
            setGenReady(true);
            void pump();
          })
          .catch(() => setPhase('error'));
      }
      if (typeof d.id === 'string' && typeof d.type === 'string' && d.type.endsWith('-done')) {
        const w = waiters.current.get(d.id);
        waiters.current.delete(d.id);
        w?.(d);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [ask, pump]);

  // 마네킹 화면이 준비되면 옷마다 추천 사이즈와 사이즈별 핏을 계산해 둔다 (AI는 부르지 않는다)
  useEffect(() => {
    if (!genReady) return;
    (async () => {
      for (const i of items) if (i.category) await pickBase(i).catch(() => null);
    })();
  }, [genReady, items, pickBase]);

  const load = useCallback(async () => {
    const asked = askedItems();
    const room = await readRoom();
    const seen = { room, asked };
    if (room.kind !== 'ready') {
      setPhase(room.kind);
      return seen;
    }
    const { fit: data, entries, cartOk, closet, closetOk } = room;
    fitRef.current = data;
    setFit(data);
    const list = [...entries.map(fromCart), ...closet.map(fromCloset).filter((i) => i.category)];
    setItems(list);
    setSizes(Object.fromEntries(list.map((i) => [i.id, i.savedSize])));
    // /ai-fitting?items=장바구니 항목 id,… 로 열면 고른 옷을 입혀 둔다. 없으면 종류마다 첫 옷
    const start = fittingStart(list, asked.split(','), AUTO_COUNT);
    setWorn(start.worn);
    // 입고 시작하는 옷이 있는 종류를 먼저 편다
    const has = (k: Kind, ids?: string[]) => list.some((i) => i.category === k && (!ids || ids.includes(i.id)));
    setKind(KINDS.find((k) => has(k, start.worn)) ?? KINDS.find((k) => has(k)) ?? 'top');
    setMissing(cartOk && closetOk ? start.missing : 0);
    setClosetFailed(!closetOk);
    setPhase('ready');
    // 담아 둔 사이즈로 아직 안 입혀 본 옷은 자동으로 입힌다
    // 장바구니에 옷이 많으면 하루 상한을 금방 쓰니, 6벌만 (입혀 둔 옷, 고르고 온 옷부터) 자동으로 입히고 나머지는 누를 때 입힌다
    for (const id of start.auto) {
      const item = list.find((i) => i.id === id);
      if (item) ensure(item, item.savedSize);
    }
    return seen;
  }, [ensure]);

  useEffect(() => {
    const first = loaded.current;
    if (!first) {
      loaded.current = load();
      loaded.current.catch(() => setPhase('error'));
      return;
    }
    // 숨겨졌다가 다시 보일 때: 바뀐 게 없으면 고른 사이즈와 입은 옷을 그대로 둔다
    let hidden = false;
    (async () => {
      const seen = await first;
      const now = signature(await readRoom());
      const asked = askedItems();
      if (!hidden && (now !== signature(seen.room) || (asked && asked !== seen.asked))) onStale();
    })().catch(() => {});
    return () => {
      hidden = true;
    };
  }, [load, onStale]);

  /** 장바구니에서 뺀다 (장바구니 화면의 삭제와 같은 요청) */
  const remove = async (item: RoomItem) => {
    if (!window.confirm(`'${item.name}'을(를) 장바구니에서 삭제할까요?`)) return;
    setRemoving(item.id);
    try {
      const res = await fetch(`/api/cart/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'deleted' }),
      });
      if (!res.ok) throw new Error(await readError(res, '삭제하지 못했어요. 다시 시도해 주세요.'));
      queue.current = queue.current.filter((q) => q.item.id !== item.id);
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      setWorn((prev) => prev.filter((id) => id !== item.id));
      // 여기서 뺀 것은 이미 화면에 반영했으니, 다른 메뉴에 다녀와도 처음부터 다시 띄우지 않는다
      loaded.current = loaded.current!.then((seen) =>
        seen.room.kind === 'ready'
          ? { ...seen, room: { ...seen.room, entries: seen.room.entries.filter((e) => e.id !== item.id) } }
          : seen,
      );
    } catch (err) {
      window.alert(err instanceof Error ? err.message : '삭제하지 못했어요. 다시 시도해 주세요.');
    } finally {
      setRemoving(null);
    }
  };

  if (phase === 'loading') return <StateView type="loading" title="AI 피팅을 준비하는 중이에요" />;
  if (phase === 'error') return <StateView type="error" title="AI 피팅을 불러오지 못했어요" actionLabel="다시 시도" onAction={() => location.reload()} />;
  if (phase === 'login')
    return (
      <StateView
        type="empty"
        title="로그인이 필요합니다"
        description="로그인하고 내 마네킹을 확정하면 장바구니 옷을 입혀 볼 수 있어요."
        extra={
          <Link href="/" className="inline-flex h-9 items-center rounded-lg bg-[#0F1217] px-4 text-xs font-semibold text-white">
            로그인하러 가기
          </Link>
        }
      />
    );
  if (phase === 'unconfirmed' || !fit)
    return (
      <StateView
        type="empty"
        title="마네킹부터 정해 주세요"
        description="마네킹 설정에서 내 몸을 만들고 '이 마네킹으로 확정'을 누르면, 그 마네킹에 장바구니 옷을 입혀 볼 수 있어요."
        extra={
          <Link href="/body-profile" className="inline-flex h-9 items-center rounded-lg bg-[#0F1217] px-4 text-xs font-semibold text-white">
            마네킹 설정하러 가기
          </Link>
        }
      />
    );

  const sizeOf = (i: RoomItem) => sizes[i.id] ?? i.savedSize;
  const layers = items
    .filter((i) => worn.includes(i.id) && i.category)
    .sort((a, b) => Z[a.category!] - Z[b.category!])
    .map((i) => ({ item: i, url: fit.layers[layerKey(i.id, drawnSize(i, sizeOf(i)))] }))
    .filter((l) => l.url);
  const wearable = items.filter((i) => i.category);
  const shown = wearable.filter((i) => i.category === kind);
  const summary = boardSummary(wearable.filter((i) => worn.includes(i.id)));
  // 링크로만 담아서 아직 가격을 모르는 옷은 0원으로 저장돼 있다
  const noPrice = items.some((i) => worn.includes(i.id) && i.category && i.source === 'cart' && !i.price);
  const notReady = items.filter((i) => !i.category);
  const running = Object.entries(jobs).some(([key, j]) => j.state !== 'failed' && items.some((i) => key.startsWith(i.id)));

  return (
    <div className="md:grid md:grid-cols-2 md:items-start md:gap-8">
      <section className="sticky top-[var(--site-nav-height,0px)] z-10 -mx-4 bg-white px-4 pb-3 md:mx-0 md:px-0">
        <div className="relative flex h-[50svh] min-h-72 justify-center overflow-hidden rounded-xl border border-[#E2E6EB] bg-[#E3E3E3] md:h-[calc(100svh-var(--site-nav-height,0px)-9rem)]">
          <div
            role="img"
            aria-label={`내 마네킹${layers.length ? `, 입은 옷: ${layers.map((l) => `${l.item.name} ${sizeOf(l.item)}`).join(', ')}` : ''}`}
            className="relative h-full"
            // 마네킹 그림 배경과 틀 배경의 경계가 보이지 않게 좌우 가장자리를 흐린다
            style={{ aspectRatio: '768 / 1344', maskImage: 'linear-gradient(to right, transparent, #000 12%, #000 88%, transparent)' }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={fit.mannequin} alt="" className="absolute inset-0 h-full w-full" />
            {layers.map((l) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={l.item.id} src={l.url} alt="" className="absolute inset-0 h-full w-full" />
            ))}
          </div>
          {running && (
            <p className="absolute left-3 top-3 bg-white/90 px-3 py-1 text-xs font-semibold text-[#0F1217]">
              옷을 입히는 중이에요
            </p>
          )}
          {worn.length > 0 && (
            <button
              type="button"
              className="absolute bottom-3 right-3 rounded-lg border border-[#E2E6EB] bg-white px-3 py-1.5 text-xs font-semibold"
              onClick={() => setWorn([])}
            >
              모두 벗기
            </button>
          )}
        </div>
        {/* 옷 자리 계산용 (보이지 않음) */}
        <iframe
          ref={gen}
          src={`/mannequin/index.html?sex=${fit.body.sex}`}
          title="옷 입히기 준비"
          aria-hidden
          tabIndex={-1}
          className="pointer-events-none fixed left-0 top-0 h-[700px] w-[900px] opacity-0"
          style={{ zIndex: -1 }}
        />
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-xs text-[#5E6773]">
            확정한 내 마네킹 ({fit.body.sex === 'f' ? '여자' : '남자'} · {fit.body.cm}cm · {fit.body.kg}kg)
          </p>
          <Link href="/body-profile" className="text-xs font-semibold text-[#0F1217] underline">
            마네킹 바꾸기
          </Link>
        </div>
        {!genReady && wearable.length > 0 && <p className="mb-2 text-xs text-[#5E6773]">옷 입힐 준비를 하는 중이에요…</p>}

        {missing > 0 && (
          <p role="status" className="mb-2 text-xs text-[#666666]">
            고른 옷 중 {missing}벌은 장바구니와 내 옷장에 없어서 입히지 못했어요.
          </p>
        )}

        {closetFailed && (
          <p role="status" className="mb-2 text-xs text-[#666666]">
            내 옷장을 불러오지 못해서 장바구니 옷만 보여요.
          </p>
        )}

        {wearable.length === 0 && (
          <StateView
            type="empty"
            title="장바구니에 입혀 볼 옷이 없어요"
            description="무신사나 29CM 상품을 담으면 여기서 내 마네킹에 입혀 볼 수 있어요."
            extra={
              <Link href="/add" className="inline-flex h-9 items-center rounded-lg bg-[#0F1217] px-4 text-xs font-semibold text-white">
                링크로 담기
              </Link>
            }
          />
        )}

        {wearable.length > 0 && (
          <>
            <KindTabs
              items={wearable}
              worn={worn}
              active={kind}
              onPick={setKind}
              statusOf={(i) => {
                const job = jobs[layerKey(i.id, drawnSize(i, sizeOf(i)))];
                return job ? (job.state === 'failed' ? '입히지 못했어요' : '입히는 중…') : null;
              }}
            />
            <p className="mb-4 flex items-baseline justify-between gap-2 border-b border-[#E2E6EB] pb-3 text-xs text-[#5E6773]">
              <span>
                입은 옷 {summary.buying + summary.owned}벌{summary.owned > 0 && ` · 가진 옷 ${summary.owned}벌`}
              </span>
              <span>
                새로 사는 금액 <b className="text-sm text-[#0F1217]">{summary.total.toLocaleString('ko-KR')}원</b>
                {noPrice && ' (가격을 모르는 옷 제외)'}
              </span>
            </p>
            {shown.length === 0 && (
              <p className="rounded-xl border border-dashed border-[#C7CDD4] p-6 text-center text-xs leading-5 text-[#5E6773]">
                입혀 볼 {KIND_LABEL[kind]}가 아직 없어요.{' '}
                <Link href="/add" className="font-semibold text-[#0F1217] underline">
                  링크로 담기
                </Link>
              </p>
            )}
            {SOURCES.map(({ source, title }) => {
              const list = shown.filter((i) => i.source === source);
              if (!list.length) return null;
              return (
                <section key={source} aria-label={`${title} ${KIND_LABEL[kind]}`} className="mb-5">
                  <h2 className="mb-2 text-xs font-semibold text-[#0F1217]">
                    {title} <span className="font-normal text-[#5E6773]">{list.length}</span>
                  </h2>
              <ul className="flex flex-col gap-2">
                {list.map((i) => {
                  const size = sizeOf(i);
                  const measured = hasMeasures(i.category!, i.sizeTable, i.name);
                  const key = layerKey(i.id, drawnSize(i, size));
                  const has = !!fit.layers[key];
                  const job = jobs[key];
                  const on = worn.includes(i.id);
                  const img = i.pickedImage ?? i.images[0];
                  return (
                    <li key={i.id} className={`rounded-xl border bg-white p-3 ${on ? 'border-[#0F1217]' : 'border-[#E2E6EB]'}`}>
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          aria-pressed={on}
                          onClick={() => {
                            const draw = !has && !job;
                            if (draw && !ensure(i, size)) return;
                            // 고르고 왔지만 아직 안 그린 옷은 벗기지 않고 바로 입힌다
                            if (!(draw && on)) setWorn((prev) => toggleWorn(items, prev, i.id));
                          }}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#F3F5F8]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            {img && <img src={img} alt="" className="h-full w-full object-cover" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs text-[#5E6773]">
                              {i.isCutout ? '직접 올린 옷' : `${i.brand} · ${i.source === 'closet' ? '산' : '담은'} 사이즈 ${i.savedSize}`}
                            </span>
                            <span className="block truncate text-sm font-semibold text-[#0F1217]">{i.name}</span>
                            <span className={`block text-xs ${on ? 'font-semibold text-[#0F1217]' : 'text-[#5E6773]'}`}>
                              {job ? (job.state === 'failed' ? '입히지 못했어요' : job.text) : !has ? (i.isCutout ? '누르면 사진을 구글 AI로 보내 입혀요 (처음 한 번 15~30초)' : '누르면 AI가 입혀요 (처음 한 번 15~30초)') : on ? `${!measured ? `${STANDARD_SIZE} ` : i.isCutout ? '' : `${size} `}입는 중 · 누르면 벗겨요` : '누르면 입혀요'}
                            </span>
                          </span>
                        </button>
                        {i.source === 'cart' && (
                          <button
                            type="button"
                            disabled={removing === i.id}
                            onClick={() => void remove(i)}
                            aria-label={`${i.name} 장바구니에서 삭제`}
                            className="shrink-0 px-1 py-0.5 text-xs text-[#5E6773] underline hover:text-[#0F1217] disabled:opacity-50"
                          >
                            삭제
                          </button>
                        )}
                      </div>
                      {job?.state === 'failed' && (
                        <div className="mt-2 flex items-center justify-between gap-2 text-xs text-[#DC2626]">
                          <span>{job.text}</span>
                          <button type="button" className="shrink-0 font-semibold text-[#0F1217] underline" onClick={() => ensure(i, size)}>
                            다시 입히기
                          </button>
                        </div>
                      )}
                      {on && (
                        <div className="mt-3 border-t border-[#E2E6EB] pt-3">
                          {/* 직접 올린 옷은 사이즈가 하나라 고를 것이 없다 */}
                          <div role="group" aria-label={`${i.name} 사이즈`} className="mb-2 flex flex-wrap gap-1.5 empty:hidden">
                            {(i.isCutout ? [] : sizesOf(i.sizeTable)).map((s) => (
                              <button
                                key={s}
                                type="button"
                                aria-pressed={s === size}
                                onClick={() => {
                                  setSizes((prev) => ({ ...prev, [i.id]: s }));
                                  ensure(i, s);
                                }}
                                className={`${chip} ${
                                  s === size ? 'border-[#0F1217] bg-[#0F1217] text-white' : 'border-[#E2E6EB] bg-white text-[#0F1217] hover:bg-[#F3F5F8]'
                                }`}
                              >
                                {s}
                                {bases[i.id] === s && <span className="ml-1 font-normal">추천</span>}
                              </button>
                            ))}
                          </div>
                          {!measured && (
                            <p className="text-xs leading-5 text-[#5E6773]">
                              <span className="font-semibold text-[#0F1217]">실측이 없어서 보통 치수로 입혀요.</span> 기장과 품은 실제와 다를 수 있어요.{' '}
                              {i.source === 'cart' && (
                                <Link href="/cart" className="font-semibold text-[#0F1217] underline">
                                  장바구니에서 실측 넣기
                                </Link>
                              )}
                            </p>
                          )}
                          {measured && (
                            <p className="text-xs leading-5 text-[#5E6773]">
                              {measureText(i.sizeTable, size) ?? '실측이 없어요'}
                              {fitLabels[i.id]?.[size] && <span className="font-semibold text-[#0F1217]"> · 내 몸에 {fitLabels[i.id][size]}</span>}
                            </p>
                          )}
                          {bases[i.id] && !i.isCutout && (
                            <div className="text-xs leading-5 text-[#5E6773]">
                              {/* 코디 보드의 추천은 내 기준 옷과 비교한 것이라 여기와 다를 수 있다 */}
                              <p>
                                <span className="font-semibold text-[#0F1217]">추천 사이즈 {bases[i.id]} · 내 몸 기준</span> (코디 보드는 내 기준 옷과 비교해서 다를 수 있어요)
                              </p>
                              <p>AI는 {bases[i.id]}만 입히고, 다른 사이즈는 실측 비율대로 늘이거나 줄여서 보여 줘요.</p>
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
                </section>
              );
            })}
          </>
        )}

        {notReady.length > 0 && (
          <div className="mt-4 rounded-xl border border-[#E2E6EB] bg-[#F3F5F8]/60 p-3 text-xs text-[#5E6773]">
            <p className="mb-1 font-semibold text-[#0F1217]">정보를 채워야 입힐 수 있는 옷 {notReady.length}벌</p>
            <p>
              옷 종류를 몰라서 입히지 못했어요.{' '}
              <Link href="/cart" className="font-semibold text-[#0F1217] underline">
                장바구니에서 정보 채우기
              </Link>
            </p>
          </div>
        )}
        <p className="mt-4 text-xs leading-5 text-[#939BA6]">
          처음 입히는 옷은 AI가 내 마네킹에 맞춰 그려서 15~30초 걸려요. 한 번 입힌 옷은 저장돼서 다음부터 바로 보여요.
        </p>
      </section>
    </div>
  );
}
