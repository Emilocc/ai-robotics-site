@echo off
chcp 65001 >nul
title Сайт «ИИ в робототехнике» — КНИТУ-КАИ
echo.
echo   Запуск сайта «ИИ в робототехнике»...
echo.

rem Node из среды DSH, иначе — node из PATH
set "NODE_EXE=C:\Users\hamid\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
if not exist "%NODE_EXE%" set "NODE_EXE=node"

start "" http://127.0.0.1:8123/
"%NODE_EXE%" "%~dp0server.cjs"
