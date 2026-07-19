# Publica uma atualizacao do Shift Studio.
# Regenera o manifest e envia ao GitHub. Os apps instalados se atualizam ao reabrir.
# Uso:  .\release.ps1 "mensagem do que mudou"
param([string]$msg = "atualizacao")
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

Write-Host "1/3 Gerando manifest..."
node tools/make-manifest.js

Write-Host "2/3 Commitando..."
git add -A
git commit -m $msg

Write-Host "3/3 Enviando ao GitHub..."
git push

Write-Host ""
Write-Host "Publicado! Os apps instalados vao baixar a atualizacao no proximo inicio." -ForegroundColor Green
