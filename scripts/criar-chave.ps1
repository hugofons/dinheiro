# Cria a chave que assina o APK e ajuda a guardá-la nos segredos do GitHub.
# A chave fica fora do repositório. Correr outra vez reutiliza a que já existe.
param([string]$Pasta = 'D:\Projetos\mealheiro-chave', [switch]$SoCriar)
$ErrorActionPreference = 'Stop'
$chave = Join-Path $Pasta 'mealheiro.p12'
$ficheiroSenha = Join-Path $Pasta 'senha.txt'

if (Test-Path $chave) {
    if (-not (Test-Path $ficheiroSenha)) { throw "Existe $chave mas falta senha.txt. Nao crio outra: a app instalada deixaria de atualizar." }
    Write-Host "A usar a chave que ja existe em $Pasta"
} else {
    $keytool = @(Get-Command keytool -ErrorAction SilentlyContinue | ForEach-Object Source) + @(Get-ChildItem 'C:\Program Files\Java\*\bin\keytool.exe' -ErrorAction SilentlyContinue | ForEach-Object FullName) | Select-Object -First 1
    if (-not $keytool) { throw 'Nao encontrei o keytool (vem com o Java).' }
    New-Item -ItemType Directory -Force $Pasta | Out-Null
    $bytes = New-Object byte[] 24
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $env:MEALHEIRO_SENHA = -join ($bytes | ForEach-Object { $_.ToString('x2') })
    [IO.File]::WriteAllText($ficheiroSenha, $env:MEALHEIRO_SENHA)
    $ErrorActionPreference = 'Continue' # o keytool escreve avisos no stderr
    & $keytool -genkeypair -storetype PKCS12 -keystore $chave -alias mealheiro -keyalg RSA -keysize 3072 -validity 10950 -dname 'CN=Mealheiro' -storepass:env MEALHEIRO_SENHA -keypass:env MEALHEIRO_SENHA
    $codigo = $LASTEXITCODE
    Remove-Item Env:MEALHEIRO_SENHA
    if ($codigo -ne 0 -or -not (Test-Path $chave)) { throw 'O keytool falhou.' }
    Write-Host "Chave criada em $Pasta"
}
if ($SoCriar) { return }

Start-Process 'https://github.com/hugofons/dinheiro/settings/secrets/actions/new'
Set-Clipboard ([Convert]::ToBase64String([IO.File]::ReadAllBytes($chave)))
Write-Host "`n1) Na pagina do GitHub: em Name escreve KEYSTORE_BASE64, cola em Secret (Ctrl+V) e carrega em Add secret."
Read-Host 'Quando estiver, carrega em Enter' | Out-Null
Set-Clipboard ([IO.File]::ReadAllText($ficheiroSenha))
Write-Host "`n2) New repository secret: em Name escreve KEYSTORE_SENHA, cola em Secret e carrega em Add secret."
Read-Host 'Quando estiver, carrega em Enter' | Out-Null
Set-Clipboard ' '
Write-Host "`nFeito. Guarda uma copia da pasta $Pasta noutro sitio (pen ou Drive). Sem ela, nao ha atualizacoes da app."
