# SMPL 몸을 키·몸무게로 만들고, Anny 윤곽과 같은 틀(768x1344, 1344px = 2m, 발바닥 y=1290)로 정면 그림을 뽑는다
# 로컬 비교 전용. SMPL 모델 파일은 라이선스상 남에게 줄 수 없으니 이 폴더 밖으로(git, 사이트) 내보내지 않는다
# python smpl_sil.py <m|f> <키cm> <몸무게kg> <출력 이름>
#   → 이름-shade.png (회색 음영), 이름-mask.png (초록 윤곽), 이름-parts.png (팔은 빨강, 나머지 몸은 초록, 겹치면 노랑)
import sys, glob, os, pickle, types, numpy as np, torch
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
DENSITY = 980  # Anny와 같은 값 (kg/m^3)
NB = 16        # 맞출 체형 값 개수 (앞쪽 16개면 키·몸무게 맞추기에 충분)


# 원본 파일은 파이썬2 시절 chumpy·scipy 객체로 저장돼 있다. 두 라이브러리 없이 숫자만 꺼낸다
class Stub:
    def __init__(self, *a, **k): self._args = a
    def __setstate__(self, s):
        if isinstance(s, dict): self.__dict__.update(s)
        else: self._state = s

class Loader(pickle.Unpickler):
    def find_class(self, mod, name):
        if mod.startswith('chumpy') or mod.startswith('scipy'): return Stub
        return super().find_class(mod, name)

def arr(o):
    if isinstance(o, np.ndarray): return o
    d = getattr(o, '__dict__', {})
    if 'indptr' in d:  # scipy 희소 행렬 (csc)
        shape = d.get('_shape') or d.get('shape'); out = np.zeros(shape)
        for j in range(shape[1]):
            for k in range(d['indptr'][j], d['indptr'][j + 1]): out[d['indices'][k], j] = d['data'][k]
        return out
    for key in ('x', 'r', 'a'):
        if key in d: return arr(d[key])
    raise ValueError(f'숫자를 못 꺼냄: {type(o)} {list(d)[:8]}')

def load(sex, nb=NB):
    files = [f for f in glob.glob(os.path.join(HERE, '**', '*.pkl'), recursive=True) if f'_{sex}_' in os.path.basename(f)]
    if not files: sys.exit(f'{HERE} 아래에 SMPL {sex} 모델(.pkl)이 없음')
    with open(files[0], 'rb') as fh: d = Loader(fh, encoding='latin1').load()
    t = lambda k: torch.tensor(arr(d[k]), dtype=torch.float64)
    return {'v': t('v_template'), 'sd': t('shapedirs')[:, :, :nb], 'pd': t('posedirs'), 'J': t('J_regressor'),
            'W': t('weights'), 'f': torch.tensor(np.asarray(d['f'], dtype=np.int64)), 'par': np.asarray(arr(d['kintree_table']))[0].astype(int)}

def rod(r):  # 축-각 → 회전행렬
    a = r.norm() + 1e-12; k = r / a
    K = torch.tensor([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]], dtype=r.dtype)
    return torch.eye(3, dtype=r.dtype) + torch.sin(a) * K + (1 - torch.cos(a)) * K @ K

def forward(M, beta, pose=None, hs=None):
    v = M['v'] + M['sd'] @ beta
    if hs is not None:  # 머리 크기: 머리 관절을 중심으로 머리 쪽 점들을 키운다 (목은 가중치만큼 서서히)
        jh = M['J'][15] @ v
        v = v + M['W'][:, 15:16] * (hs - 1) * (v - jh)
    if pose is None: return v
    J = M['J'] @ v; R = [rod(p) for p in pose]
    v = v + M['pd'] @ torch.cat([(r - torch.eye(3, dtype=r.dtype)).reshape(-1) for r in R[1:]])
    G = []
    for i in range(24):
        T = torch.eye(4, dtype=v.dtype); T[:3, :3] = R[i]; T[:3, 3] = J[i] - (J[M['par'][i]] if i else 0)
        G.append(T if i == 0 else G[M['par'][i]] @ T)
    G = torch.stack([g - torch.cat([torch.zeros(4, 3, dtype=v.dtype), (g @ torch.cat([J[i], torch.zeros(1, dtype=v.dtype)]))[:, None]], 1) for i, g in enumerate(G)])
    T = torch.einsum('vj,jab->vab', M['W'], G)
    v = torch.einsum('vab,vb->va', T, torch.cat([v, torch.ones(len(v), 1, dtype=v.dtype)], 1))[:, :3]
    return curl_hands(M, v) if CURL else v

