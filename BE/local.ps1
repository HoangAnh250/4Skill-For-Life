param(
    [ValidateSet('init', 'migrate', 'seed', 'serve', 'stop')]
    [string]$Action = 'serve'
)
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    if ($Action -eq 'stop') {
        docker compose -p fourskill-local stop
        if ($LASTEXITCODE) { throw 'Docker stop failed.' }
        return
    }
    if (-not (Test-Path -LiteralPath '.env')) {
        if ($Action -ne 'init') { throw 'Run local.ps1 init first.' }
        function New-FourSkillSecret {
            $bytes = New-Object byte[] 24
            $generator = [Security.Cryptography.RandomNumberGenerator]::Create()
            try { $generator.GetBytes($bytes) } finally { $generator.Dispose() }
            [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
        }
        @(
            "FOURSKILL_DB_PASSWORD=$(New-FourSkillSecret)"
            "FOURSKILL_OWNER_PASSWORD=$(New-FourSkillSecret)"
            "FOURSKILL_INVITE_CODE=$(New-FourSkillSecret)"
        ) | Out-File -LiteralPath '.env' -Encoding ASCII -NoClobber
    }

    $values = ConvertFrom-StringData (Get-Content -LiteralPath '.env' -Raw)
    foreach ($key in 'FOURSKILL_DB_PASSWORD','FOURSKILL_OWNER_PASSWORD','FOURSKILL_INVITE_CODE') {
        if ($values[$key] -notmatch '^[a-f0-9]{48}$') { throw "Missing or invalid key in BE/.env: $key" }
    }

    $env:ConnectionStrings__Learning = "Host=127.0.0.1;Port=55432;Database=fourskill_dev;Username=fourskill;Password=$($values.FOURSKILL_DB_PASSWORD)"
    $env:DevelopmentSeed__OwnerPassword = $values.FOURSKILL_OWNER_PASSWORD
    $env:DevelopmentSeed__InviteCode = $values.FOURSKILL_INVITE_CODE
    $env:BrowserOrigins__0 = 'http://localhost:5173'
    $env:BrowserOrigins__1 = 'http://127.0.0.1:5173'
    $env:BrowserOrigins__2 = 'https://localhost:5173'
    $env:ASPNETCORE_ENVIRONMENT = 'Development'

    if ($Action -eq 'init') {
        docker compose -p fourskill-local up -d --wait postgres
        if ($LASTEXITCODE) { throw 'PostgreSQL did not become healthy.' }
    }
    if ($Action -in 'init','migrate') {
        dotnet run --project FourSkill.Api -- migrate
        if ($LASTEXITCODE) { throw 'Migration failed.' }
    }
    if ($Action -in 'init','seed') {
        dotnet run --project FourSkill.Api -- seed-dev
        if ($LASTEXITCODE) { throw 'Seed failed.' }
    }
    if ($Action -eq 'serve') {
        if ($values.R2__AccountId) {
            foreach ($key in 'R2__AccountId','R2__Bucket','R2__AccessKeyId','R2__SecretAccessKey') {
                if (-not $values[$key]) { throw "Missing $key in BE/.env" }
                [Environment]::SetEnvironmentVariable($key, $values[$key], 'Process')
            }
        }
        dotnet run --project FourSkill.Api
        if ($LASTEXITCODE) { throw 'API failed.' }
    }
}
finally {
    Pop-Location
}
