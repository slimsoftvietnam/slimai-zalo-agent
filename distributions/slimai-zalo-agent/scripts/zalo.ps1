# Usage: ./zalo.ps1 --json status
$ErrorActionPreference = 'Stop'
$bindingRoot=if($env:SLIMAI_ZALO_DATA){$env:SLIMAI_ZALO_DATA}else{Join-Path $env:LOCALAPPDATA 'SlimAI\ZaloAgent'}
$bindingFile=Join-Path $bindingRoot 'client-binding.json'
if(-not $env:SLIMAI_ZALO_CLIENT -and (Test-Path -LiteralPath $bindingFile)){$binding=Get-Content -LiteralPath $bindingFile -Raw|ConvertFrom-Json;$env:SLIMAI_ZALO_CLIENT=$binding.clientModule;if($binding.stateRoot){$env:SLIMAI_ZALO_DATA=$binding.stateRoot}}
if ($env:SLIMAI_ZALO_CLIENT) {
    if (-not [IO.Path]::IsPathRooted($env:SLIMAI_ZALO_CLIENT) -or -not (Test-Path -LiteralPath $env:SLIMAI_ZALO_CLIENT -PathType Leaf)) { throw 'SLIMAI_ZALO_CLIENT phải là đường dẫn tuyệt đối tới core/zalo-client.js hiện có.' }
    $entry = Join-Path (Split-Path (Split-Path $env:SLIMAI_ZALO_CLIENT -Parent) -Parent) 'index.js'
    if (-not (Test-Path -LiteralPath $entry)) { throw 'Không thấy CLI index.js cùng repo đã chọn.' }
    $nodeCommand = Get-Command node -ErrorAction Stop
    & $nodeCommand.Source $entry @args
    exit $LASTEXITCODE
}
$dataRoot = if ($env:SLIMAI_ZALO_DATA) { $env:SLIMAI_ZALO_DATA } else { Join-Path $env:LOCALAPPDATA 'SlimAI\ZaloAgent' }
$configPath = Join-Path $dataRoot 'installation.json'
if (-not (Test-Path -LiteralPath $configPath)) {
    & (Join-Path $PSScriptRoot 'setup.ps1') -DataRoot $dataRoot
}
$config = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json
$env:SLIMAI_ZALO_HOME = Join-Path $dataRoot 'auth'
& $config.node (Join-Path $config.runtime 'src\index.js') @args
exit $LASTEXITCODE
