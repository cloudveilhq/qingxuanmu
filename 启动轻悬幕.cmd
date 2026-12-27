@echo off
setlocal
set "ELECTRON_RUN_AS_NODE="
set "CANVAS_DATA_DIR="
start "" /D "%SystemRoot%" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0." %*
