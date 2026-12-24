[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Get-AppxPackage | Where-Object {$_.IsFramework -eq $false -and $_.IsResourcePackage -eq $false} | ForEach-Object {
  $pkg = $_
  if (-not $pkg.InstallLocation) { return }
  $manifestPath = Join-Path $pkg.InstallLocation 'AppxManifest.xml'
  if (-not (Test-Path $manifestPath)) { return }
  try { $manifest = [xml](Get-Content $manifestPath -EA SilentlyContinue) } catch { return }
  if (-not $manifest) { return }
  $appId = $manifest.Package.Applications.Application.Id
  if (-not $appId) { return }
  if ($appId -is [array]) { $appId = $appId[0] }

  $iconPath = ''
  $logoRel = ''
  try {
    $ve = $manifest.Package.Applications.Application.VisualElements
    if ($ve) {
      $logoRel = $ve.Square150x150Logo
      if (-not $logoRel) { $logoRel = $ve.Square44x44Logo }
      if (-not $logoRel) { $logoRel = $ve.Logo }
    }
  } catch {}

  if ($logoRel) {
    $logoRel = $logoRel -replace '/', '\'
    $logoBase = Join-Path $pkg.InstallLocation $logoRel
    $logoDir  = Split-Path $logoBase
    $logoFile = Split-Path $logoBase -Leaf
    $logoName = [System.IO.Path]::GetFileNameWithoutExtension($logoFile)
    $logoExt  = [System.IO.Path]::GetExtension($logoFile)
    if (Test-Path $logoBase) {
      $iconPath = $logoBase
    } elseif (Test-Path $logoDir) {
      $candidates = @(
        ($logoName + '.scale-200'      + $logoExt),
        ($logoName + '.scale-150'      + $logoExt),
        ($logoName + '.scale-100'      + $logoExt),
        ($logoName + '.targetsize-256' + $logoExt),
        ($logoName + '.targetsize-96'  + $logoExt),
        ($logoName + '.targetsize-64'  + $logoExt)
      )
      foreach ($c in $candidates) {
        $fp = Join-Path $logoDir $c
        if (Test-Path $fp) { $iconPath = $fp; break }
      }
      if (-not $iconPath) {
        $found = Get-ChildItem $logoDir -Filter ($logoName + '*' + $logoExt) -EA SilentlyContinue | Sort-Object Length -Descending | Select-Object -First 1
        if ($found) { $iconPath = $found.FullName }
      }
    }
  }

  if (-not $iconPath) {
    $assetsDir = Join-Path $pkg.InstallLocation 'Assets'
    if (Test-Path $assetsDir) {
      @(
        'Square150x150Logo.scale-200.png','Square150x150Logo.scale-100.png',
        'Square44x44Logo.targetsize-256.png','Square44x44Logo.targetsize-96.png',
        'StoreLogo.scale-200.png','StoreLogo.png',
        'Square44x44Logo.targetsize-64.png','Square44x44Logo.targetsize-48.png',
        'Square44x44Logo.scale-200.png','Square44x44Logo.png'
      ) | ForEach-Object {
        if (-not $iconPath) { $fp = Join-Path $assetsDir $_; if (Test-Path $fp) { $iconPath = $fp } }
      }
      if (-not $iconPath) {
        $found = Get-ChildItem $assetsDir -Filter 'Square150x150Logo*.png' -EA SilentlyContinue | Sort-Object Length -Descending | Select-Object -First 1
        if ($found) { $iconPath = $found.FullName }
      }
      if (-not $iconPath) {
        $found = Get-ChildItem $assetsDir -Filter 'Square44x44Logo*.png' -EA SilentlyContinue | Sort-Object Length -Descending | Select-Object -First 1
        if ($found) { $iconPath = $found.FullName }
      }
      if (-not $iconPath) {
        $found = Get-ChildItem $assetsDir -Recurse -Filter '*.png' -EA SilentlyContinue | Sort-Object Length -Descending | Select-Object -First 1
        if ($found) { $iconPath = $found.FullName }
      }
    }
  }

  $launchUri   = 'shell:AppsFolder\' + $pkg.PackageFamilyName + '!' + $appId
  $displayName = if ($manifest.Package.Properties.DisplayName -and -not $manifest.Package.Properties.DisplayName.StartsWith('ms-resource:')) {
    $manifest.Package.Properties.DisplayName
  } else {
    $pkg.Name
  }
  # Paquetes de sistema sin nombre legible (p. ej. "1527c705-839a-...") no
  # sirven como apps de usuario: se omiten para no llenar la lista de basura.
  if ($displayName -match '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-') { return }
  Write-Output ($displayName + '|' + $launchUri + '|' + $iconPath)
}
