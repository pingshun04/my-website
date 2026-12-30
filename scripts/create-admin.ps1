param(
  [string]$Username = "YLKULAI",
  [ValidateSet("admin", "superadmin")]
  [string]$Role = "admin",
  [switch]$GeneratePassword
)

$ErrorActionPreference = "Stop"

function Convert-SecureStringToPlainText {
  param([Security.SecureString]$Value)
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Value)
  try {
    [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
  }
}

$username = $Username.Trim()
if ($username -notmatch '^[A-Za-z0-9._-]{3,32}$') {
  throw "Username must be 3-32 letters, numbers, dots, underscores or hyphens."
}
if ($Role -eq "superadmin" -and $username -ne "YLMOTOR") {
  throw "Only YLMOTOR can be assigned the superadmin role."
}

$password = $null
$confirmPassword = $null
$generatedPasswordBytes = $null
$salt = New-Object byte[] 16
$random = [Security.Cryptography.RandomNumberGenerator]::Create()
$pbkdf = $null

try {
  if ($GeneratePassword) {
    $generatedPasswordBytes = New-Object byte[] 24
    $random.GetBytes($generatedPasswordBytes)
    $plainPassword = [BitConverter]::ToString($generatedPasswordBytes).Replace("-", "").ToLowerInvariant()
    $plainConfirmation = $plainPassword
  } else {
    $password = Read-Host "Admin password (12-128 characters)" -AsSecureString
    $confirmPassword = Read-Host "Confirm admin password" -AsSecureString
    $plainPassword = Convert-SecureStringToPlainText $password
    $plainConfirmation = Convert-SecureStringToPlainText $confirmPassword
  }

  if ($plainPassword.Length -lt 12 -or $plainPassword.Length -gt 128) {
    throw "Password must be 12-128 characters."
  }
  if ($plainPassword -cne $plainConfirmation) {
    throw "The passwords do not match."
  }

  $random.GetBytes($salt)
  $pbkdf = New-Object Security.Cryptography.Rfc2898DeriveBytes -ArgumentList @(
    $plainPassword,
    $salt,
    100000,
    [Security.Cryptography.HashAlgorithmName]::SHA256
  )
  $derivedKey = $pbkdf.GetBytes(32)
  $passwordHash = "pbkdf2-sha256`$100000`$" + [Convert]::ToBase64String($salt) +
    "`$" + [Convert]::ToBase64String($derivedKey)
  $adminId = [Guid]::NewGuid().ToString()
  $sql = "INSERT INTO admins (id, username, password_hash, role) VALUES ('$adminId', '$username', '$passwordHash', '$Role') " +
    "ON CONFLICT(username) DO UPDATE SET password_hash = excluded.password_hash, role = excluded.role, active = 1"

  $wrangler = Join-Path $PSScriptRoot "..\node_modules\.bin\wrangler.cmd"
  if (-not (Test-Path $wrangler)) {
    throw "Wrangler is not installed. Run npm install in the project directory first."
  }
  $output = & $wrangler d1 execute my-website --remote --command $sql 2>&1
  $exitCode = $LASTEXITCODE
  $output | ForEach-Object { Write-Host $_ }
  if ($exitCode -ne 0) {
    throw "Wrangler could not create the admin. Check the D1/Cloudflare error above."
  }

  if ($GeneratePassword) {
    Set-Clipboard -Value $plainPassword
  }
  Write-Host "Admin account created in the remote D1 database. Sign in at /admin/login."
  if ($GeneratePassword) {
    Write-Host "The generated password is on the clipboard; save it in your password manager after signing in."
  }
} finally {
  if ($pbkdf) { $pbkdf.Dispose() }
  $random.Dispose()
  [Array]::Clear($salt, 0, $salt.Length)
  if ($derivedKey) { [Array]::Clear($derivedKey, 0, $derivedKey.Length) }
  if ($generatedPasswordBytes) { [Array]::Clear($generatedPasswordBytes, 0, $generatedPasswordBytes.Length) }
  Remove-Variable plainPassword, plainConfirmation, passwordHash, sql, output -ErrorAction SilentlyContinue
  if ($password) { $password.Dispose() }
  if ($confirmPassword) { $confirmPassword.Dispose() }
}
