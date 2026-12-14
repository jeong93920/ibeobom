"""몸에 가장 잘 맞는 사이즈 고르기 (AI 기준 그림을 뽑을 사이즈).
기준: 가슴 여유(옷 가슴둘레 - 몸 가슴둘레, cm)가 목표값에 가장 가까운 사이즈. 목표값은 garment.js의 '여유' 구간(8~20cm) 가운데인 14cm에서
옷 종류마다 조금씩 둔다 (후드·맨투맨처럼 넉넉하게 입는 옷 16, 티셔츠 12). 배 여유가 0 아래(끼임)인 사이즈는 뺀다.
python bestsize.py <outline.json> [목표 cm]"""
import sys
from common import jload

TARGET = {'hood': 16, 'sweat': 16, 'tee': 12}


def best_size(O, target=16.0):
    rows = []
    for sz, S in O['sizes'].items():
        ch = S['fit']['chest']['ease']; be = S['fit'].get('belly', {}).get('ease', 99)
        if be < 0: continue
        rows.append((abs(ch - target), sz, ch))
    return min(rows)[1], rows


if __name__ == '__main__':
    O = jload(sys.argv[1]); t = float(sys.argv[2]) if len(sys.argv) > 2 else 16.0
    sz, rows = best_size(O, t)
    for d, s, ch in rows: print(f'{s:4} 가슴 여유 {ch:+5.1f}cm' + ('  ← 고름' if s == sz else ''))
    print(sz)
