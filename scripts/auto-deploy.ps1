# ============================================================================
# [00_CORE_APP v1.2.1] 4단계 완전 자동화 원클릭 배포 & QR 코드 팝업 (B안)
# 1) GitHub Pages Source = workflow(GitHub Actions) 자동 1회 설정
# 2) 다운로드/Drive 폴더의 최신 *_patch.zip 자동 탐지·덮어쓰기 & Git 자동 푸시
# 3) GitHub Actions (Pages 30초 OTA / Debug APK 2~3분) 완료 자동 대기
# 4) PC 브라우저에 1탭 APK & OTA QR코드 대시보드 자동 팝업
# ============================================================================

$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "  [CORE_APP v1.2.1] 4단계 원클릭 자동 배포 & QR 코드 (B안)" -ForegroundColor Cyan
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host ""

# 0. 필수 도구 점검 (git & gh)
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host "[오류] Git이 설치되어 있지 않습니다. https://git-scm.com 에서 설치 후 다시 실행하세요." -ForegroundColor Red
    exit 1
}

$hasGh = $null -ne (Get-Command gh -ErrorAction SilentlyContinue)
if (-not $hasGh) {
    Write-Host "[안내] GitHub CLI(gh)가 설치되어 있지 않습니다." -ForegroundColor Yellow
    Write-Host "       gh를 설치하면 1단계(Pages 설정)와 3단계(빌드 완료 자동 대기)까지 100% 자동화됩니다." -ForegroundColor Yellow
    $ans = Read-Host "지금 winget으로 GitHub CLI(gh)를 자동 설치할까요? (Y/n, 기본 Y)"
    if ($ans -eq "" -or $ans -match "^[Yy]") {
        winget install --id GitHub.cli -e --source winget
        $env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User")
        $hasGh = $null -ne (Get-Command gh -ErrorAction SilentlyContinue)
    }
}

if ($hasGh) {
    gh auth status *> $null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[안내] GitHub CLI 최초 1회 로그인을 시작합니다 (브라우저에서 승인하세요)..." -ForegroundColor Yellow
        gh auth login --hostname github.com --git-protocol https --web
    }
}

function Get-ProjectMeta {
    $pkg = Get-Content (Join-Path $ProjectRoot "package.json") -Raw -Encoding UTF8 | ConvertFrom-Json
    $cap = Get-Content (Join-Path $ProjectRoot "capacitor.config.json") -Raw -Encoding UTF8 | ConvertFrom-Json
    $code = if ($pkg.appCode) { $pkg.appCode.ToUpper() } else { ($cap.appId.Split(".")[-1]).ToUpper() }
    return @{
        appCode = $code
        appName = $cap.appName
        version = "v" + $pkg.version
        pkgName = $pkg.name
    }
}

$meta = Get-ProjectMeta
Write-Host ("[프로젝트] {0} ({1} {2})" -f $meta.appName, $meta.appCode, $meta.version) -ForegroundColor Green

# Step 2-A. 최신 패치 .zip 자동 탐지 & 덮어쓰기 (다운로드 / Drive 동기화 폴더)
$lastDeployMarker = Join-Path $ProjectRoot ".last-patch-deployed.txt"
$lastDeployTime = [DateTime]::MinValue
if (Test-Path $lastDeployMarker) {
    try { $lastDeployTime = [DateTime]::Parse((Get-Content $lastDeployMarker -Raw).Trim()) } catch {}
}

$searchDirs = @()
$dlDir = Join-Path $env:USERPROFILE "Downloads"
if (Test-Path $dlDir) { $searchDirs += $dlDir }

foreach ($driveRoot in @("G:\내 드라이브\제미나이와 개발엡", "G:\My Drive\제미나이와 개발엡")) {
    if (Test-Path $driveRoot) {
        $patchFolders = Get-ChildItem -Path $driveRoot -Directory -ErrorAction SilentlyContinue |
            Where-Object { $_.Name -like "*_$($meta.appCode)_*" -or $_.Name -like "*[$($meta.appCode)]*" } |
            ForEach-Object { Join-Path $_.FullName "02_코드_및_GitHub패치" } |
            Where-Object { Test-Path $_ }
        $searchDirs += $patchFolders
    }
}

