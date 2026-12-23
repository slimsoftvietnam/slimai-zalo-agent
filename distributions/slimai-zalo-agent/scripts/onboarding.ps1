[CmdletBinding()]
param([ValidateSet('Start','Status','Guide','Support','Login')][string]$Action='Start',[string]$DataRoot)
$ErrorActionPreference='Stop'
if(-not $DataRoot){$DataRoot=if($env:SLIMAI_ZALO_DATA){$env:SLIMAI_ZALO_DATA}else{Join-Path $env:LOCALAPPDATA 'SlimAI\ZaloAgent'}}
$skillRoot=Split-Path $PSScriptRoot -Parent
$bindingPath=Join-Path $DataRoot 'client-binding.json'
if(-not $env:SLIMAI_ZALO_CLIENT -and (Test-Path -LiteralPath $bindingPath)){
    $binding=Get-Content -LiteralPath $bindingPath -Raw|ConvertFrom-Json
    $env:SLIMAI_ZALO_CLIENT=$binding.clientModule
    if($binding.stateRoot){$DataRoot=$binding.stateRoot}
}
$supportUrl='https://slim.vn/link/zalo'
$skillText=Get-Content -LiteralPath (Join-Path $skillRoot 'SKILL.md') -Raw
$version=[regex]::Match($skillText,'(?m)^\s+version:\s*"([0-9.]+)"').Groups[1].Value
Write-Host "=== SlimAI Zalo Agent $version · Trợ lý hướng dẫn ===" -ForegroundColor Cyan
if($Action -eq 'Guide'){Start-Process (Join-Path $skillRoot 'references\huong-dan.html');return}
if($Action -eq 'Support'){
    Write-Host "Hỗ trợ Zalo SlimAI: $supportUrl"
    Write-Host 'Khi cần, dùng run.ps1 diagnostics --out <tep-moi.json> để tạo bản chẩn đoán đã che dữ liệu. Không gửi thư mục auth, QR, cookie hoặc danh sách khách.'
    Start-Process $supportUrl;return
}
function Find-SlimAINode {
    foreach($candidateRoot in @($DataRoot,(Join-Path $env:LOCALAPPDATA 'SlimAI\ZaloAgent'))){
        $installationPath=Join-Path $candidateRoot 'installation.json'
        if(Test-Path -LiteralPath $installationPath){$installation=Get-Content -LiteralPath $installationPath -Raw|ConvertFrom-Json;if($installation.node -and (Test-Path -LiteralPath $installation.node -PathType Leaf)){return $installation.node}}
    }
    if($binding -and $binding.node -and (Test-Path -LiteralPath $binding.node -PathType Leaf)){return $binding.node}
    $nodeCommand=Get-Command node -ErrorAction SilentlyContinue
    if($nodeCommand){return $nodeCommand.Source}
    return $null
}
if($Action -ne 'Status' -and -not $env:SLIMAI_ZALO_CLIENT -and -not(Test-Path -LiteralPath (Join-Path $DataRoot 'installation.json'))){
    & (Join-Path $PSScriptRoot 'setup.ps1') -DataRoot $DataRoot
    if($LASTEXITCODE){throw 'Chưa cài xong; xem lỗi và liên hệ SlimAI.'}
}
$nodePath=Find-SlimAINode
if(-not $nodePath){
    Write-Host 'Chưa tìm thấy Node. Mở SlimAI - Bat dau sau khi cài bằng INSTALL.cmd; nếu đang dùng CLI riêng, cần đường dẫn Node của CLI đó.'
    Write-Host "Hỗ trợ SlimAI: $supportUrl"
    return
}
$env:SLIMAI_ZALO_DATA=$DataRoot
if($Action -eq 'Login'){& (Join-Path $PSScriptRoot 'zalo.ps1') login;return}
Write-Host 'Bước 1 · Kiểm tra cài đặt, trạng thái bền vững, bộ nhận và lịch cấu hình.'
$doctorLines=& $nodePath (Join-Path $PSScriptRoot 'doctor.mjs') --root $DataRoot --json
if($LASTEXITCODE -ne 0){throw "Chưa chạy được kiểm tra. Hỗ trợ SlimAI: $supportUrl"}
try{$check=($doctorLines -join [Environment]::NewLine)|ConvertFrom-Json}catch{throw 'Kết quả kiểm tra chưa đọc được; dùng SlimAI - Ho tro Zalo.'}
$storageText=if(-not $check.checks.storage.databaseExists){'chưa phát sinh dữ liệu'}elseif($check.checks.storage.databaseReadable){'sẵn sàng'}else{'cần kiểm tra'}
$listenerText=if(-not $check.checks.listener.required){'chưa cần cho tác vụ này'}elseif($check.checks.listener.healthy){'sẵn sàng'}else{'cần kiểm tra'}
Write-Host ('Runtime: '+$check.checks.runtime.mode+'; kho trạng thái: '+$storageText+'; bộ nhận: '+$listenerText)
if($check.checks.schedule.configured){
    Write-Host ('Ngân sách hôm nay: '+$check.checks.schedule.usedToday+'/'+$check.checks.schedule.dailyLimit+'; ca đủ điều kiện tiếp theo: '+$check.checks.schedule.nextEligibleSlot)
    if($check.checks.schedule.missedSlots.Count -gt 0){Write-Host ('Ca không có nhật ký bắt đầu: '+($check.checks.schedule.missedSlots -join ', ')) -ForegroundColor Yellow}
    Write-Host 'Đây là lịch trong cấu hình; cần đối chiếu lịch thực tế trong ứng dụng. Mức gửi cấu hình không phải ngưỡng an toàn do Zalo xác nhận.'
}
Write-Host ('Bước tiếp theo · '+$check.nextStep.message)
if($Action -eq 'Status'){
    Write-Host 'Kiểm tra này chỉ đọc dữ liệu cục bộ, chưa đăng nhập hoặc xác minh phiên từ xa.'
    Write-Host "Có vướng mắc? Nhắn SlimAI: $supportUrl"
    return
}
if($check.nextStep.code -in @('setup_runtime','wait_for_operation','review_state','review_account_hold','review_schedule','review_listener','check_listener','review_friend_stage')){
    Write-Host "Cần hoàn tất bước này trước. Hỗ trợ SlimAI: $supportUrl"
    return
}
Write-Host 'Bước 2 · Xác minh phiên CLI đã có; không sao chép cookie hoặc token.'
$statusLines=& (Join-Path $PSScriptRoot 'zalo.ps1') --json status
$statusExit=$LASTEXITCODE
try{$session=($statusLines -join [Environment]::NewLine)|ConvertFrom-Json}catch{$session=$null}
if($statusExit -ne 0 -or $null -eq $session){
    Write-Host "Chưa xác minh được phiên. Xem lỗi và dùng SlimAI - Kiem tra; hỗ trợ: $supportUrl"
    return
}
if(-not $session.loggedIn){
    if($session.activeAccount){
        Write-Host 'Có tài khoản đã lưu nhưng chưa xác minh được kết nối. Kiểm tra mạng và lỗi phiên trước; chỉ dùng SlimAI - Dang nhap khi phiên được xác nhận cần đăng nhập lại.'
    }else{
        Write-Host 'Bước tiếp theo · Mở SlimAI - Dang nhap, quét QR bằng Zalo điện thoại và xác nhận, rồi mở SlimAI - Bat dau.'
    }
    return
}
if($check.checks.identity.configured -and ([string]$session.ownId -ne [string]$check.checks.identity.senderId)){
    Write-Host 'Tài khoản CLI không khớp tài khoản trong kế hoạch. Chọn lại đúng phiên trước khi gửi; không tự thay người gửi trong kế hoạch.' -ForegroundColor Yellow
    return
}
Write-Host ('Phiên đã xác minh: '+$session.activeAccount.name+'. SlimAI dùng lại phiên này.') -ForegroundColor Green
Write-Host 'Bước 3 · Trong Codex gõ $slimai-zalo-agent và nêu mục tiêu, đúng người/nhóm nhận, nội dung, ảnh và phạm vi đã được phép. Trợ lý sẽ xem trước.'
Write-Host 'Sau gửi, xem bằng chứng từng phần. Thiếu mã tin cần đối chiếu; không tự gửi lại. Muốn theo dõi/lập lịch, yêu cầu rõ trong Codex; chỉ một listener cho mỗi tài khoản.'
Write-Host "Có vướng mắc? Nhắn Zalo SlimAI: $supportUrl. Chỉ gửi mô tả lỗi, phiên bản và bản diagnostics đã che dữ liệu."
