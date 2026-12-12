# setup-first-admin.ps1 — one-command first production account provisioning.
#
# Run from the repo root in PowerShell:
#   .\scripts\setup-first-admin.ps1
#
# Prompts (all hidden where sensitive):
#   1. Turso DB token for pod-internal (Turso dashboard → pod-internal → Tokens → Create)
#   2. Admin email, display name, and a new password (min 8 chars)
# Then runs scripts/create-user.mts against pod-internal with INTERNAL_MODE=0
# for this shell only (production stays in internal mode).
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot\..

# Prefer the portable Node 22 used for this repo on this machine if present.
$portableNode = "C:\Users\amotc\AppData\Local\Temp\opencode\node22\node-v22.20.0-win-x64"
if (Test-Path $portableNode) {
  $env:PATH = "$portableNode;" + $env:PATH
}

function Read-Secret([string]$Prompt) {
  $secure = Read-Host -Prompt $Prompt -AsSecureString
  $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try {
    return [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
  } finally {
    [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  }
}

Write-Host "FirstMileDev PoD — first production account setup" -ForegroundColor Cyan
Write-Host "Target: pod-internal (Turso, org anselme23)`n"

$env:TURSO_DATABASE_URL = "libsql://pod-internal-anselme23.aws-us-east-2.turso.io"
$env:TURSO_AUTH_TOKEN  = Read-Secret "Paste pod-internal DB token (input hidden)"
$env:CREATE_USER_EMAIL = (Read-Host "Admin email").Trim()
$env:CREATE_USER_NAME  = (Read-Host "Display name").Trim()
$env:CREATE_USER_PASSWORD = Read-Secret "Set admin password (min 8 chars, input hidden)"
$env:INTERNAL_MODE = "0"
Remove-Item Env:NEXT_PUBLIC_INTERNAL_MODE -ErrorAction SilentlyContinue

if ($env:TURSO_AUTH_TOKEN.Length -lt 100) {
  Write-Host "WARNING: token looks too short ($($env:TURSO_AUTH_TOKEN.Length) chars) — did you paste the full token from Turso dashboard > pod-internal > Tokens?" -ForegroundColor Yellow
}

try {
  & npx tsx scripts/create-user.mts
  if ($LASTEXITCODE -eq 0) {
    Write-Host "`nDone. Sign in at: https://pod-blue-nine.vercel.app/sign-in" -ForegroundColor Green
  }
} finally {
  # Scrub secrets from this shell session.
  $env:TURSO_AUTH_TOKEN = $null
  $env:CREATE_USER_PASSWORD = $null
}