# 손: SMPL에는 손가락 관절이 없어 손가락이 쫙 펴져 있다. 마네킹 손처럼 손가락을 손바닥 쪽으로 살짝 말아 준다.
# 손 관절(22, 23)보다 KNUCK 만큼 앞부터 손가락 길이를 따라 일정하게 굽힌다 (끝으로 갈수록 많이, 원호를 따라).
CURL, KNUCK, KAPPA, SQUEEZE = True, 0.015, 7.0, 0.35  # KAPPA: 1m당 굽는 각(라디안), 손가락 8cm면 끝이 약 30도. SQUEEZE: 손가락 사이를 모으는 정도
def curl_hands(M, v):
    J = M['J'] @ v; out = v.clone()
    for wr, hd in [(20, 22), (21, 23)]:
        w = M['W'][:, hd]; sel = w > 0.3
        d = J[hd] - J[wr]; d = d / d.norm()
        P = v[sel] - J[hd]; P = P - (P @ d)[:, None] * d  # 손 방향을 뺀 퍼짐으로 손바닥 두께 방향을 찾는다
        n = torch.linalg.eigh(P.T @ P)[1][:, 0]
        n = n - (n @ d) * d; n = n / n.norm()
        if n[0] * (0 - J[hd][0]) < 0: n = -n  # 손바닥은 몸(허벅지) 쪽을 본다
        a = torch.linalg.cross(d, n)
        o0 = J[hd] + KNUCK * d
        r = v - o0; s, h, t = r @ d, r @ n, r @ a
        sp = s.clamp(min=0); phi = KAPPA * sp; R = 1 / KAPPA - h
        t = t * (1 - SQUEEZE * (s / 0.03).clamp(0, 1))  # 손가락끼리 붙인다 (마네킹 손처럼, 벌어진 갈퀴 모양이 안 되게)
        new = o0 + (torch.where(s > 0, R * torch.sin(phi), s))[:, None] * d + (torch.where(s > 0, 1 / KAPPA - R * torch.cos(phi), h))[:, None] * n + t[:, None] * a
        out = out + w[:, None] * (new - v) * (w[:, None] > 0.3)
    return out

def height_mass(M, v):
    a, b, c = v[M['f'][:, 0]], v[M['f'][:, 1]], v[M['f'][:, 2]]
    vol = (a * torch.cross(b, c, dim=1)).sum() / 6
    return (v[:, 1].max() - v[:, 1].min()) * 100, vol.abs() * DENSITY

# 한국인 비율 (사이즈코리아 8차): 두신지수 7.25 (6.8로 키웠더니 얼굴이 너무 커 보여서 평균으로 되돌림), 다리 길이 비율(샅높이÷키) 45.3%
HEAD_IDX, LEG_RATIO = 7.25, 0.47  # 다리: 실측 평균 45.3%는 마네킹으로 짧아 보여서 47%
def ratios(M, v):
    if 'chin' not in M:  # 턱 끝(머리 앞쪽 가운데 맨 아래)과 샅(골반 가운데 맨 아래) 후보 점
        t, W = M['v'].numpy(), M['W'].numpy()
        M['chin'] = torch.tensor(np.where((W[:, 15] > 0.5) & (np.abs(t[:, 0]) < 0.015) & (t[:, 2] > np.median(t[W[:, 15] > 0.5, 2])))[0])
        M['crotch'] = torch.tensor(np.where((np.abs(t[:, 0]) < 0.012) & (W.argmax(1) == 0))[0])  # 허벅지 안쪽이 아니라 골반 쪽 점
    top, bot = v[:, 1].max(), v[:, 1].min(); H = top - bot
    return H / (top - v[M['chin'], 1].min()), (v[M['crotch'], 1].min() - bot) / H

