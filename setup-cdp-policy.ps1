#requires -version 5.1
<#!
  WebView2 remote-debug policy helper for GitHub Copilot desktop (Windows).

  Why: Copilot v1.7+ runs its WebView2 host elevated. Microsoft Edge WebView2
  ignores WEBVIEW2_* env vars and HKCU policies for elevated hosts - only HKLM
  AdditionalBrowserArguments still applies. See:
  https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/security
    #for-an-elevated-host-app-use-appropriate-override-flags

  Usage:
    powershell -File setup-cdp-policy.ps1 -Action enable  [-Port 9222]
    powershell -File setup-cdp-policy.ps1 -Action status
    powershell -File setup-cdp-policy.ps1 -Action disable
!#>
param(
  [ValidateSet('enable', 'disable', 'status')][string]$Action = 'status',
  [int]$Port = 9222
)

$ErrorActionPreference = 'Stop'
$Key = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments'
$Name = 'github.exe'
$Value = "--remote-debugging-port=$Port --remote-allow-origins=*"

function Test-Admin {
  $principal = New-Object Security.Principal.WindowsPrincipal(
    [Security.Principal.WindowsIdentity]::GetCurrent()
  )
  $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

switch ($Action) {
  'status' {
    $v = $null
    if (Test-Path $Key) {
      $v = (Get-ItemProperty -Path $Key -Name $Name -ErrorAction SilentlyContinue).$Name
    }
    if ($v -match [regex]::Escape("--remote-debugging-port=$Port")) {
      Write-Output "ENABLED: $Name = $v"
      exit 0
    }
    Write-Output "NOT SET (expected port $Port)"
    exit 1
  }
  'enable' {
    if (-not (Test-Admin)) {
      Write-Output '[copilot-zh] Requesting administrator rights to write HKLM policy...'
      $argList = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Action enable -Port $Port"
      Start-Process -FilePath 'powershell.exe' -ArgumentList $argList -Verb RunAs -Wait
      exit 0
    }
    New-Item -Path $Key -Force | Out-Null
    New-ItemProperty -Path $Key -Name $Name -Value $Value -PropertyType String -Force | Out-Null
    Write-Output "[copilot-zh] HKLM policy set: $Name = $Value"
  }
  'disable' {
    if (-not (Test-Admin)) {
      Write-Output '[copilot-zh] Requesting administrator rights to remove HKLM policy...'
      $argList = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Action disable"
      Start-Process -FilePath 'powershell.exe' -ArgumentList $argList -Verb RunAs -Wait
      exit 0
    }
    if (Test-Path $Key) {
      Remove-ItemProperty -Path $Key -Name $Name -ErrorAction SilentlyContinue
      Write-Output "[copilot-zh] HKLM policy removed: $Name"
    } else {
      Write-Output '[copilot-zh] Policy key not present, nothing to remove.'
    }
  }
}
