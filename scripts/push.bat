@echo off
chcp 65001 > nul
echo ========================================================
echo  [00_CORE_APP v1.2.1] 수동 GitHub Push (자동 배포는 auto-deploy.bat 권장)
echo ========================================================
echo.
if not exist ".git" (
    echo [안내] 먼저 scripts\auto-deploy.bat 또는 scripts\setup-first-time.bat 를 실행하세요.
    pause
    exit /b 1
)
git status -s
echo.
set /p COMMIT_MSG=커밋 메시지를 입력하세요: 
if "%COMMIT_MSG%"=="" set COMMIT_MSG=chore: update bundle
git add .
git commit -m "%COMMIT_MSG%"
git push -u origin main
echo.
set /p RELEASE_TAG=스토어 출시용 릴리즈 태그(.aab 빌드용, 평소 테스트는 Enter, 예: v1.0.0): 
if not "%RELEASE_TAG%"=="" (
    git tag -a "%RELEASE_TAG%" -m "Release %RELEASE_TAG%"
    git push origin "%RELEASE_TAG%"
    echo [완료] 릴리즈 태그 %RELEASE_TAG% 푸시 완료! GitHub Releases 탭에서 서명 .aab를 확인하세요.
) else (
    echo [완료] main 푸시 완료!
)
echo.
pause
