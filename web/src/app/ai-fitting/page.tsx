import MyFitting from './MyFitting';

// 피팅룸: 마네킹 설정에서 확정한 내 마네킹에 장바구니 옷을 입혀 본다.
// 처음 입히는 옷은 AI(Gemini)가 그 마네킹에 맞춰 그리고, 그림은 저장해 두었다가 다시 쓴다.
export default function AiFittingPage() {
  return (
    <main className="mx-auto min-h-[calc(100svh-var(--site-nav-height,0px))] w-full max-w-4xl px-4 py-5">
      <h1 className="mb-3 text-xl font-bold text-[#111111]">피팅룸</h1>
      <MyFitting />
    </main>
  );
}
