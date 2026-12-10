@echo off
setlocal
pushd "%~dp0" || exit /b 1
set "compiler=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%compiler%" set "compiler=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe"
if not exist "%compiler%" (
  echo Microsoft .NET Framework 4.x compiler was not found.
  popd
  exit /b 1
)
"%compiler%" /nologo /codepage:65001 /optimize+ /target:winexe /out:SystemLab.exe /reference:System.Windows.Forms.dll /reference:System.Drawing.dll *.cs
set "buildResult=%errorlevel%"
popd
exit /b %buildResult%