$pattern = "$($meta.appCode)_*_patch*.zip"
$candidateZips = @()
foreach ($dir in $searchDirs) {
    $candidateZips += Get-ChildItem -Path $dir -Filter $pattern -File -ErrorAction SilentlyContinue
}
$latestZip = $candidateZips | Sort-Object LastWriteTime -Descending | Select-Object -First 1

if ($latestZip -and $latestZip.LastWriteTime -gt $lastDeployTime) {
    Write-Host ""
    Write-Host ("[패치 탐지] 새 패치 파일 발견: {0} ({1})" -f $latestZip.Name, $latestZip.LastWriteTime.ToString("yyyy-MM-dd HH:mm:ss")) -ForegroundColor Yellow
    $applyAns = Read-Host "이 패치를 현재 폴더에 자동 압축 해제·덮어쓰기할까요? (Y/n, 기본 Y)"
    if ($applyAns -eq "" -or $applyAns -match "^[Yy]") {
        Write-Host "-> 압축 해제 중..." -ForegroundColor Cyan
        Expand-Archive -Path $latestZip.FullName -DestinationPath $ProjectRoot -Force
        Set-Content -Path $lastDeployMarker -Value ($latestZip.LastWriteTime.ToString("o")) -Encoding UTF8
        $meta = Get-ProjectMeta
        Write-Host ("[완료] 패치 적용 완료! 현재 버전: {0}" -f $meta.version) -ForegroundColor Green
    }
}

# 0-B. Git 저장소 초기화 및 원격 저장소 자동 연결
if (-not (Test-Path (Join-Path $ProjectRoot ".git"))) {
    git init | Out-Null
    git branch -M main | Out-Null
}

$originUrl = (git remote get-url origin 2>$null)
if (-not $originUrl) {
    Write-Host ""
    Write-Host "[최초 1회] GitHub 원격 저장소가 아직 연결되지 않았습니다." -ForegroundColor Yellow
    $inputUrl = Read-Host "기존 Public 저장소 URL 입력 (그냥 Enter 누르면 gh로 Public 저장소 자동 생성)"
    if ($inputUrl) {
        git remote add origin $inputUrl.Trim()
        $originUrl = $inputUrl.Trim()
    } elseif ($hasGh) {
        $repoSlug = $meta.pkgName
        Write-Host "-> GitHub Public 저장소 [$repoSlug] 자동 생성 중..." -ForegroundColor Cyan
        gh repo create $repoSlug --public --source=. --remote=origin
        $originUrl = (git remote get-url origin 2>$null)
    } else {
        Write-Host "[오류] 원격 저장소 URL이 필요합니다. 다시 실행해 URL을 입력해주세요." -ForegroundColor Red
        exit 1
    }
}

$repoFull = ""
if ($originUrl -match "github\.com[:/]([^/]+)/([^/\.]+)(?:\.git)?$") {
    $owner = $Matches[1]
    $repoName = $Matches[2]
    $repoFull = "$owner/$repoName"
} else {
    Write-Host "[오류] GitHub 저장소 주소를 해석할 수 없습니다: $originUrl" -ForegroundColor Red
    exit 1
}

# Step 1. GitHub Pages Source = workflow (GitHub Actions) 자동 설정
if ($hasGh) {
    Write-Host ""
    Write-Host "[1/4] GitHub Pages 설정 확인 및 자동 구성 중..." -ForegroundColor Cyan
    $pagesJson = gh api "repos/$repoFull/pages" 2>$null
    if ($LASTEXITCODE -ne 0) {
        gh api --method POST "repos/$repoFull/pages" -f build_type=workflow *> $null
        if ($LASTEXITCODE -eq 0) {
            Write-Host "  -> GitHub Pages(Source: GitHub Actions) 자동 활성화 완료!" -ForegroundColor Green
        } else {
            Write-Host "  -> [참고] 첫 푸시 후 자동으로 재시도됩니다." -ForegroundColor DarkYellow
        }
    } else {
        $pagesObj = $pagesJson | ConvertFrom-Json
        if ($pagesObj.build_type -ne "workflow") {
            gh api --method PUT "repos/$repoFull/pages" -f build_type=workflow *> $null
            Write-Host "  -> GitHub Pages 소스를 GitHub Actions(workflow)로 자동 전환 완료!" -ForegroundColor Green
        } else {
            Write-Host "  -> GitHub Pages(GitHub Actions) 이미 정상 설정됨." -ForegroundColor Green
        }
    }
}

