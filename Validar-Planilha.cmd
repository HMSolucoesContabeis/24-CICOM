@echo off
setlocal
pushd "%~dp0" || exit /b 1
where node.exe >nul 2>&1 || goto nodehelp
where gcloud.cmd >nul 2>&1 || goto cloudhelp
call npm.cmd ci --include=dev --no-audit --no-fund
if errorlevel 1 goto fail
set "CLOUDSDK_CONFIG=%LOCALAPPDATA%\CICOM\gcloud"
set "GOOGLE_APPLICATION_CREDENTIALS="
set /p "SHEETS_ACCOUNT=Cole o e-mail da conta de servico e pressione Enter: "
if not defined SHEETS_ACCOUNT goto fail
set /p "SHEETS_URL=Cole o link da aba de respostas do Google Sheets e pressione Enter: "
if not defined SHEETS_URL goto fail
echo Escolha sua conta de desenvolvimento autorizada no navegador.
if not exist "%CLOUDSDK_CONFIG%\application_default_credentials.json" call gcloud.cmd auth application-default login --disable-quota-project
if errorlevel 1 goto fail
set "GOOGLE_APPLICATION_CREDENTIALS=%CLOUDSDK_CONFIG%\application_default_credentials.json"
if not exist "%GOOGLE_APPLICATION_CREDENTIALS%" goto fail
call npm.cmd run build
if errorlevel 1 goto fail
call npm.cmd run sheets:check -- --panel
if errorlevel 1 goto fail
echo Validacao concluida. Nenhuma resposta foi gravada.
pause
popd
exit /b 0
:nodehelp
echo Instale Node.js 24 LTS em https://nodejs.org/
goto fail
:cloudhelp
echo Instale a Google Cloud CLI em https://cloud.google.com/sdk/docs/install e reabra o arquivo.
:fail
echo Validacao interrompida. Consulte o guia em apps/sheets/README.md
pause
popd
exit /b 1
