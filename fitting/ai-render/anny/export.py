# Anny 몸을 웹에서 바로 계산할 수 있게 뽑기
# 몸 모양은 성별·몸무게·키에 대해 구간별 선형이라, 기준점 몸 몇 개만 있으면 브라우저에서 섞어서 같은 결과를 낸다.
import anny, roma, torch, json, numpy as np, warnings, sys; warnings.filterwarnings('ignore')
out_dir = sys.argv[1]
m = anny.Anny(local_changes='default', extrapolate_phenotypes=True)
B = m.bone_labels; n = len(B); AGE = 2 / 3  # 2/3 = 젊은 성인
PROP = 0.5  # 보통 비율 (0은 서양 마네킹 같은 이상적 비율)
# 한국인 비율: 사이즈코리아 8차 조사의 두신지수(키÷머리 길이) 7.25(마네킹으로 보기 좋게 머리를 조금 키워 6.8을 씀), 다리 길이 비율(샅높이÷키) 45.3%에 맞춘 값 (korean.py로 찾음)
HEADS = ['head-scale-vert-incr', 'head-scale-horiz-incr', 'head-scale-depth-incr']; LEGS = ['measure-upperleg-height-incr', 'measure-lowerleg-height-incr']
KOREAN = {0: {**{n: 0.5 for n in HEADS}, **{n: -0.5 for n in LEGS}}, 1: {**{n: 0.7 for n in HEADS}, **{n: -0.1 for n in LEGS}}}
def korean(g, k, loc=None):  # 성별 g의 한국인 기본값에 loc를 더한다 (k명 한꺼번에)
    out = {n: torch.full((k,), v) for n, v in KOREAN[int(g)].items()}
    for n, v in (loc or {}).items(): out[n] = out.get(n, torch.zeros(k)) + v
    return out
rv = torch.zeros(n, 3)
rv[B.index('upperarm01.L')] = torch.tensor([0., 43., 0.]); rv[B.index("upperarm01.R")] = torch.tensor([0., -43., 0.])  # 팔 내린 자세 (마네킹처럼 몸에 가깝게)
rv[B.index('upperleg01.L')] = torch.tensor([0., 7., 0.]); rv[B.index("upperleg01.R")] = torch.tensor([0., -7., 0.])  # 다리 모으기 (곧고 나란하게)
rv[B.index('lowerarm01.L')] = torch.tensor([0., 0., 8.]); rv[B.index('lowerarm01.R')] = torch.tensor([0., 0., -8.])
POSE = roma.Rigid(roma.rotvec_to_rotmat(torch.deg2rad(rv)), torch.zeros(n, 3))[None].to_homogeneous()
def body(ph, loc=None):
    k = len(next(iter(ph.values())))
    pp = POSE.expand(k, -1, -1, -1).to(m.template_vertices.dtype)
    ph = {**ph, 'age': torch.full((k,), AGE), 'proportions': torch.full((k,), PROP)}
    o = m(pose_parameters=pp, phenotype_kwargs=ph, local_changes_kwargs=korean(float(ph['gender'][0]), k, loc))
    return o['vertices'].float().numpy(), o['rest_vertices']
G, W, H = [0., 1.], [0., .5, 1.], [0., 1.]
grid = []
for g in G:
    for w in W:
        v, _ = body({'gender': torch.tensor([g, g]), 'weight': torch.tensor([w, w]), 'height': torch.tensor(H)})
        grid += [v[0], v[1]]  # 순서: g, w, h
LOCALS = {'shoulder': 'measure-shoulder-dist-incr', 'bust': 'measure-bust-circ-incr', 'waist': 'measure-waist-circ-incr', 'belly': 'stomach-pregnant-incr',
          'hip': 'measure-hips-circ-incr', 'thigh': 'measure-thigh-circ-incr', 'calf': 'measure-calf-circ-incr', 'upperleg': 'measure-upperleg-height-incr', 'lowerleg': 'measure-lowerleg-height-incr', 'head': 'head-scale-horiz-incr',
          'arm': ['measure-upperarm-circ-incr', 'l-upperarm-fat-incr', 'r-upperarm-fat-incr'], 'forearm': ['l-lowerarm-fat-incr', 'r-lowerarm-fat-incr']}