# Step 2-B. Git 자동 커밋 및 main 푸시
Write-Host ""
Write-Host "[2/4] 변경 사항 확인 및 GitHub main 푸시 중..." -ForegroundColor Cyan
$statusLines = git status --porcelain
$didPush = $false
if ($statusLines) {
    $defaultMsg = "feat($($meta.appCode)): deploy $($meta.version) via auto-deploy"
    $customMsg = Read-Host "커밋 메시지 (Enter 입력 시 자동: $defaultMsg)"
    $commitMsg = if ($customMsg) { $customMsg } else { $defaultMsg }

    git add -A
    git commit -m $commitMsg
    git push -u origin main
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[오류] git push에 실패했습니다. 원격 저장소 권한이나 네트워크를 확인하세요." -ForegroundColor Red
        exit 1
    }
    $didPush = $true
    Write-Host "  -> main 브랜치 푸시 완료!" -ForegroundColor Green

    if ($hasGh) {
        gh api "repos/$repoFull/pages" *> $null
        if ($LASTEXITCODE -ne 0) {
            gh api --method POST "repos/$repoFull/pages" -f build_type=workflow *> $null
        }
    }
} else {
    Write-Host "  -> 새로 커밋할 변경 사항이 없습니다. 최근 빌드 상태와 QR 코드를 확인합니다." -ForegroundColor Yellow
}

$headSha = (git rev-parse --short=7 HEAD 2>$null).Trim()
if (-not $headSha) { $headSha = "latest" }

# Step 3. GitHub Actions 빌드 완료 자동 대기 (스마트 모드 분기)
$apkInstalledMarker = Join-Path $ProjectRoot ".apk-installed-once"
$defaultMode = if (Test-Path $apkInstalledMarker) { "1" } else { "2" }

Write-Host ""
Write-Host "[3/4] 빌드 대기 모드를 선택하세요:" -ForegroundColor Cyan
Write-Host "  [1] 일상 빠른 OTA 모드 (약 30초) - Pages 배포 완료 즉시 알림 (이미 APK 1회 설치된 경우)" -ForegroundColor White
Write-Host "  [2] 최초 설치 / APK QR 모드 (약 2~3분) - 최신 APK 빌드 완료까지 대기 후 QR 팝업" -ForegroundColor Yellow
$modeChoice = Read-Host "선택 (Enter 시 기본값 [$defaultMode])"
if (-not $modeChoice) { $modeChoice = $defaultMode }

$modeLabel = if ($modeChoice -eq "1") { "OTA 30초 자동 반영 완료" } else { "APK + OTA 빌드 완료" }
$actionsUrl = "https://github.com/$repoFull/actions"

