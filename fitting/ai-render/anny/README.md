# 3D 마네킹 시험 (Anny)

키·몸무게·체형을 바꾸면 브라우저에서 바로 몸을 다시 계산하는 시험입니다. AI 비용은 들지 않습니다.

- 몸 모델: [Anny](https://pypi.org/project/anny/) (NAVER LABS, Apache 2.0). MakeHuman 몸 데이터(CC0)를 바탕으로 만든 모델입니다.
- 그리기: three.js (MIT)

## 방식

1. `export.py`가 Anny로 기준 몸 12개(성별 2 × 몸무게 3 × 키 2)와 부위별 변화량(어깨, 가슴, 허리, 배, 엉덩이, 허벅지, 다리 길이, 얼굴)을 팔 내린 자세로 뽑습니다.
2. Anny의 몸 모양은 이 값들에 대해 구간별로 선형이라, 브라우저에서 기준 몸을 섞기만 하면 같은 결과가 나옵니다. 한 번 계산에 5~15ms 걸립니다.
3. 키(cm)·몸무게(kg)는 미리 잰 표로 Anny 값으로 바꿉니다. 기본 범위보다 무거운 몸은 몸 전체를 늘리지 않고 허리·배·엉덩이·허벅지·가슴을 키워서 몸무게를 맞춥니다. 전체를 늘리면 몸이 각지게 망가졌습니다.

## 마네킹 껍데기 (shell.js)

Anny 몸은 실제 사람 몸이라 그대로 쓰면 처짐·주름이 보여서, 계산된 몸 위에 매장 마네킹 생김새를 씌운다.

- 머리: 정수리~턱 높이를 재서 달걀 모양 타원체로 바꾼다 (얼굴, 귀 없음)
- 몸통: 젖꼭지·배꼽·잔주름을 지운다. 부피가 줄지 않는 Taubin 스무딩이라 둘레 치수는 거의 그대로다
- 손·발: 마디, 손톱, 발가락 굴곡을 지운다
- 재질: 반무광 플라스틱 (MeshPhysicalMaterial + clearcoat)

부위 구분은 `regions.py`가 Anny 뼈 가중치로 뽑은 `regions.bin`(정점마다 머리·손·발·몸통 정도)을 쓴다. `?shell=0`을 붙이면 사람 몸 그대로 보인다.

## 돌려 보기

```
python3 -m venv venv && ./venv/bin/pip install torch anny roma
./venv/bin/python export.py .        # body.bin, faces.bin, body.json 생성 (약 5MB, 저장소에는 안 올림)
./venv/bin/python regions.py .       # regions.bin 생성
npm i three && cp node_modules/three/build/three.module.js node_modules/three/build/three.core.js .
python3 -m http.server               # http://localhost:8000/index.html
```
