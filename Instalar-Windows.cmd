@echo off
setlocal
pushd "%~dp0" || exit /b 1
echo 24a CICOM - Configuracao local do CLASP
echo Use uma pasta privada, fora do OneDrive. Nenhum envio sera feito.
if not exist package-lock.json goto extract
if not exist scripts\gas-setup.js goto extract
where node.exe >nul 2>&1
if not errorlevel 1 goto check
echo Node.js ausente. Para instalar a versao LTS pelo WinGet, pressione S.
choice /C SN /M "Instalar Node.js"
if errorlevel 2 goto fail
winget install --id OpenJS.NodeJS.LTS --exact --source winget
if errorlevel 1 goto nodehelp
set "PATH=%ProgramFiles%\nodejs;%PATH%"
:check
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||a===22&&b>=14?0:1)"
if errorlevel 1 goto nodehelp
call npm.cmd ci --include=dev --no-audit --no-fund
if errorlevel 1 goto fail
if /i "%~1"=="oauth" (
  call npm.cmd run gas:setup -- --custom
) else (
  call npm.cmd run gas:setup
)
if errorlevel 1 goto fail
echo Backup concluido. Guarde a pasta indicada em local privado.
pause
popd
exit /b 0
:nodehelp
echo Instale Node.js LTS em https://nodejs.org/ e execute novamente.
goto fail
:extract
echo Extraia o ZIP inteiro antes de abrir o instalador.
:fail
echo Configuracao interrompida. Nenhum push ou deploy foi executado.
pause
popd
exit /b 1
