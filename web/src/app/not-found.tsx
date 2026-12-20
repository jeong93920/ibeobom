import Link from 'next/link';
import { StateView } from '@/components/ui/StateView';

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-lg px-6 py-16">
      <StateView
        type="empty"
        title="찾는 화면이 없어요"
        description="주소가 바뀌었거나 잘못 입력됐을 수 있어요."
        extra={
          <Link href="/" className="inline-flex h-10 items-center bg-[#0F1217] px-5 text-sm font-semibold text-white hover:bg-[#2D333C]">
            첫 화면으로 가기
          </Link>
        }
      />
    </main>
  );
}
