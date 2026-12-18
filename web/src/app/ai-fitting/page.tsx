import AiFitting from './AiFitting';

// 실제 사람 몸 비율 마네킹 3개에 AI로 입힌 옷을 사이즈별로 겹쳐 보는 피팅룸.
// 그림은 미리 만들어 web/public/ai-fitting에 두었다 (만드는 방법은 spike/ai-render 브랜치의 harness).
export default function AiFittingPage() {
  return (
    <main className="mx-auto min-h-[calc(100svh-var(--site-nav-height,0px))] w-full max-w-4xl px-4 py-5">
      <h1 className="mb-3 text-xl font-bold text-[#111111]">피팅룸</h1>
      <AiFitting />
    </main>
  );
}
