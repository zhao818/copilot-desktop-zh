@echo off
chcp 65001 >nul
title GitHub Copilot ZH Launcher
setlocal

echo [copilot-zh] GitHub Copilot ZH launcher

rem --- locate github.exe ---
set "GITHUB_EXE="
if defined COPILOT_GITHUB_EXE set "GITHUB_EXE=%COPILOT_GITHUB_EXE%"
if not defined GITHUB_EXE if exist "%LOCALAPPDATA%\Programs\GitHub Copilot\github.exe" set "GITHUB_EXE=%LOCALAPPDATA%\Programs\GitHub Copilot\github.exe"
if not defined GITHUB_EXE if exist "%~dp0..\github.exe" set "GITHUB_EXE=%~dp0..\github.exe"
if not defined GITHUB_EXE (
  echo [copilot-zh] ERROR: github.exe not found. Set COPILOT_GITHUB_EXE to its full path.
  pause
  exit /b 1
)
echo [copilot-zh] github.exe: %GITHUB_EXE%

if not defined COPILOT_CDP_PORT set "COPILOT_CDP_PORT=9222"

rem --- WebView2 debug policy (HKLM) ---
rem --- Newer Copilot runs elevated; WebView2 ignores WEBVIEW2_* env vars and HKCU ---
rem --- policy for elevated hosts, so an HKLM policy is required to open the CDP port. ---
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-cdp-policy.ps1" -Action status >nul 2>&1
if errorlevel 1 (
  echo [copilot-zh] Configuring WebView2 debug policy, needs admin. UAC prompt may appear - click Yes.
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-cdp-policy.ps1" -Action enable -Port %COPILOT_CDP_PORT%
)

rem --- Node.js check ---
where node >nul 2>nul
if errorlevel 1 (
  echo [copilot-zh] ERROR: Node.js not found in PATH. Install from https://nodejs.org
  pause
  exit /b 1
)

rem --- start app and injector ---
rem --- Env var kept as fallback for non-elevated hosts. ---
set "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=%COPILOT_CDP_PORT% --remote-allow-origins=*"
start "" "%GITHUB_EXE%"
echo [copilot-zh] Starting Copilot and injector. Debug port: %COPILOT_CDP_PORT%
echo [copilot-zh] Press Ctrl+C to stop localization.
node "%~dp0inject.js" %COPILOT_CDP_PORT%
echo [copilot-zh] Injector exited. App may no longer be localized.
pause
