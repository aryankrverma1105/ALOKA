# One-click ALOKA PostgreSQL Startup, Migration & Seed Script
# Run this after Docker Desktop is installed and showing "Engine running".

Set-Location "d:\Lighting Gantri"

Write-Host "1. Starting local PostgreSQL 16 via Docker Compose..." -ForegroundColor Cyan
docker compose up -d
if ($LASTEXITCODE -ne 0) {
  Write-Host "ERROR: Docker is not running yet. Open Docker Desktop and wait for 'Engine running'." -ForegroundColor Red
  exit 1
}

Write-Host "2. Waiting for PostgreSQL healthcheck..." -ForegroundColor Cyan
$ready = $false
for ($i = 0; $i -lt 30; $i++) {
  $status = docker inspect --format='{{.State.Health.Status}}' aloka-postgres 2>$null
  if ($status -eq "healthy") {
    $ready = $true
    break
  }
  Start-Sleep -Seconds 2
}

if (-not $ready) {
  Write-Host "WARNING: PostgreSQL did not report healthy within 60s. Check: docker compose logs postgres" -ForegroundColor Yellow
} else {
  Write-Host "PostgreSQL is healthy!" -ForegroundColor Green
}

Write-Host "3. Applying Prisma PostgreSQL migrations..." -ForegroundColor Cyan
npm run db:migrate:deploy
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "4. Seeding ALOKA initial data (idempotent)..." -ForegroundColor Cyan
npm run db:seed
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "`nAll done! You can now log in at http://localhost:5173/admin" -ForegroundColor Green
Write-Host "Email:    admin@aloka.in" -ForegroundColor White
Write-Host "Password: AlokaAdmin#2026!" -ForegroundColor White
