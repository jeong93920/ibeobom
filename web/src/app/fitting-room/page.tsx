import { PageHeader } from '@/components/ui/PageHeader';
import { Suspense } from 'react';
import { StateView } from '@/components/ui/StateView';
import FittingRoom from './FittingRoom';

// /fitting-room?items=장바구니 항목 id,… (#19)
// 장바구니에서 고른 옷을 보드에 놓은 채로 연다.
export default function FittingRoomPage(props: PageProps<'/fitting-room'>) {
  return (
    <main className="mx-auto min-h-[calc(100svh-var(--site-nav-height,0px))] w-full max-w-6xl px-4 pb-10 pt-8 sm:px-8">
      <PageHeader label="Mix and match" word="Outfit board" title="코디 보드: 담은 옷과 내 옷을 펼쳐 놓고 맞춰 보기" />
      <Suspense fallback={<StateView type="loading" title="코디 보드를 준비하고 있어요" />}>
        <RoomContent {...props} />
      </Suspense>
    </main>
  );
}

async function RoomContent({ searchParams }: PageProps<'/fitting-room'>) {
  const { items } = await searchParams;
  return <FittingRoom initialIds={(Array.isArray(items) ? items[0] : items) ?? ''} />;
}
