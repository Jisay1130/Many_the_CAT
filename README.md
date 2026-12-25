# Many the CAT

Jisay와 Hyeonsik의 게임 놀이터입니다. 지금은 각자 게임을 하나씩 만들고 있습니다.

| 게임 | 만드는 사람 | 형식 | 상태 |
|---|---|---|---|
| [매니의 듄](#매니의-듄) | Hyeonsik | 브라우저 3D 게임 | [지금 해 볼 수 있음](https://jisay1130.github.io/Many_the_CAT/) |
| [DUNE](#dune) | Jisay | 픽셀 게임 | 만드는 중 |

예전에 만든 터미널 RPG [매니의 모험](#예전-게임-매니의-모험)도 이 저장소에 있습니다.

## 매니의 듄

[![잠자리 비행기에 탄 매니와 우유, 뒤에 앉은 짭담이와 호빵이](docs/manys-dune.jpg)](https://jisay1130.github.io/Many_the_CAT/)

매니가 모래벌레의 사막을 누비는 3D 게임입니다. 영화 「듄」의 장면을 고양이 세계로 옮긴 여덟 장의 이야기와, 벌레를 피해 캣닢을 모으는 자유 탐험이 있습니다.

- **웹에서 하기:** https://jisay1130.github.io/Many_the_CAT/
- **파일로 하기:** [Releases](https://github.com/Jisay1130/Many_the_CAT/releases)에서 `manys-dune.html`을 내려받아 Chrome으로 엽니다.
- **조작법, 줄거리, 개발 방법:** [dune/README.md](dune/README.md)

## DUNE

![DUNE의 제목 화면과, 바위 협곡에서 모래벌레가 입을 벌린 게임 화면](docs/jisay-dune.png)

프랭크 허버트의 소설 「듄」을 바탕으로 Jisay가 만들고 있는 픽셀 그래픽 게임입니다. 위 화면은 폴이 바위 협곡에서 모래벌레를 피하는 장면입니다.

아직 이 저장소에 올라오지 않았습니다. 올라오면 이 자리에 실행 방법을 적습니다.

## 예전 게임: 매니의 모험

Jisay가 Fortran 90으로 만든 터미널 RPG입니다. 매니, 우유, 호빵, 짭담이, JISAY 가운데 한 명을 골라 갈라진 세계수를 구하러 떠납니다. 소스는 저장소 맨 위의 `.f90` 파일들입니다.

gfortran이 필요합니다.

```bash
gfortran game_modules.f90 nature_ultra_rpg.f90 -o nature_ultra_rpg -ffree-line-length-none
./nature_ultra_rpg
```

**2026-03-12 업데이트**

- 코드를 모듈로 나눔 (game_types, utils, ui, data, logic)
- 시작 메뉴 추가
- 무기 4종 추가
- 지도 추가