def fit(M, cm, kg, korean=True):
    # 체형 값은 평균 0, 표준편차 1인 분포라서, 조건을 맞추면서 0에 가깝게 두면 그 조건에서 가장 흔한 몸이 된다
    beta = torch.zeros(NB, dtype=torch.float64, requires_grad=True); lhs = torch.zeros(1, dtype=torch.float64, requires_grad=True)
    opt = torch.optim.Adam([beta, lhs], lr=0.05)
    for _ in range(800):
        v = forward(M, beta, hs=torch.exp(lhs) if korean else None); h, m = height_mass(M, v)
        loss = ((h - cm) / 0.3) ** 2 + ((m - kg) / 0.3) ** 2 + 0.05 * (beta ** 2).sum()
        if korean: hi, lr = ratios(M, v); loss = loss + ((hi - HEAD_IDX) / 0.03) ** 2 + ((lr - LEG_RATIO) / 0.002) ** 2
        opt.zero_grad(); loss.backward(); opt.step()
    v = forward(M, beta, hs=torch.exp(lhs) if korean else None); h, m = height_mass(M, v); hi, lr = ratios(M, v)
    M['hs'] = torch.exp(lhs).detach() if korean else None
    print(f'  키 {float(h):.1f}cm 몸무게 {float(m):.1f}kg 두신지수 {float(hi):.2f} 다리비율 {float(lr):.3f} 머리 {float(torch.exp(lhs)) if korean else 1:.2f}배')
    return beta.detach(), float(h), float(m)

def pose_mannequin():
    # 팔을 어깨 관절 하나로만 내리면 승모근이 솟아 어깨가 움츠러든 것처럼 보인다.
    # 사람처럼 쇄골도 같이 내리고(15도), 나머지를 어깨에서(63도), 팔은 살짝 앞으로(8도)
    p = torch.zeros(24, 3, dtype=torch.float64); d = np.deg2rad
    p[13] = torch.tensor([0, 0, -d(15)]); p[14] = torch.tensor([0, 0, d(15)])
    p[16] = torch.tensor([0, -d(8), -d(63)]); p[17] = torch.tensor([0, d(8), d(63)])
    p[18, 1], p[19, 1] = d(-8), d(8)     # 팔꿈치 살짝
    return p

def render(M, v, out):
    Wd, Hd, PX = 768, 1344, 1344 / 2.0
    v = v.numpy(); f = M['f'].numpy()
    sx = Wd / 2 + (v[:, 0] - v[:, 0].mean()) * PX; sy = 1290 - (v[:, 1] - v[:, 1].min()) * PX
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    n = np.cross(b - a, c - a); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    lum = (70 + 165 * np.abs(n @ np.array([-0.35, 0.45, 0.82]))).astype(int)
    order = np.argsort((a[:, 2] + b[:, 2] + c[:, 2]))  # 뒤(작은 z)부터 칠한다
    arm = np.isin(M['W'].numpy().argmax(1), range(16, 24))[f].sum(1) >= 2  # 어깨 아래 팔·손
    shade = Image.new('L', (Wd, Hd), 255); mask = Image.new('RGB', (Wd, Hd), (255, 255, 255))
    pa, pb = Image.new('L', (Wd, Hd), 0), Image.new('L', (Wd, Hd), 0)
    ds, dm, da, db = ImageDraw.Draw(shade), ImageDraw.Draw(mask), ImageDraw.Draw(pa), ImageDraw.Draw(pb)
    for i in order:
        pts = [(sx[j], sy[j]) for j in f[i]]
        ds.polygon(pts, fill=int(lum[i])); dm.polygon(pts, fill=(0, 255, 0)); (da if arm[i] else db).polygon(pts, fill=255)
    shade.save(f'{out}-shade.png'); mask.save(f'{out}-mask.png')
    Image.merge('RGB', (pa, pb, Image.new('L', (Wd, Hd), 0))).save(f'{out}-parts.png')

if __name__ == '__main__':
    sex, cm, kg, out = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), sys.argv[4]
    M = load(sex); beta, h, m = fit(M, cm, kg, korean='--west' not in sys.argv)
    render(M, forward(M, beta, pose_mannequin(), hs=M['hs']).detach(), out)
    print(f'SMPL {sex} {cm:.0f}cm {kg:.0f}kg → 키 {h:.1f}cm 몸무게 {m:.1f}kg, 체형값 {np.round(beta[:4].numpy(), 2)} → {out}-shade.png')
