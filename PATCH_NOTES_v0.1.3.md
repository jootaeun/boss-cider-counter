# PATCH NOTES — BOSS v0.1.3 (Option B 4-Step Auto-Deploy & QR Dashboard)

- **분류 코드:** `GAM` / `GAM-CAS` / `BOSS` (`com.jtw.boss`)
- **패치 날짜:** 2026-12-05
- **핵심 추가 기능 (B안 완전 자동화):**
  1. **`scripts/auto-deploy.bat` + `scripts/auto-deploy.ps1` (UTF-8 BOM):**
     - **1단계:** `gh api`로 GitHub Pages 소스를 `workflow(GitHub Actions)`로 자동 설정.
     - **2단계:** `다운로드`/Google Drive 동기화 폴더에서 최신 `BOSS_*_patch.zip` 자동 탐지·덮어쓰기 및 자동 커밋·푸시.
     - **3단계:** GitHub Actions 완료 자동 대기 (최초 실행 시 APK 빌드 대기, 2회차부터는 30초 빠른 OTA 모드 기본 분기).
     - **4단계 (B안):** 완료 즉시 PC 브라우저에 **1탭 `BOSS-latest.apk` QR코드**와 **무설치 OTA 주소 QR코드** 대시보드 자동 팝업.
  2. **`scripts/qr-template.html`:** 외부 QR API 의존 없는 순수 JS QR 인코더(OpenCV 디코더 검증 완료) 탑재.
