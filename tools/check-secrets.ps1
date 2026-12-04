[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

# This is intentionally a small, dependency-free CI gate.  It catches the
# credential formats used by this site before a public GitHub Pages deploy.
$ignoredPrefixes = @(
    'wp-content/plugins/',
    'wp-content/themes/',
    'wp-includes/'
)

$rules = @(
    @{ Name = 'private key'; Pattern = '-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----' },
    @{ Name = 'AWS access key'; Pattern = '\b(?:AKIA|ASIA)[0-9A-Z]{16}\b' },
    @{ Name = 'GitHub token'; Pattern = '\b(?:ghp|gho|ghu|ghs|github_pat)_[A-Za-z0-9_]{20,}\b' },
    @{ Name = 'Stripe live key'; Pattern = '\b(?:sk|rk)_live_[A-Za-z0-9]+\b' },
    @{ Name = 'Google API key'; Pattern = '\bAIza[0-9A-Za-z_-]{35}\b' },
    @{ Name = 'literal credential assignment'; Pattern = '(?i)\b(?:api[_-]?key|client[_-]?secret|password|secret|token)\b\s*[:=]\s*[''"](?!\s*(?:your|replace|example|changeme|placeholder|<))[^''"\r\n]{12,}[''"]' }
)

$forbiddenFile = '(?i)(^|/)(?:\.env(?:\..*)?|id_rsa|id_ed25519|.*\.(?:pem|key|p12|pfx|keystore)|(?:service-account|credentials).*\.json)$'
$trackedFiles = @(git ls-files)
$failures = [System.Collections.Generic.List[string]]::new()

foreach ($file in $trackedFiles) {
    $normalizedPath = $file.Replace('\', '/')
    if ($normalizedPath -match $forbiddenFile -and $normalizedPath -ne '.env.example') {
        $failures.Add("Forbidden sensitive file tracked: $normalizedPath")
        continue
    }

    if ($ignoredPrefixes | Where-Object { $normalizedPath.StartsWith($_, [System.StringComparison]::OrdinalIgnoreCase) }) {
        continue
    }

    try {
        $content = [System.IO.File]::ReadAllText((Join-Path $PWD $file))
    } catch {
        continue
    }

    foreach ($rule in $rules) {
        if ([regex]::IsMatch($content, $rule.Pattern)) {
            $failures.Add("Possible $($rule.Name) in: $normalizedPath")
        }
    }
}

if ($failures.Count -gt 0) {
    Write-Error "Secret scan failed. Remove the credential, rotate it if it was committed, and store it in the deployment secret manager."
    $failures | Sort-Object -Unique | ForEach-Object { Write-Error $_ }
    exit 1
}

Write-Host "Secret scan passed: no high-confidence credentials or private-key files found."
