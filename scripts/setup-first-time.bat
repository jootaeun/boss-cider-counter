@echo off
chcp 65001 > nul
echo ========================================================
echo  [00_CORE_APP v1.2.1] 최초 1회 GitHub 연동 세팅 스크립트
echo ========================================================
echo.
where git >nul 2>nul
if %errorlevel% neq 0 (
    echo [오류] Git이 설치되어 있지 않습니다. https://git-scm.com 에서 먼저 설치해주세요.
    pause
    exit /b 1
)
if not exist ".git" (
    git init
    git branch -M main
)
set /p REPO_URL=GitHub Public 저장소 URL을 입력하세요 (예: https://github.com/아이디/저장소명.git): 
if "%REPO_URL%"=="" (
    echo [취소] 저장소 URL이 비어 있습니다.
    pause
    exit /b 1
)
git remote remove origin 2>nul
git remote add origin %REPO_URL%
echo.
echo [완료] 원격 저장소 연결이 완료되었습니다: %REPO_URL%
echo 이제 scripts\auto-deploy.bat 를 실행하면 Pages 설정, 푸시, 빌드 대기, QR 코드까지 자동 실행됩니다!
pause
