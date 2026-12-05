# 사이다 반격: 직장상사 스트레스 해소 (`BOSS` / `com.jtw.boss`)

통합 아키텍처 v1.2.1 + **4단계 원클릭 자동 배포(`scripts\auto-deploy.bat`) & 갤럭시 QR 스캔(B안)** 탑재 프로젝트입니다.

## 가장 빠른 배포 & 폰 테스트 방법 (B안)
`scripts\auto-deploy.bat` 더블클릭 1회로 아래 4단계가 자동 완료됩니다:
1. GitHub Pages(`GitHub Actions`) 자동 활성화 (`gh api`)
2. `다운로드`/Google Drive 동기화 폴더의 최신 `BOSS_*_patch.zip` 자동 탐지·덮어쓰기 & `main` 푸시
3. GitHub Actions 완료 자동 대기 (최초 1회 APK 2~3분 / 이후 일상 OTA 30초)
4. PC 브라우저에 **1탭 APK 설치 QR코드** & **무설치 OTA QR코드** 대시보드 자동 팝업 → 갤럭시 카메라로 1초 스캔!
