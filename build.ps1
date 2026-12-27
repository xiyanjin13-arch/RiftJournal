param(
    [string]$Python = 'python',
    [switch]$Offline,
    [switch]$Package
)
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    $env:PYTHONUTF8='1'
    $flags = @()
    if ($Offline) { $flags += '--offline' }
    & $Python -B prepare.py @flags
    if ($LASTEXITCODE -ne 0) { throw 'Could not prepare static assets or runtime' }
    & "$PSScriptRoot\compile.ps1"
    & $Python -B tests/smoke.py
    if ($LASTEXITCODE -ne 0) { throw 'Backend test failed' }
    & node tests/scope.cjs
    if ($LASTEXITCODE -ne 0) { throw 'Frontend test failed' }
    if ($Package) {
        & $Python -B package.py
        if ($LASTEXITCODE -ne 0) { throw 'Package verification failed' }
    }
} finally {
    Pop-Location
}
