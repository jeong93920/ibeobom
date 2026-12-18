import { Suspense } from 'react';
import { StateView } from '@/components/ui/StateView';
import FittingRoom from './FittingRoom';

// /fitting-room?items=장바구니 항목 id,… (#19)
// 장바구니에서 고른 옷을 입은 채로 연다.
export default function FittingRoomPage(props: PageProps<'/fitting-room'>) {
  return (
    <main className="mx-auto min-h-[calc(100svh-var(--site-nav-height,0px))] w-full max-w-6xl px-4 pb-10 pt-8 sm:px-8">
      <p className="text-sm font-medium text-[#939BA6]">내 체형 마네킹에 실측대로</p>
      <h1 className="mb-6 mt-1 text-3xl font-bold tracking-tight text-[#0F1217] sm:text-4xl">피팅룸</h1>
      <Suspense fallback={<StateView type="loading" title="피팅룸을 준비하고 있어요" />}>
        <RoomContent {...props} />
      </Suspense>
    </main>
  );
}

async function RoomContent({ searchParams }: PageProps<'/fitting-room'>) {
  const { items } = await searchParams;
  return <FittingRoom initialIds={(Array.isArray(items) ? items[0] : items) ?? ''} />;
}
