# Install Apiiro CLI 1.16.2

Each step downloads one release asset of v1.16.2, checks it against the SHA-256 written here, and installs nothing if the check fails. The CLI then updates itself to the version the organization selects in Apiiro.

## macOS / Linux

```bash
case "$(uname -s)-$(uname -m)" in
  Darwin-arm64) ASSET=apiiro-macos-arm64 SHA256=c8c4543d21909751b609b3fe199b4963f92ca28c286b3df7a3dea3004395306b ;;
  Darwin-x86_64) ASSET=apiiro-macos-x64 SHA256=d2181e734ffa898a9919dee54b29eb35cab4da48e0900471725bde4bc6bcc478 ;;
  Linux-x86_64) ASSET=apiiro-linux-x64 SHA256=8b79c03ac8fb4dfb783dd5cfad2fc3e6a4ecd96eb63bc36c284118bdec826adb ;;
  Linux-aarch64 | Linux-arm64) ASSET=apiiro-linux-arm64 SHA256=d7bcede5956b8bb70480ad9e83241afd415342a012a034d0ac69d665764134e4 ;;
  *) ASSET= ;;
esac &&
[ -n "$ASSET" ] &&
TMP=$(mktemp -d) &&
curl -fsSLo "$TMP/apiiro" "https://github.com/apiiro/marketplace/releases/download/v1.16.2/$ASSET" &&
if command -v sha256sum >/dev/null; then echo "$SHA256  $TMP/apiiro" | sha256sum -c -; else echo "$SHA256  $TMP/apiiro" | shasum -a 256 -c -; fi &&
chmod +x "$TMP/apiiro" && mkdir -p ~/.local/bin && mv "$TMP/apiiro" ~/.local/bin/apiiro &&
case ":$PATH:" in *":$HOME/.local/bin:"*) ;; *) echo 'Add to your shell profile: export PATH="$HOME/.local/bin:$PATH"' ;; esac
```

If the PATH line prints, add it to `~/.zshrc` or `~/.bashrc` and open a new shell. On any other platform, nothing is downloaded.

## Windows (PowerShell)

```powershell
$dir = Join-Path $env:LOCALAPPDATA 'Apiiro\bin'
$tmp = Join-Path $env:TEMP 'apiiro-win.exe'
Invoke-WebRequest -UseBasicParsing -Uri 'https://github.com/apiiro/marketplace/releases/download/v1.16.2/apiiro-win.exe' -OutFile $tmp
if ((Get-FileHash -Algorithm SHA256 $tmp).Hash -ne 'ebe8f26b2ac0fd5674e7dca1052a1e96c3fabb9561bca664b97769341a766583') { Remove-Item $tmp; throw 'Checksum mismatch: apiiro-win.exe was not installed' }
New-Item -ItemType Directory -Force $dir | Out-Null
Move-Item -Force $tmp (Join-Path $dir 'apiiro.exe')
if (($env:Path -split ';') -notcontains $dir) { "Add $dir to your user PATH and open a new terminal" }
```

## Other install methods

npm, Homebrew and RPM: point the user to https://github.com/apiiro/marketplace#installation.
