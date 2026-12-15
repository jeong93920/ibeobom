"""몸에 가장 잘 맞는 사이즈 고르기 (AI 기준 그림을 뽑을 사이즈).
상의: 가슴 여유(옷 가슴둘레 - 몸 가슴둘레, cm)가 목표값에 가장 가까운 사이즈. 목표값은 garment.js의 '여유' 구간(8~20cm) 가운데인 14cm에서
  옷 종류마다 조금씩 둔다 (후드·맨투맨처럼 넉넉하게 입는 옷 16, 티셔츠 12). 배 여유가 0 아래(끼임)인 사이즈는 뺀다.
하의: 엉덩이 여유가 목표값에 가장 가까운 사이즈. 허리가 안 잠기는(-1 아래) 사이즈, 허벅지가 몸보다 작은(0 아래) 사이즈,
  엉덩이 여유가 없는 사이즈(일반 허리 2cm 아래, 밴딩 0 아래)는 뺀다. 똑같이 가까우면 넉넉한 쪽.
  허리는 garment.js가 잠기는 높이까지 올려서 걸어 두니(최대 3.5cm), 허리 여유로는 사이즈끼리 차이가 안 난다.
  목표: 일반 허리 5cm, 밴딩 허리 8cm (밴딩은 늘어나서 맞으니 조금 넉넉하게 입는다)
python bestsize.py <outline.json> [목표 cm]"""
import sys
from common import jload

TARGET = {'hood': 16, 'sweat': 16, 'tee': 12}


def best_size(O, target=None):
    rows = []
    for sz, S in O['sizes'].items():
        f = S['fit']
        if 'waist' in f:   # 하의
            t = (8.0 if S['measure'].get('band') else 5.0) if target is None else target; h = f['hip']['ease']
            if f['waist']['ease'] < -1 or f['thigh']['ease'] < 0 or h < (0 if S['measure'].get('band') else 2): continue
            rows.append((abs(h - t), -h, sz, h))   # 똑같이 가까우면 넉넉한 쪽
        else:
            t = 16.0 if target is None else target; ch = f['chest']['ease']
            if f.get('belly', {}).get('ease', 99) < 0: continue
            rows.append((abs(ch - t), -ch, sz, ch))
    return min(rows)[2], [(r[0], r[2], r[3]) for r in rows]


if __name__ == '__main__':
    O = jload(sys.argv[1]); t = float(sys.argv[2]) if len(sys.argv) > 2 else None
    sz, rows = best_size(O, t)
    S0 = next(iter(O['sizes'].values())); what = '엉덩이' if 'waist' in S0['fit'] else '가슴'
    for d, s, e in rows: print(f'{s:4} {what} 여유 {e:+5.1f}cm' + ('  ← 고름' if s == sz else ''))
    print(sz)
