@echo off
rem Builds Panfolder from source into the "dist" folder.
rem
rem Needs Go from https://go.dev/dl/ (any recent version). Go then downloads the
rem exact version named in src\go.mod by itself, so every build of the same source
rem gives the same exe, byte for byte.

setlocal
cd /d "%~dp0"

where go >nul 2>nul || (
  echo Go isn't installed. Get it from https://go.dev/dl/ and run this again.
  pause
  exit /b 1
)

rem Use exactly the Go version from the "go" line in src\go.mod, e.g. "go 1.27.5".
for /f "tokens=2" %%v in ('findstr /b /c:"go " src\go.mod') do set GOTOOLCHAIN=go%%v

rem Settings that change the exe, fixed so every build is the same.
set CGO_ENABLED=0
set GOOS=windows
set GOARCH=amd64
set GOAMD64=v1
set GOFLAGS=
set GOEXPERIMENT=

rem "-C src" builds the code in the src folder, -trimpath leaves out this PC's
rem folder names, -buildvcs=false leaves out git details (so a ZIP download and a
rem git clone give the same exe), "-s -w" leaves out data only debuggers use (a
rem third of the exe; error reports stay readable), and "-H windowsgui" makes it a
rem window app without a console.
set BUILD=go build -C src -trimpath -buildvcs=false -ldflags="-s -w -H windowsgui" -o ..\dist\Panfolder.exe .

echo Building with %GOTOOLCHAIN%...
if not exist dist mkdir dist
%BUILD% || (
  echo.
  echo The build failed.
  pause
  exit /b 1
)

rem The source revision, from git if this is a git checkout.
set REVISION=unknown, not a git checkout
for /f %%r in ('git rev-parse HEAD 2^>nul') do set REVISION=%%r
for /f %%s in ('git status --porcelain 2^>nul') do set CHANGED= plus uncommitted changes

set HASH=
for /f "skip=1 delims=" %%h in ('certutil -hashfile dist\Panfolder.exe SHA256') do (
  if not defined HASH set HASH=%%h
)

rem build-info.txt: what anyone needs to rebuild this exe and compare it.
(
  echo Panfolder build info
  echo.
  echo Source revision: %REVISION%%CHANGED%
  echo SHA-256 of Panfolder.exe: %HASH%
  echo.
  echo To rebuild: get the source at that revision, install Go, run build.bat.
  echo Build command: %BUILD%
  echo.
  echo The Go version, settings and libraries used:
  go version -m dist\Panfolder.exe
) > dist\build-info.txt

rem Whoever gets the exe has to get the licenses too.
copy /y LICENSE dist\LICENSE.txt >nul
copy /y THIRD-PARTY-LICENSES.txt dist >nul

echo.
echo Done: dist\Panfolder.exe
echo See dist\build-info.txt for how it was built.

rem Keep the window open when build.bat was started by double-clicking it.
echo %CMDCMDLINE% | findstr /i /c:"%~nx0" >nul && pause
