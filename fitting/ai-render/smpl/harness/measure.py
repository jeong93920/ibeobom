"""옷 그림에서 총장·밑단 폭(cm)을 잰다. 같은 방법으로 윤곽(실측으로 계산한 자리)도 재서 비교한다.
총장 = 두 옆목점 가운데 높이 → 가운데 세로줄의 옷 맨 아래 (정면에서 보이는 길이)
밑단 폭 = 맨 아래에서 3cm 위 줄에서 가운데를 지나는 옷 덩어리 폭 (소매는 따로 떨어져 있으면 빼고, 붙어 있으면 들어간다)"""
import numpy as np


def runs_of(r):
    e = np.flatnonzero(np.diff(np.r_[0, r.astype(np.int8), 0])); return list(zip(e[::2], e[1::2] - 1))


def measure(g, body_poly, ppc):
    A = body_poly['anchors']; P = np.array(body_poly['pts'])
    cx = (P[A[0]][0] + P[A[7]][0]) / 2; yH = (P[A[0]][1] + P[A[7]][1]) / 2
    # 맨 아래: 가운데를 지나고 폭이 12cm 넘는 줄 중 가장 아래 (다리 사이 그림자 같은 작은 조각은 무시)
    for y in range(g.shape[0] - 1, int(yH), -1):
        mid = [q for q in runs_of(g[y] > 0.5) if q[0] - 3 <= cx <= q[1] + 3 and (q[1] - q[0]) > 12 * ppc]
        if mid: break
    else:
        return None
    y2 = int(y - 3 * ppc); mid2 = [q for q in runs_of(g[y2] > 0.5) if q[0] - 3 <= cx <= q[1] + 3]
    return {'length': (y - yH) / ppc, 'hem_w': ((mid2[0][1] - mid2[0][0] + 1) / ppc) if mid2 else None}
