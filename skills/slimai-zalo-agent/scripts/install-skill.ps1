[CmdletBinding()]
param([string]$SkillsRoot, [switch]$Update, [switch]$SkipSetup, [switch]$NoShortcuts)
$ErrorActionPreference = 'Stop'
$source = [IO.Path]::GetFullPath((Split-Path $PSScriptRoot -Parent))
. (Join-Path $PSScriptRoot 'verify-package.ps1')
Test-SlimAIPackage $source
if (-not $SkillsRoot) {
    $codexRoot = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $env:USERPROFILE '.codex' }
    $SkillsRoot = Join-Path $codexRoot 'skills'
}
$target = [IO.Path]::GetFullPath((Join-Path $SkillsRoot 'slimai-zalo-agent'))
$allowedRoot = [IO.Path]::GetFullPath($SkillsRoot).TrimEnd('\') + '\'
if (-not $target.StartsWith($allowedRoot, [StringComparison]::OrdinalIgnoreCase)) { throw 'Đích skill nằm ngoài SkillsRoot.' }
New-Item -ItemType Directory -Force -Path $SkillsRoot|Out-Null
$installLockPath=Join-Path $SkillsRoot '.slimai-install.lock'
$installLock=[IO.File]::Open($installLockPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
try {
$dataRootForLock=if($env:SLIMAI_ZALO_DATA){$env:SLIMAI_ZALO_DATA}else{Join-Path $env:LOCALAPPDATA 'SlimAI\ZaloAgent'}
$bindingFile=Join-Path $dataRootForLock 'client-binding.json'
if(-not $env:SLIMAI_ZALO_CLIENT -and (Test-Path -LiteralPath $bindingFile)){
    $binding=Get-Content -LiteralPath $bindingFile -Raw|ConvertFrom-Json
    if(-not [IO.Path]::IsPathRooted($binding.clientModule) -or -not(Test-Path -LiteralPath $binding.clientModule -PathType Leaf)){throw 'Client binding khong hop le; can kiem tra duong dan CLI da chon.'}
    $env:SLIMAI_ZALO_CLIENT=$binding.clientModule
    if($binding.stateRoot){$dataRootForLock=[IO.Path]::GetFullPath($binding.stateRoot);$env:SLIMAI_ZALO_DATA=$dataRootForLock}
}
if(Test-Path -LiteralPath (Join-Path $dataRootForLock 'dispatch.lock')){throw 'Có đợt gửi đang chạy; chờ kết thúc trước cập nhật.'}
if ($source -ne $target) {
    New-Item -ItemType Directory -Force -Path $SkillsRoot | Out-Null
    $stage=[IO.Path]::GetFullPath((Join-Path $SkillsRoot ('slimai-zalo-agent-stage-'+[Guid]::NewGuid().ToString('N'))))
    if(-not $stage.StartsWith($allowedRoot,[StringComparison]::OrdinalIgnoreCase)){throw 'Staging path outside SkillsRoot'}
    Copy-Item -LiteralPath $source -Destination $stage -Recurse -ErrorAction Stop
    Test-SlimAIPackage $stage
    if (Test-Path -LiteralPath $target) {
        if (-not $Update) { throw "Skill đã tồn tại tại $target. Dùng -Update để nâng cấp có sao lưu; -SkipSetup giữ runtime đang chạy." }
        if ((Get-Item -LiteralPath $target).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Đích là junction/symlink; cần xác minh đích thật trước cập nhật.' }
        $backupRoot = Join-Path (Split-Path ([IO.Path]::GetFullPath($SkillsRoot)) -Parent) 'skill-backups'
        New-Item -ItemType Directory -Force -Path $backupRoot | Out-Null
        $backup = Join-Path $backupRoot ('slimai-zalo-agent-' + [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss-fff'))
        $backup=[IO.Path]::GetFullPath($backup)
        if(-not $backup.StartsWith(([IO.Path]::GetFullPath($backupRoot).TrimEnd('\')+'\'),[StringComparison]::OrdinalIgnoreCase)){throw 'Backup path outside backupRoot'}
        Move-Item -LiteralPath $target -Destination $backup -ErrorAction Stop
        Write-Host "Đã sao lưu bản cũ tại $backup"
        try{Move-Item -LiteralPath $stage -Destination $target -ErrorAction Stop}catch{Move-Item -LiteralPath $backup -Destination $target -ErrorAction Stop;throw}
    } else {
    New-Item -ItemType Directory -Force -Path $SkillsRoot | Out-Null
    Move-Item -LiteralPath $stage -Destination $target -ErrorAction Stop
    }
}
Write-Host "Đã cài skill SlimAI tại $target"
Write-Host 'Nếu Codex chưa nhận skill, mở cuộc chat mới hoặc khởi động lại ứng dụng. Gõ $slimai-zalo-agent để bắt đầu.'
if(-not $NoShortcuts){& (Join-Path $target 'scripts\create-shortcuts.ps1')}
if ($SkipSetup) { Write-Host 'Đã cập nhật skill. Chưa thay runtime/auth/listener/lịch. Khi bảo trì, chạy setup.ps1 nếu cần.'; return }
if ($env:SLIMAI_ZALO_CLIENT) {
    Write-Host 'Đang dùng lại client CLI đã chọn; SlimAI kiểm tra phiên và hướng dẫn bước tiếp theo.'
    & (Join-Path $target 'scripts\onboarding.ps1') -Action Start -DataRoot $dataRootForLock
    return
}
& (Join-Path $target 'scripts\onboarding.ps1') -Action Start -DataRoot $dataRootForLock
} finally {$installLock.Dispose();Remove-Item -LiteralPath $installLockPath -Force}
