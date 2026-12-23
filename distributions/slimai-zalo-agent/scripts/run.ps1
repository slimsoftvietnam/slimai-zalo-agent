# Usage: ./run.ps1 campaign <plan.json> --limit 1 --send
$ErrorActionPreference = 'Stop'
$skillRootForLock=Split-Path $PSScriptRoot -Parent
if ($args.Count -lt 1 -or $args[0] -notin @('campaign','monitor','friends','bulletin','history','report','doctor','diagnostics','reconcile','troubleshoot')) { throw 'Dùng run.ps1 campaign|monitor|friends|bulletin|history|report|doctor|diagnostics|reconcile|troubleshoot ...' }
$scriptName = $args[0]
$remaining = @($args | Select-Object -Skip 1)
if($scriptName -in @('doctor','diagnostics','report','reconcile','troubleshoot')){
    # Read-only: never install, log in or import the selected Zalo client.
    $checkRoot=if($env:SLIMAI_ZALO_DATA){$env:SLIMAI_ZALO_DATA}else{Join-Path $env:LOCALAPPDATA 'SlimAI\ZaloAgent'}
    $checkInstallation=Join-Path $checkRoot 'installation.json'
    $diagnosticNode=$null
    if(Test-Path -LiteralPath $checkInstallation){$installed=Get-Content -LiteralPath $checkInstallation -Raw|ConvertFrom-Json;if($installed.node -and (Test-Path -LiteralPath $installed.node -PathType Leaf)){$diagnosticNode=$installed.node}}
    if(-not $diagnosticNode){$nodeCommand=Get-Command node -ErrorAction SilentlyContinue;if($nodeCommand){$diagnosticNode=$nodeCommand.Source}}
    if(-not $diagnosticNode){throw 'Chưa tìm thấy Node. Mở SlimAI - Bat dau để tự cài thành phần còn thiếu; kiểm tra không tự cài hoặc đăng nhập.'}
    & $diagnosticNode (Join-Path $PSScriptRoot ($scriptName+'.mjs')) @remaining
    exit $LASTEXITCODE
}
if(Test-Path -LiteralPath (Join-Path (Split-Path $skillRootForLock -Parent) '.slimai-install.lock')){throw 'SlimAI đang cập nhật; vui lòng chạy lại sau khi cài xong.'}
$bindingRoot=if($env:SLIMAI_ZALO_DATA){$env:SLIMAI_ZALO_DATA}else{Join-Path $env:LOCALAPPDATA 'SlimAI\ZaloAgent'}
$bindingFile=Join-Path $bindingRoot 'client-binding.json'
if(-not $env:SLIMAI_ZALO_CLIENT -and (Test-Path -LiteralPath $bindingFile)){$binding=Get-Content -LiteralPath $bindingFile -Raw|ConvertFrom-Json;$env:SLIMAI_ZALO_CLIENT=$binding.clientModule;if($binding.stateRoot){$env:SLIMAI_ZALO_DATA=$binding.stateRoot}}
if ($env:SLIMAI_ZALO_CLIENT) {
    if (-not [IO.Path]::IsPathRooted($env:SLIMAI_ZALO_CLIENT) -or -not (Test-Path -LiteralPath $env:SLIMAI_ZALO_CLIENT -PathType Leaf)) { throw 'SLIMAI_ZALO_CLIENT phải trỏ tới core/zalo-client.js hiện có, đường dẫn tuyệt đối.' }
    $nodeCommand = Get-Command node -ErrorAction Stop
    & $nodeCommand.Source (Join-Path $PSScriptRoot ($scriptName + '.mjs')) @remaining
    exit $LASTEXITCODE
}
$dataRoot = if ($env:SLIMAI_ZALO_DATA) { $env:SLIMAI_ZALO_DATA } else { Join-Path $env:LOCALAPPDATA 'SlimAI\ZaloAgent' }
$configPath = Join-Path $dataRoot 'installation.json'
if (-not (Test-Path -LiteralPath $configPath)) { & (Join-Path $PSScriptRoot 'setup.ps1') -DataRoot $dataRoot }
$config = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json
& $config.node (Join-Path $PSScriptRoot ($scriptName + '.mjs')) @remaining
exit $LASTEXITCODE
