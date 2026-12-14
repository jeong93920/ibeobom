"""몸에 가장 잘 맞는 사이즈 고르기 (AI 기준 그림을 뽑을 사이즈).
상의: 가슴 여유(옷 가슴둘레 - 몸 가슴둘레, cm)가 목표값에 가장 가까운 사이즈. 목표값은 garment.js의 '여유' 구간(8~20cm) 가운데인 14cm에서
  옷 종류마다 조금씩 둔다 (후드·맨투맨처럼 넉넉하게 입는 옷 16, 티셔츠 12). 배 여유가 0 아래(끼임)인 사이즈는 뺀다.
하의: 허리 여유가 목표값(2cm)에 가장 가까운 사이즈. 허리가 안 잠기는(-1 아래) 사이즈와 엉덩이·허벅지가 몸보다 작은(0 아래) 사이즈는 뺀다.
  (허리로는 26인 여 160/52가 골반·엉덩이 때문에 28이 된다. 바지는 허리만이 아니라 골반이 들어가야 입을 수 있다)
python bestsize.py <outline.json> [목표 cm]"""
import sys
from common import jload

TARGET = {'hood': 16, 'sweat': 16, 'tee': 12, 'pants': 2}


def best_size(O, target=None):
    rows = []
    for sz, S in O['sizes'].items():
        f = S['fit']
        if 'waist' in f:   # 하의
            t = 2.0 if target is None else target; w = f['waist']['ease']
            if w < -1 or f['hip']['ease'] < 0 or f['thigh']['ease'] < 0: continue
            rows.append((abs(w - t), sz, w))
        else:
            t = 16.0 if target is None else target; ch = f['chest']['ease']
            if f.get('belly', {}).get('ease', 99) < 0: continue
            rows.append((abs(ch - t), sz, ch))
    return min(rows)[1], rows


if __name__ == '__main__':
    O = jload(sys.argv[1]); t = float(sys.argv[2]) if len(sys.argv) > 2 else None
    sz, rows = best_size(O, t)
    what = '허리' if 'waist' in next(iter(O['sizes'].values()))['fit'] else '가슴'
    for d, s, e in rows: print(f'{s:4} {what} 여유 {e:+5.1f}cm' + ('  ← 고름' if s == sz else ''))
    print(sz)
