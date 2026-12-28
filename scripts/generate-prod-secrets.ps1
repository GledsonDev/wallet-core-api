# Gera localmente chaves RSA 2048-bit (JWT), chave AES-256 (Base64) e segredo SToken
# Os arquivos são gravados em .secrets/ (NUNCA versione essa pasta no Git!)

$ErrorActionPreference = "Stop"
$outDir = Join-Path $PSScriptRoot "..\.secrets"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

# 1. Segredo SToken (48 bytes em hexadecimal = 96 chars)
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$stokenBytes = New-Object byte[] 48
$rng.GetBytes($stokenBytes)
$stokenSecret = -join ($stokenBytes | ForEach-Object { $_.ToString("x2") })

# 2. Chave AES-256 (32 bytes em Base64)
$aesBytes = New-Object byte[] 32
$rng.GetBytes($aesBytes)
$aesKeyBase64 = [Convert]::ToBase64String($aesBytes)

# 3. Par RSA 2048-bit (PKCS#8 privateKey.pem + X.509 publicKey.pem para SmallRye JWT)
$privPath = Join-Path $outDir "privateKey.pem"
$pubPath  = Join-Path $outDir "publicKey.pem"

if (Get-Command openssl -ErrorAction SilentlyContinue) {
    & openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out $privPath
    & openssl rsa -pubout -in $privPath -out $pubPath
    Write-Host "[OK] Par RSA 2048-bit gerado via OpenSSL em .secrets\" -ForegroundColor Green
} else {
    try {
        $rsa = [System.Security.Cryptography.RSA]::Create(2048)
        Set-Content -Path $privPath -Value ($rsa.ExportPkcs8PrivateKeyPem()) -Encoding Ascii
        Set-Content -Path $pubPath  -Value ($rsa.ExportSubjectPublicKeyInfoPem()) -Encoding Ascii
        Write-Host "[OK] Par RSA 2048-bit gerado via .NET em .secrets\" -ForegroundColor Green
    } catch {
        Write-Host "[AVISO] OpenSSL nao encontrado e versao do PowerShell/.NET sem ExportPkcs8PrivateKeyPem." -ForegroundColor Yellow
        Write-Host "Instale Git for Windows (que inclui openssl no Git Bash) ou use PowerShell 7+ e rode novamente." -ForegroundColor Yellow
    }
}

$envOut = Join-Path $outDir "generated-env.txt"
@"
# Valores gerados localmente — copie para o painel do Render e apague após configurar
WALLET_SECURITY_STOKEN_MASTER_SECRET=$stokenSecret
AES_256_KEY_BASE64=$aesKeyBase64
"@ | Set-Content -Path $envOut -Encoding UTF8

Write-Host "[OK] Segredos salvos em .secrets\generated-env.txt" -ForegroundColor Green
Write-Host "ATENCAO: confirme que '.secrets/' esta no seu .gitignore antes de qualquer git add!" -ForegroundColor Yellow
