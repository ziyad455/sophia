# Exercises install.ps1 against a local fake release. Nothing is installed on this computer.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$work = Join-Path ([IO.Path]::GetTempPath()) ('sophia-test-' + [Guid]::NewGuid())
$release = Join-Path $work 'site/download/v9.9.9'
New-Item -ItemType Directory -Path $release | Out-Null
$port = 18474
$file = 'Sophia-9.9.9-Windows-x64.exe'
$server = $null

function Serve([string[]] $tag) {
  if ($script:server) { Stop-Process -Id $script:server.Id -Force -ErrorAction SilentlyContinue }
  $arguments = @((Join-Path $root 'scripts/fake-release.py'), (Join-Path $work 'site'), $port) + $tag
  $script:server = Start-Process -FilePath python -ArgumentList $arguments -PassThru -NoNewWindow
  foreach ($attempt in 1..30) {
    try { Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$port/" | Out-Null; return } catch { Start-Sleep -Milliseconds 200 }
  }
  throw 'fake release server did not start'
}
function Install([string] $shell) {
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $text = (& $shell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'install.ps1') 2>&1 | Out-String)
  $ErrorActionPreference = $previous
  [pscustomobject]@{ Code = $LASTEXITCODE; Text = $text }
}
function Expect([string] $needle, $result) {
  if (-not $result.Text.Contains($needle)) { throw "FAIL: expected '$needle' in: $($result.Text)" }
}

try {
  $env:SOPHIA_BASE_URL = "http://127.0.0.1:$port"
  $env:SOPHIA_DRY_RUN = '1'
  $shells = @('powershell', 'pwsh') | Where-Object { Get-Command $_ -ErrorAction SilentlyContinue }
  foreach ($shell in $shells) {
    Set-Content -Path (Join-Path $release $file) -Value 'fake installer'
    $hash = (Get-FileHash -Path (Join-Path $release $file) -Algorithm SHA256).Hash.ToLower()
    Set-Content -Path (Join-Path $release 'SHA256SUMS') -Value "$hash  $file"

    Serve @('v9.9.9')
    $result = Install $shell
    Expect 'Checksum verified' $result
    Expect "Would run: $file /S" $result
    if ($result.Code -ne 0) { throw "FAIL: dry run exited with $($result.Code)" }
    Write-Host "ok   $shell resolves the latest release and verifies it"

    Add-Content -Path (Join-Path $release $file) -Value 'tampered'
    $result = Install $shell
    Expect 'does not match its checksum' $result
    if ($result.Code -eq 0) { throw 'FAIL: a tampered download was accepted' }
    Write-Host "ok   $shell refuses a tampered download"

    Serve @()
    $result = Install $shell
    Expect 'no published release yet' $result
    if ($result.Code -eq 0) { throw 'FAIL: a missing release was accepted' }
    Write-Host "ok   $shell explains a repository without a release"
  }
}
finally {
  if ($server) { Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue }
  Remove-Item -Recurse -Force -Path $work -ErrorAction SilentlyContinue
}
# The last case fails on purpose. Do not let its exit code become this script's.
exit 0
