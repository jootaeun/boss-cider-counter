@echo off
chcp 65001 > nul
title [CORE_APP v1.2.1] 원클릭 자동 배포 & QR 코드 생성기 (B안)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0auto-deploy.ps1" %*
echo.
pause
