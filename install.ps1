# Installs the latest published Sophia release on Windows 10 or 11.
#
#   irm https://raw.githubusercontent.com/ziyad455/sophia/main/install.ps1 | iex
#
# The script downloads the installer from GitHub Releases, checks it against the
# release's SHA256SUMS file and installs Sophia for the current user. It never
# touches an existing library.
#
# Optional settings, as environment variables:
#   SOPHIA_VERSION      install this version instead of the latest, for example 1.0.0
#   SOPHIA_INTERACTIVE  set to 1 to step through the installer yourself
#   SOPHIA_DRY_RUN      set to 1 to download and verify, then print the install command
& {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue'
  $repo = 'ziyad455/sophia'
  $base = if ($env:SOPHIA_BASE_URL) { $env:SOPHIA_BASE_URL.TrimEnd('/') } else { "https://github.com/$repo/releases" }
  function Fail([string] $message) { throw "Sophia installer: $message" }

  if ($env:OS -ne 'Windows_NT') { Fail 'this script installs Sophia on Windows. On Linux use install.sh.' }
  if (-not [Environment]::Is64BitOperatingSystem) { Fail 'Sophia needs 64-bit Windows 10 or 11.' }
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

  $tag = $env:SOPHIA_VERSION
  if (-not $tag) {
    # GitHub answers with a redirect to the newest tag, or to the release list when there is none.
    $request = [Net.WebRequest]::Create("$base/latest")
    $request.AllowAutoRedirect = $false
    $request.UserAgent = 'sophia-installer'
    try { $response = $request.GetResponse() }
    catch { Fail "could not reach $base. Check your connection and try again." }
    $location = [string] $response.Headers['Location']
    $response.Close()
    if ($location -notmatch '/tag/([^/]+)$') {
      Fail "Sophia has no published release yet. Watch https://github.com/$repo/releases"
    }
    $tag = $Matches[1]
  }
  $version = $tag -replace '^v', ''
  if ($version -notmatch '^[0-9]+(\.[0-9]+)*$') { Fail "'$tag' is not a Sophia version such as 1.0.0." }
  $tag = "v$version"
  $file = "Sophia-$version-Windows-x64.exe"

  $work = Join-Path ([IO.Path]::GetTempPath()) ('sophia-' + [Guid]::NewGuid())
  New-Item -ItemType Directory -Path $work | Out-Null
  try {
    $installer = Join-Path $work $file
    $sums = Join-Path $work 'SHA256SUMS'
    Write-Host "Downloading Sophia $version for Windows"
    try { Invoke-WebRequest -UseBasicParsing -Uri "$base/download/$tag/$file" -OutFile $installer }
    catch { Fail "could not download $file from release $tag." }
    try { Invoke-WebRequest -UseBasicParsing -Uri "$base/download/$tag/SHA256SUMS" -OutFile $sums }
    catch { Fail "release $tag has no SHA256SUMS file, so the download cannot be verified." }

    $expected = $null
    foreach ($line in Get-Content -Path $sums) {
      $parts = $line.Trim() -split '\s+', 2
      if ($parts.Count -eq 2 -and $parts[1].TrimStart('*') -eq $file) { $expected = $parts[0] }
    }
    if (-not $expected) { Fail "SHA256SUMS does not list $file. Nothing was installed." }
    $actual = (Get-FileHash -Path $installer -Algorithm SHA256).Hash
    if ($actual -ne $expected) { Fail 'the download does not match its checksum. Nothing was installed.' }
    Write-Host 'Checksum verified'

    if ($env:SOPHIA_DRY_RUN) {
      Write-Host "Would run: $file /S"
      Write-Host 'Dry run finished. Nothing was installed.'
      return
    }
    if ($env:SOPHIA_INTERACTIVE) { $setup = Start-Process -FilePath $installer -Wait -PassThru }
    else { $setup = Start-Process -FilePath $installer -ArgumentList '/S' -Wait -PassThru }
    if ($setup.ExitCode -ne 0) { Fail "the installer stopped with code $($setup.ExitCode)." }
    Write-Host "Sophia $version is installed. Open it from the Start menu."
  }
  finally {
    Remove-Item -Recurse -Force -Path $work -ErrorAction SilentlyContinue
  }
}
