@echo off
rem ============================================================
rem  出处 / 署名：
rem   本启动器基于 zhao818/copilot-desktop-zh (MIT License) 的同名启动器修改而来，
rem   原有内容著作权归原作者 zhao818 所有。
rem   由 qy0214 新增的部分：自动定位 github.exe、已运行实例提示、找不到时友好报错。
rem   未使用任何第三方项目的代码。
rem ============================================================
chcp 65001 >nul
title GitHub Copilot ZH Launcher
echo [copilot-zh] Starting GitHub Copilot with Chinese localization...

rem --- locate github.exe (works whether this folder is placed inside the install dir or not) ---
set "COPILOT_EXE=%~dp0..\github.exe"
if not exist "%COPILOT_EXE%" set "COPILOT_EXE=%LOCALAPPDATA%\Programs\GitHub Copilot\github.exe"
if not exist "%COPILOT_EXE%" set "COPILOT_EXE=%ProgramFiles%\GitHub Copilot\github.exe"
if not exist "%COPILOT_EXE%" set "COPILOT_EXE=%ProgramFiles(x86)%\GitHub Copilot\github.exe"
if not exist "%COPILOT_EXE%" set "COPILOT_EXE=%LOCALAPPDATA%\GitHubCopilot\github.exe"
if not exist "%COPILOT_EXE%" goto :notfound
echo [copilot-zh] Found app: %COPILOT_EXE%

rem If a normal (non-debug) instance is already running, the debug port will not open.
tasklist /fi "imagename eq github.exe" 2>nul | find /i "github.exe" >nul
if %errorlevel%==0 echo [copilot-zh] NOTE: github.exe is already running. Close it first, otherwise the debug port 9222 may not open.

set WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222 --lang=zh-CN
start "" "%COPILOT_EXE%"

where node >nul 2>nul
if %errorlevel%==0 (
  set NODE_CMD=node
) else (
  echo [copilot-zh] ERROR: Node.js not found in PATH. Please install Node.js: https://nodejs.org
  echo [copilot-zh] Then run this launcher again.
  pause
  exit /b 1
)
"%NODE_CMD%" "%~dp0inject.js"
echo [copilot-zh] Injector exited. The app may no longer be localized.
pause
exit /b 0

:notfound
echo [copilot-zh] ERROR: github.exe not found.
echo [copilot-zh] Put this whole folder inside the GitHub Copilot install folder,
echo [copilot-zh] or set COPILOT_EXE in this launcher to the full github.exe path.
pause
exit /b 1