if ($hasGh) {
    Write-Host "  -> GitHub Actions 워크플로우 탐색 중..." -ForegroundColor Cyan
    $runId = $null
    for ($try = 0; $try -lt 8; $try++) {
        Start-Sleep -Seconds 3
        $runsRaw = gh run list --repo $repoFull --branch main --limit 3 --json databaseId,headSha,status,url 2>$null
        if ($runsRaw) {
            $runs = $runsRaw | ConvertFrom-Json
            $matched = $runs | Where-Object { $_.headSha.StartsWith($headSha) } | Select-Object -First 1
            if (-not $matched -and -not $didPush) { $matched = $runs | Select-Object -First 1 }
            if ($matched) {
                $runId = $matched.databaseId
                $actionsUrl = $matched.url
                break
            }
        }
    }

    if ($runId) {
        Write-Host ("  -> 워크플로우 실행 감지 (Run #{0}). 완료될 때까지 자동 대기합니다..." -f $runId) -ForegroundColor Cyan
        $done = $false
        $timeoutAt = (Get-Date).AddMinutes(8)

        while (-not $done -and (Get-Date) -lt $timeoutAt) {
            $runDetailRaw = gh run view $runId --repo $repoFull --json status,conclusion,jobs 2>$null
            if ($runDetailRaw) {
                $runDetail = $runDetailRaw | ConvertFrom-Json
                $otaJob = $runDetail.jobs | Where-Object { $_.name -like "*Pages*" -or $_.name -like "*OTA*" } | Select-Object -First 1
                $apkJob = $runDetail.jobs | Where-Object { $_.name -like "*Android*" -or $_.name -like "*APK*" } | Select-Object -First 1

                $otaState = if ($otaJob) { "$($otaJob.status)/$($otaJob.conclusion)" } else { "waiting" }
                $apkState = if ($apkJob) { "$($apkJob.status)/$($apkJob.conclusion)" } else { "waiting" }
                Write-Host ("     [{0}] OTA Pages: {1}  |  Android APK: {2}" -f (Get-Date -Format "HH:mm:ss"), $otaState, $apkState) -ForegroundColor Gray

                if ($modeChoice -eq "1" -and $otaJob -and $otaJob.status -eq "completed") {
                    if ($otaJob.conclusion -eq "success") {
                        Write-Host "  -> [성공] GitHub Pages 무설치 OTA 배포 완료! 폰에서 앱을 열면 바로 반영됩니다." -ForegroundColor Green
                    } else {
                        Write-Host "  -> [주의] Pages 배포가 실패했습니다. Actions 로그를 확인하세요: $actionsUrl" -ForegroundColor Red
                    }
                    $done = $true
                    break
                }

                if ($runDetail.status -eq "completed") {
                    if ($runDetail.conclusion -eq "success") {
                        Write-Host "  -> [성공] Pages OTA 및 최신 APK 빌드·릴리즈 모두 완료!" -ForegroundColor Green
                        Set-Content -Path $apkInstalledMarker -Value (Get-Date).ToString("o") -Encoding UTF8
                    } else {
                        Write-Host "  -> [주의] 일부 작업이 실패했습니다($($runDetail.conclusion)). 로그: $actionsUrl" -ForegroundColor Red
                    }
                    $done = $true
                    break
                }
            }
            Start-Sleep -Seconds 5
        }
    } else {
        Write-Host "  -> [참고] 최근 워크플로우를 찾지 못해 바로 QR 대시보드로 이동합니다." -ForegroundColor DarkYellow
    }
} else {
    Write-Host "  -> [참고] gh 미설치 상태이므로 약 30초(OTA) ~ 2~3분(APK) 후 QR을 스캔하세요." -ForegroundColor DarkYellow
}

# Step 4. B안: PC 브라우저에 1탭 APK & OTA QR 코드 대시보드 자동 팝업
Write-Host ""
Write-Host "[4/4] 갤럭시 스캔용 QR 코드 대시보드 생성 및 자동 실행 중..." -ForegroundColor Cyan

$apkFile = "$($meta.appCode)-latest.apk"
$apkUrl = "https://github.com/$repoFull/releases/download/latest-debug/$apkFile"
$otaUrl = "https://$owner.github.io/$repoName/"

$deployInfoObj = [ordered]@{
    appCode    = $meta.appCode
    appName    = $meta.appName
    version    = $meta.version
    commit     = $headSha
    repoFull   = $repoFull
    builtAt    = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
    modeLabel  = $modeLabel
    apkUrl     = $apkUrl
    otaUrl     = $otaUrl
    actionsUrl = $actionsUrl
}
$deployInfoJson = $deployInfoObj | ConvertTo-Json -Compress

$templatePath = Join-Path $PSScriptRoot "qr-template.html"
$outputQrHtml = Join-Path $PSScriptRoot "deploy-qr.html"

if (Test-Path $templatePath) {
    $html = Get-Content -Path $templatePath -Raw -Encoding UTF8
    $html = $html.Replace("__DEPLOY_INFO_JSON__", $deployInfoJson)
    [System.IO.File]::WriteAllText($outputQrHtml, $html, [System.Text.UTF8Encoding]::new($false))
    Start-Process $outputQrHtml
    Write-Host "  -> 브라우저에 QR 코드 대시보드를 띄웠습니다! 갤럭시 카메라로 바로 스캔하세요." -ForegroundColor Green
} else {
    Write-Host "  -> [경고] scripts\qr-template.html 파일이 없어 URL만 출력합니다." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "  [1탭 APK 직링크] $apkUrl" -ForegroundColor Yellow
Write-Host "  [무설치 OTA 주소] $otaUrl" -ForegroundColor Cyan
Write-Host "================================================================" -ForegroundColor Cyan