labs = lambda v: v if isinstance(v, list) else [v]
deltas = []
for g in G:
    ph = {'gender': torch.tensor([g]), 'weight': torch.tensor([.5]), 'height': torch.tensor([.4])}
    v0, _ = body(ph)
    for key, lab in LOCALS.items():
        v1, _ = body(ph, {l: torch.tensor([1.]) for l in labs(lab)}); deltas.append(v1[0] - v0[0])
# 키(cm)·몸무게(kg) 표: 브라우저에서 입력값을 Anny 값으로 바꿀 때 쓴다 (팔 안 내린 기본 자세에서 잼)
a = anny.Anthropometry(m); hs = np.linspace(0, 1, 21); ws = np.linspace(-1, 3, 33); table = {}
for g in G:
    hh, ww = np.meshgrid(hs, ws, indexing='ij'); k = hh.size
    o = m(phenotype_kwargs={'gender': torch.full((k,), g), 'age': torch.full((k,), AGE), 'proportions': torch.full((k,), PROP), 'height': torch.tensor(hh.ravel()), 'weight': torch.tensor(ww.ravel())}, local_changes_kwargs=korean(g, k))
    r = a(o['rest_vertices']); table[int(g)] = {'cm': (r['height'] * 100).reshape(21, 33).tolist(), 'kg': r['mass'].reshape(21, 33).tolist()}
# 기본 범위보다 무거운 몸: 몸무게 값은 WMAX에서 멈추고, 허리·배·엉덩이·허벅지·가슴을 키워서(E) 몸무게를 맞춘다
WMAX = 1.1; ES = np.linspace(0, 2, 9)
EXTRA = {0: {'waist': 1, 'belly': 1, 'hip': .6, 'thigh': .6, 'bust': .4, 'arm': .8, 'forearm': .6}, 1: {'waist': 1, 'belly': .7, 'hip': .7, 'thigh': .7, 'bust': .5, 'arm': .8, 'forearm': .6}}
table2 = {}
for g in G:
    hh, ee = np.meshgrid(hs, ES, indexing='ij'); k = hh.size
    loc = {l: torch.tensor(ee.ravel() * f) for name, f in EXTRA[int(g)].items() for l in labs(LOCALS[name])}
    o = m(phenotype_kwargs={'gender': torch.full((k,), g), 'age': torch.full((k,), AGE), 'proportions': torch.full((k,), PROP), 'height': torch.tensor(hh.ravel()), 'weight': torch.full((k,), WMAX)}, local_changes_kwargs=korean(g, k, loc))
    r = a(o['rest_vertices']); table2[int(g)] = {'cm': (r['height'] * 100).reshape(21, 9).tolist(), 'kg': r['mass'].reshape(21, 9).tolist()}
data = np.concatenate([np.stack(grid), np.stack(deltas)]).astype(np.float32)
data.tofile(f'{out_dir}/body.bin'); m.faces.numpy().astype(np.uint16).tofile(f'{out_dir}/faces.bin')
json.dump({'nv': int(data.shape[1]), 'nf': int(m.faces.shape[0]), 'grid': {'G': G, 'W': W, 'H': H}, 'locals': list(LOCALS), 'tableH': hs.tolist(), 'tableW': ws.tolist(), 'table': table, 'wmax': WMAX, 'tableE': ES.tolist(), 'table2': table2, 'extra': {str(k): v for k, v in EXTRA.items()}}, open(f'{out_dir}/body.json', 'w'))
print('ok', data.shape, round(data.nbytes / 1e6, 1), 'MB', 'faces', tuple(m.faces.shape))
