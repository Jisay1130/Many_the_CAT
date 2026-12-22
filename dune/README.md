# 매니의 듄

소리를 듣는 청소기 벌레를 피해, 고양이 매니가 황금 캣닢 5개를 모아 분홍 가방으로 돌아가는 3D 잠입 게임입니다. 브라우저에서 실행됩니다.

## 바로 해 보기

[Releases](https://github.com/Jisay1130/Many_the_CAT/releases)에서 `manys-dune.html`을 내려받아 Chrome으로 엽니다. 설치할 것은 없습니다.

## 개발용 실행

Node.js 22 이상이 필요합니다.

```bash
cd dune
npm install
npm run dev
```

터미널에 나오는 주소(기본 http://localhost:5173)를 브라우저로 엽니다.

## 조작

| 키 | 동작 |
|---|---|
| `W` `A` `S` `D` / 방향키 | 살금살금 걷기 (소리 없음) |
| `Shift` | 우다다 (빠르지만 벌레가 들음) |
| `E` 길게 | 캣닢 캐기 (소리가 남) |
| `Space` 길게 | 식빵 굽기 (진동이 빨리 가라앉음) |
| `Q` | 야옹 (26m 앞으로 벌레 유인) |
| 마우스 / 휠 | 둘러보기 / 확대 |
| `P`, `M` | 멈춤, 소리 켜고 끄기 |

## 규칙

- 진동이 진동계의 점선을 넘으면 벌레가 듣고 **마지막으로 소리가 난 곳**을 덮칩니다.
- 공격 준비 중에도 소리를 내면 발밑을 따라옵니다. 조용히 걸으면 벗어날 수 있습니다.
- 바위 위는 안전합니다. 물그릇도 바위 위에 있습니다.
- 물이 떨어지면 집니다.

## 코드 구조

| 파일 | 역할 |
|---|---|
| `src/sim.ts` | 게임 규칙. 난이도는 `RULES`의 숫자로 조절 |
| `src/terrain.ts` | 지형 높이, 바위·캣닢·물그릇 위치 |
| `src/world.ts` | 모래·하늘 셰이더, 소품, 은신처 |
| `src/cat.ts` | 매니의 모양, 무늬, 털, 움직임 |
| `src/worm.ts` | 청소기 벌레 |
| `src/fx.ts`, `src/audio.ts`, `src/hud.ts` | 먼지·발자국, 합성 음향, 화면 표시 |
| `src/main.ts` | 입력, 카메라, 게임 루프 |

모델, 질감, 소리는 모두 코드로 만들어 외부 에셋 파일이 없습니다. 글꼴은 Gowun Batang과 IBM Plex Sans KR(SIL OFL)입니다.

## 확인

```bash
npm test          # 게임 규칙
npm run build     # 타입 검사와 배포용 빌드 (dist/)
npm run build:single   # 파일 하나짜리 실행본 (dist/manys-dune.html)
```
