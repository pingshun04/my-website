param(
  [Parameter(Mandatory = $true)]
  [string]$WorkerUrl
)

$WorkerUrl = $WorkerUrl.Trim()
$uri = [Uri]$WorkerUrl
if ($uri.Scheme -ne "https") {
  throw "Use the HTTPS URL of the deployed Worker."
}

$origin = $uri.GetLeftPart([UriPartial]::Authority)
$username = (Read-Host "Initial admin username").Trim()
if ($username -notmatch '^[A-Za-z0-9._-]{3,32}$') {
  throw "Username must be 3-32 letters, numbers, dots, underscores or hyphens."
}

function Convert-SecureStringToPlainText {
  param([Security.SecureString]$Value)
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Value)
  try {
    [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
  }
}

$password = Read-Host "Initial admin password (minimum 12 characters)" -AsSecureString
$confirmPassword = Read-Host "Confirm admin password" -AsSecureString
$plainPassword = Convert-SecureStringToPlainText $password
$plainConfirmation = Convert-SecureStringToPlainText $confirmPassword

try {
  if ($plainPassword.Length -lt 12 -or $plainPassword.Length -gt 128) {
    throw "Password must be 12-128 characters."
  }
  if ($plainPassword -cne $plainConfirmation) {
    throw "The passwords do not match."
  }
  Write-Host "Reading the one-time bootstrap token from the clipboard..."
  $plainToken = (Get-Clipboard -Raw -ErrorAction Stop).Trim()
  if ([string]::IsNullOrWhiteSpace($plainToken)) {
    throw "The clipboard does not contain the bootstrap token."
  }
  if ($plainToken -match '[\x00-\x1F\x7F]') {
    throw "The bootstrap token contains a control character. Generate a new token, update the Worker secret, and run this script again."
  }

  $headers = @{
    Authorization = "Bearer $plainToken"
    Origin = $origin
  }
  $body = @{
    username = $username
    password = $plainPassword
  } | ConvertTo-Json -Compress

  Invoke-RestMethod -Uri "$origin/api/admin/bootstrap" -Method Post `
    -Headers $headers -ContentType "application/json" -Body $body
} finally {
  Remove-Variable plainPassword, plainConfirmation, plainToken, body, headers -ErrorAction SilentlyContinue
  $password.Dispose()
  $confirmPassword.Dispose()
}
