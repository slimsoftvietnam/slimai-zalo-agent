function Test-SlimAIPackage([string]$Root) {
 $manifest=Join-Path $Root 'checksums.sha256'
 if(-not(Test-Path -LiteralPath $manifest)){throw 'Thiếu checksums.sha256; không chạy gói chưa xác minh.'}
 $absolute=[IO.Path]::GetFullPath($Root).TrimEnd('\')+'\'
 $known=New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
 [void]$known.Add([IO.Path]::GetFullPath($manifest))
 foreach($line in Get-Content -LiteralPath $manifest){
  if(-not $line.Trim()){continue};if($line -notmatch '^([a-f0-9]{64})  (.+)$'){throw 'Manifest không hợp lệ.'}
  $expected=$Matches[1];$relative=$Matches[2];$path=[IO.Path]::GetFullPath((Join-Path $Root $relative))
  if(-not $path.StartsWith($absolute,[StringComparison]::OrdinalIgnoreCase)){throw 'Manifest thoát khỏi thư mục skill.'}
  [void]$known.Add($path)
  if(-not(Test-Path -LiteralPath $path -PathType Leaf) -or (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expected){throw "Tệp lỗi checksum: $relative"}
 }
 foreach($file in Get-ChildItem -LiteralPath $Root -Recurse -File -Force){if(-not $known.Contains($file.FullName)){throw ('Tệp ngoài manifest: '+$file.Name)}}
}
