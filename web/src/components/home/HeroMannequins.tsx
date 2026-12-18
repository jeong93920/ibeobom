// 첫 화면 큰 사진: AI 피팅용으로 만든 마네킹 3개에 옷을 입혀 나란히 세운다 (/ai-fitting 그림 재사용).
const LOOKS = [
  { body: 'f160-52', layers: ['sweatp-S', 'sweat-S'], label: '여 160cm' },
  { body: 'm175-70', layers: ['jean-32', 'tee-M'], label: '남 175cm' },
  { body: 'm182-95', layers: ['jean-38', 'sweat-L'], label: '남 182cm' },
];

export function HeroMannequins() {
  return (
    <div className="relative z-10 flex h-full items-end justify-center gap-0 sm:gap-6">
      {LOOKS.map((look) => (
        <div key={look.body} className="relative aspect-[600/1324] h-[92%]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/ai-fitting/${look.body}/mannequin.webp`} alt="" className="absolute inset-0 h-full w-full" />
          {look.layers.map((layer) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={layer} src={`/ai-fitting/${look.body}/${layer}.webp`} alt="" className="absolute inset-0 h-full w-full" />
          ))}
          <span className="absolute bottom-[6%] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-medium text-[#111111]">
            {look.label}
          </span>
        </div>
      ))}
    </div>
  );
}
