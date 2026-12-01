<#
.SYNOPSIS
    Khởi động toàn bộ dịch vụ cho dự án BlockChain_Luu_Ket_Qua_Phan_Loai_Review (front-end HTML).
    Ý tưởng thiết kế giữ nguyên từ TrustReview: hash, Merkle root, provenance, verify.
    1. PostgreSQL (Docker)
    2. Hardhat node (bo qua neu khong co ma nguon back-end)
    3. Node API (bo qua neu khong co ma nguon back-end)
    4. Khoi dong web server tai thu muc goc va mo trang tong quan

.CACH DUNG
    Mo PowerShell tai thu muc goc repo, chay:
    .\ThuMucKhoiChay\5_Chay_Tat_Ca_HTML.ps1
#>
$ErrorActionPreference = "Continue"
$root = Resolve-Path "."
$frontEndDir = Join-Path $root "BlockChain_Luu_Ket_Qua_Phan_Loai_Review"
$backEndDir = $null
$chainDir = Join-Path $root "ThuMucChienKhai"

Write-Host "=== KHỞI ĐỘNG TOÀN BỘ DỊCH VỤ ===" -ForegroundColor Cyan

# -----------------------------
# Bước 1: PostgreSQL (Docker)
# -----------------------------
Write-Host "[1/4] Khởi động PostgreSQL (Docker)..." -ForegroundColor Cyan
Push-Location $chainDir
docker compose up -d | Out-Null
Pop-Location
Write-Host "   PostgreSQL đã khởi động." -ForegroundColor Green

# -----------------------------
# Ham cho port san sang
# -----------------------------
function Wait-Port {
    param([string]$Port, [int]$TimeoutSeconds = 60)
    $start = Get-Date
    while ((Get-Date) - $start -lt (New-Timespan -Seconds $TimeoutSeconds)) {
        $test = Test-NetConnection -ComputerName 127.0.0.1 -Port $Port -InformationLevel Quiet -ErrorAction SilentlyContinue
        if ($test) { return $true }
        Start-Sleep -Milliseconds 500
    }
    return $false
}

# -----------------------------
# Bước 2: Hardhat node
# -----------------------------
if (Test-Path $backEndDir) {
    Write-Host "[2/4] Khởi động Hardhat node..." -ForegroundColor Cyan
    $logFile = Join-Path $env:TEMP "trustreview-hardhat.log"
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd `'$backEndDir`'; npm run chain:node 2>&1 | Tee-Object -FilePath `'$logFile`'"
    if (Wait-Port 8545 60) {
        Write-Host "   Hardhat node san sang (127.0.0.1:8545)." -ForegroundColor Green
    } else {
        Write-Warning "   Hardhat node chua phan hoi sau 60s. Xem log: $logFile"
    }
} else {
    Write-Warning "[2/4] Bo qua Hardhat node (thu muc back-end khong ton tai)."
}

# -----------------------------
# Bước 3: Node API
# -----------------------------
if (Test-Path $backEndDir) {
    Write-Host "[3/4] Khoi dong Node API..." -ForegroundColor Cyan
    $logFile = Join-Path $env:TEMP "trustreview-api.log"
    $pk = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80'
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "`$`env:TRUSTREVIEW_PRIVATE_KEY='$pk'; cd `'$backEndDir`'; npm run api:dev 2>&1 | Tee-Object -FilePath `'$logFile`'"
    if (Wait-Port 4100 60) {
        Write-Host "   Node API san sang (127.0.0.1:4100)." -ForegroundColor Green
    } else {
        Write-Warning "   Node API chua phan hoi sau 60s. Xem log: $logFile"
    }
} else {
    Write-Host "[3/4] Node API rieng khong co; Python API tich hop se chay o buoc 4."
}

# -----------------------------
# Bước 4: Dùng chung Python API (phục vụ UI + PostgreSQL API) rồi mở trang
# -----------------------------
Write-Host "[4/4] Khoi dong web server va mo trinh duyet..." -ForegroundColor Cyan
$port = 8000
$duongDan = "BlockChain_Luu_Ket_Qua_Phan_Loai_Review/Trang_Chinh.html"
$url = "http://127.0.0.1:$port/$duongDan"
$htmlFile = Join-Path $frontEndDir "Trang_Chinh.html"

if (-not (Test-Path $htmlFile)) {
    Write-Error "Khong tim thay file $htmlFile"
    exit 1
}

$dangChay = Test-NetConnection -ComputerName 127.0.0.1 -Port $port -InformationLevel Quiet -ErrorAction SilentlyContinue
if (-not $dangChay) {
    # Python API serves both the old blockchain UI and the review marketplace.
    $apiScript = Join-Path $root "MaNguon\BlockChain\start_project.py"
    Start-Process python -ArgumentList $apiScript -WorkingDirectory $root
    if (-not (Wait-Port $port 120)) {
        Write-Error "Python API khong khoi dong duoc o cong $port."
        exit 1
    }
} else {
    # Chỉ chấp nhận server thống nhất có API Blockchain, không phải static server.
    try {
        $thu = Invoke-WebRequest "http://127.0.0.1:$port/api/blockchain/overview" -UseBasicParsing -TimeoutSec 5
        if ($thu.StatusCode -ne 200) { throw "HTTP $($thu.StatusCode)" }
    } catch {
        Write-Warning "   Cong $port dang bi tien trinh khac chiem va khong phuc vu API du an."
        Write-Warning "   Hay tat tien trinh do roi chay lai script nay."
    }
}

Invoke-Item $url
Write-Host "   Da mo: $url" -ForegroundColor Green

Write-Host "=== HOAN TAT ===" -ForegroundColor Green
