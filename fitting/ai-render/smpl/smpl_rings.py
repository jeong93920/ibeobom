# 옷 윤곽 계산에 쓸 관절 둘레 정점 (SMPL 정점 번호는 몸이 바뀌어도 같아서 한 번만 뽑아 둔다) → web/rings.json
# 관절 번호: 9 등 위, 12 목, 13·14 쇄골, 16·17 어깨, 18·19 팔꿈치, 20·21 손목, 0 골반, 1·2 엉덩이, 4·5 무릎, 7·8 발목
import os, json
import numpy as np
from smpl_sil import load
HERE = os.path.dirname(os.path.abspath(__file__))
out = {}
for sex in ('m', 'f'):
    W = load(sex)['W'].numpy()
    r = lambda a, b, t=0.2: np.nonzero((W[:, a] > t) & (W[:, b] > t))[0].tolist()
    out[sex] = {
        'neckBase': r(12, 9) + r(12, 13) + r(12, 14),   # 목 밑둘레 (옆목점은 여기서 가장 바깥 위쪽)
        'shoulderL': r(16, 13), 'shoulderR': r(17, 14),  # 어깨 관절 둘레 (진동 둘레): 맨 위 바깥이 어깨 끝점
        'elbowL': r(18, 16), 'elbowR': r(19, 17),
        'wristL': r(20, 18), 'wristR': r(21, 19),
        'kneeL': r(4, 1), 'kneeR': r(5, 2), 'ankleL': r(7, 4), 'ankleR': r(8, 5),
    }
    print(sex, {k: len(v) for k, v in out[sex].items()})
json.dump(out, open(os.path.join(HERE, 'web', 'rings.json'), 'w'))
