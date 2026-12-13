export function MeasurementGuide() {
  return (
    <div className="rounded-lg border border-[#E5E5E5] bg-[#FAFAFA] p-3">
      <p className="mb-2 text-xs font-semibold text-[#111111]">
        세부 치수 재는 위치 안내
      </p>

      <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
        <svg
          viewBox="0 0 140 160"
          className="h-36 w-32 shrink-0 rounded-md bg-white p-1 ring-1 ring-[#E5E5E5]"
          role="img"
          aria-label="어깨너비와 허리둘레 측정 위치 안내 그림"
        >
          {/* 머리 */}
          <ellipse
            cx="70"
            cy="22"
            rx="12"
            ry="14"
            fill="#F5F5F5"
            stroke="#A3A3A3"
            strokeWidth="1.5"
          />
          {/* 목·상체 윤곽 */}
          <path
            d="M63,36 L63,43 L34,50 L24,96 L35,99 L43,66 L47,104 L42,148 L98,148 L93,104 L97,66 L105,99 L116,96 L106,50 L77,43 L77,36 Z"
            fill="#F5F5F5"
            stroke="#A3A3A3"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />

          {/* 1. 어깨너비 표시선 */}
          <line
            x1="34"
            y1="50"
            x2="106"
            y2="50"
            stroke="#111111"
            strokeWidth="2"
            strokeDasharray="3 2"
          />
          <circle cx="34" cy="50" r="2.8" fill="#111111" />
          <circle cx="106" cy="50" r="2.8" fill="#111111" />
          <text
            x="70"
            y="45"
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="700"
            fill="#111111"
          >
            ① 어깨너비
          </text>

          {/* 2. 허리둘레 표시선 */}
          <path
            d="M46,102 Q70,111 94,102"
            fill="none"
            stroke="#2563EB"
            strokeWidth="2.2"
          />
          <path
            d="M46,102 Q70,95 94,102"
            fill="none"
            stroke="#2563EB"
            strokeWidth="1.4"
            strokeDasharray="3 2"
          />
          <text
            x="70"
            y="122"
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="700"
            fill="#2563EB"
          >
            ② 허리둘레
          </text>
        </svg>

        <ul className="flex flex-col gap-2 text-xs leading-relaxed text-[#666666]">
          <li>
            <strong className="text-[#111111]">① 어깨너비 (30~60cm)</strong>
            <br />
            양쪽 어깨 끝 뼈 사이의 직선 거리를 측정합니다. 평소 잘 맞는 티셔츠의
            어깨 봉제선 간격을 재어 넣어도 됩니다.
          </li>
          <li>
            <strong className="text-[#2563EB]">② 허리둘레 (50~140cm)</strong>
            <br />
            배꼽 바로 위, 허리에서 가장 가는 부분을 줄자로 수평하게 한 바퀴 둘러
            측정합니다. (인치 × 2.54 = cm)
          </li>
        </ul>
      </div>
    </div>
  );
}