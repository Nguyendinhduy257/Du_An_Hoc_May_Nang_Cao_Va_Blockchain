# Chay tat ca dich vu TrustReview (mot lan)
# Chay o thu muc goc repo bang: .\ThuMucKhoiChay\4_Chay_Tat_Ca.ps1
$ErrorActionPreference = "Stop"
$root = Resolve-Path "$PSScriptRoot\.."

# 1. PostgreSQL (Docker)
Write-Host "Khoi dong PostgreSQL (Docker)..." -ForegroundColor Cyan
Push-Location "$root\ThuMucChienKhai"
docker compose up -d
Pop-Location

# 2. Mo 3 cua so terminal moi cho Hardhat, Node API, UI
Write-Host "Khoi dong Hardhat node, Node API va UI..." -ForegroundColor Cyan
Push-Location "$root\TrustReview"
$env:TRUSTREVIEW_PRIVATE_KEY = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80'

Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd `'$root\TrustReview`'; npm run chain:node"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd `'$root\TrustReview`'; `$`env:TRUSTREVIEW_PRIVATE_KEY='0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80'; npm run api:dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd `'$root\TrustReview`'; npm run ui:dev"
Pop-Location

Write-Host "Da khoi dong tat ca dich vu." -ForegroundColor Green
Write-Host "UI: http://127.0.0.1:5173/" -ForegroundColor Cyan
Write-Host "API: http://127.0.0.1:4100" -ForegroundColor Cyan
Write-Host "Hardhat: http://127.0.0.1:8545/" -ForegroundColor Cyan
Read-Host "Nhan Enter de dong cua so nay"
