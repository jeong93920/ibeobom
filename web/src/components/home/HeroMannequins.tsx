// 첫 화면 큰 사진: AI 피팅용으로 만든 마네킹 3개에 옷을 입혀 나란히 세운다 (/ai-fitting 그림 재사용).
// 그림마다 배경 회색이 조금씩 달라서 가장자리를 흐리게 지워 배경에 섞는다.
const LOOKS = [
  { body: 'f160-52', layers: ['sweatp-S', 'sweat-S'] },
  { body: 'm175-70', layers: ['jean-32', 'tee-M'] },
  { body: 'm182-95', layers: ['jean-38', 'sweat-L'] },
];

const FADE_EDGES = {
  maskImage:
    'linear-gradient(to right, transparent, #000 22%, #000 78%, transparent), linear-gradient(to bottom, transparent, #000 12%)',
  maskComposite: 'intersect',
  WebkitMaskComposite: 'source-in',
} as const;

export function HeroMannequins() {
  return (
    <div className="absolute inset-0 flex items-end justify-center">
      {LOOKS.map((look) => (
        <div key={look.body} className="relative -mx-[6%] aspect-[600/1324] h-[88%] sm:-mx-[3%] sm:h-[96%]" style={FADE_EDGES}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/ai-fitting/${look.body}/mannequin.webp`} alt="" className="absolute inset-0 h-full w-full" />
          {look.layers.map((layer) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={layer} src={`/ai-fitting/${look.body}/${layer}.webp`} alt="" className="absolute inset-0 h-full w-full" />
          ))}
        </div>
      ))}
    </div>
  );
}
