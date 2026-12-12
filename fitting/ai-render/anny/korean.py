# 한국인 비율 찾기: 사이즈코리아 8차 조사 기준
#   두신지수(키 ÷ 머리 길이) 7.25 → 마네킹으로 보기 좋게 머리를 키워 6.8을 쓴다, 다리 길이 비율(샅높이 ÷ 키) 0.453
# Anny의 비율 값과 머리 크기·다리 길이 조절값을 바꿔 가며 가장 가까운 조합을 찾는다
import anny, torch, numpy as np, warnings, itertools; warnings.filterwarnings('ignore')
m = anny.Anny(local_changes='default', extrapolate_phenotypes=True)
L, P = m.bone_labels, m.bone_parents
def under(i, r):
    while i >= 0:
        if L[i] in r: return True
        i = P[i]
    return False
idx = m.vertex_bone_indices.numpy(); bw = m.vertex_bone_weights.numpy()
headw = (bw * np.vectorize(lambda b: under(int(b), {'head'}))(idx)).sum(1)
HEAD = ['head-scale-vert-incr', 'head-scale-horiz-incr', 'head-scale-depth-incr']
LEG = ['measure-upperleg-height-incr', 'measure-lowerleg-height-incr']
HEAD_IDX = 6.8
def measure(V):
    z = V[:, :, 2]; x = V[:, :, 0]; y = V[:, :, 1]
    top, bot = z.max(1), z.min(1); H = top - bot
    out = []
    for i in range(V.shape[0]):
        face = (headw > 0.5) & (np.abs(x[i]) < 0.015) & (y[i] < np.median(y[i][headw > 0.5]))
        chin = z[i][face].min()
        mid = (np.abs(x[i]) < 0.01) & (z[i] > bot[i] + 0.3 * H[i]) & (z[i] < bot[i] + 0.6 * H[i])
        crotch = z[i][mid].min() - bot[i]
        out.append((H[i] * 100, H[i] / (top[i] - chin), crotch / H[i]))
    return out
def run(g, prop, combos):
    k = len(combos)
    loc = {n: torch.tensor([c[0] for c in combos], dtype=torch.float32) for n in HEAD}
    loc.update({n: torch.tensor([c[1] for c in combos], dtype=torch.float32) for n in LEG})
    o = m(phenotype_kwargs={'gender': torch.full((k,), g), 'age': torch.full((k,), 2 / 3), 'proportions': torch.full((k,), prop), 'height': torch.full((k,), .4), 'weight': torch.full((k,), .5)}, local_changes_kwargs=loc)
    return measure(o['rest_vertices'].detach().numpy())
for g in [0., 1.]:
    print('남자' if g == 0 else '여자')
    for prop in [0.0, 0.5, 1.0]:
        cm, hi, lr = run(g, prop, [(0., 0.)])[0]
        print(f'  비율 {prop}: 키 {cm:.0f}cm 두신지수 {hi:.2f} 다리비율 {lr:.3f}')
    combos = list(itertools.product(np.linspace(0, 2.5, 26), np.linspace(-1.2, 0.6, 19)))
    for prop in [0.5]:
        res = run(g, prop, combos)
        best = min(zip(combos, res), key=lambda t: ((t[1][1] - HEAD_IDX) / 0.1) ** 2 + ((t[1][2] - 0.453) / 0.005) ** 2)
        (s, l), (cm, hi, lr) = best
        print(f'  → 비율 {prop}, 머리 +{s:.1f}, 다리 {l:+.1f}: 키 {cm:.0f}cm 두신지수 {hi:.2f} 다리비율 {lr:.3f}')
