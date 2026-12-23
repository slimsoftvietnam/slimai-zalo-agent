[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$skillRoot=Split-Path $PSScriptRoot -Parent
$desktop=[Environment]::GetFolderPath('Desktop')
if(-not $desktop){$desktop=Join-Path $env:USERPROFILE 'Desktop'}
$folder=Join-Path $desktop 'SlimAI Zalo Agent'
New-Item -ItemType Directory -Path $folder -Force|Out-Null
$shell=New-Object -ComObject WScript.Shell
foreach($item in @(@('Bat dau','Start'),@('Kiem tra','Status'),@('Dang nhap','Login'),@('Huong dan','Guide'),@('Ho tro Zalo','Support'))){
 $shortcut=$shell.CreateShortcut((Join-Path $folder ('SlimAI - '+$item[0]+'.lnk')))
 $shortcut.TargetPath=(Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe')
 $shortcut.Arguments='-NoProfile -ExecutionPolicy Bypass -NoExit -File "'+(Join-Path $PSScriptRoot 'onboarding.ps1')+'" -Action '+$item[1]
 $shortcut.WorkingDirectory=$skillRoot;$shortcut.Description='SlimAI Zalo Agent · '+$item[0];$shortcut.Save()
}
Write-Host "Đã tạo 5 shortcut SlimAI trong $folder"
