# 룬 가드

섬을 지키는 3D 타워 디펜스 게임입니다. 지역 3곳, 탑 4종(각 3단계), 적 7종, 마법 2종이 있습니다.

## 설치

| 기기 | 방법 |
|---|---|
| 안드로이드 | 저장소의 **Releases**에서 가장 최근 `rune-guard.apk`를 휴대폰으로 받아 설치합니다. 처음 설치할 때 "출처를 알 수 없는 앱 허용"을 켜야 합니다. |
| 아이폰 | Safari에서 GitHub Pages 주소(`https://<계정>.github.io/<저장소>/`)를 열고 공유 버튼에서 **홈 화면에 추가**를 누릅니다. 아이콘을 누르면 전체 화면 앱처럼 실행되고, 한 번 연 뒤에는 오프라인에서도 됩니다. |
| PC | 같은 Pages 주소를 브라우저로 엽니다. |

## 조작

- 길 옆 빈 터를 눌러 탑을 고르고, 한 번 더 눌러 건설합니다. 지은 탑을 누르면 강화나 판매를 할 수 있습니다.
- 드래그로 화면 이동, 휠 또는 두 손가락으로 확대합니다.
- Space 다음 웨이브, F 배속, Q 운석, W 번개, 1~4 빠른 건설, U 강화, Esc 일시정지

## 구성

- `index.html`, `js/game.js`: 게임 본체 (three.js r160, `vendor/`에 내장)
- `manifest.webmanifest`, `sw.js`, `icons/`: 홈 화면 설치와 오프라인 캐시
- `.github/workflows/android.yml`: main에 푸시하면 Capacitor로 APK를 빌드해 Releases에 올립니다.
- `.github/workflows/pages.yml`: main에 푸시하면 웹 버전을 GitHub Pages에 배포합니다.

게임 파일을 고친 뒤에는 `sw.js`의 `VERSION` 값을 올려야 이미 설치한 기기가 새 버전을 받습니다.

APK는 디버그 서명 빌드라 개인 설치용입니다. Play 스토어나 App Store에 올리려면 별도의 서명 키와 개발자 계정이 필요합니다.
