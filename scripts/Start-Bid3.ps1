param(
    [Parameter(Mandatory = $true)]
    [ValidateSet("api", "web", "model")]
    [string]$Service,
    [string]$Address = "127.0.0.1"
)
$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
if ($Service -eq "model") {
    if (Get-NetTCPConnection -State Listen -LocalPort 11435 -ErrorAction SilentlyContinue) {
        throw "Port 11435 is already in use. Check the BID3 Ollama process."
    }
    $ollama = Get-Command ollama.exe -ErrorAction Stop
    $modelEnvironment = @{
        OLLAMA_HOST = "127.0.0.1:11435"
        OLLAMA_NO_CLOUD = "1"
        OLLAMA_NOPRUNE = "1"
        OLLAMA_NUM_PARALLEL = "1"
        OLLAMA_MAX_LOADED_MODELS = "1"
    }
    $previousModelEnvironment = @{}
    try {
        foreach ($name in $modelEnvironment.Keys) {
            $previousModelEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, "Process")
            [Environment]::SetEnvironmentVariable($name, $modelEnvironment[$name], "Process")
        }
        & $ollama.Source serve
        if ($LASTEXITCODE -ne 0) { throw "BID3 Ollama exited with code $LASTEXITCODE." }
    } finally {
        foreach ($name in $previousModelEnvironment.Keys) {
            [Environment]::SetEnvironmentVariable($name, $previousModelEnvironment[$name], "Process")
        }
    }
    return
}
$parsedAddress = $null
if (-not [System.Net.IPAddress]::TryParse($Address, [ref]$parsedAddress) -or
    $parsedAddress.AddressFamily -ne [System.Net.Sockets.AddressFamily]::InterNetwork -or
    $Address -eq "0.0.0.0") {
    throw "Use the laptop's IPv4 address, for example 192.168.50.92, or 127.0.0.1."
}
$bindAddress = if ([System.Net.IPAddress]::IsLoopback($parsedAddress)) { "127.0.0.1" } else { "0.0.0.0" }
$port = if ($Service -eq "api") { 8000 } else { 3001 }
$listening = @(Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)
if ($listening.Count -gt 0) {
    throw "Port $port is already in use. Check which service owns it before stopping anything."
}
$names = @("DJANGO_ALLOWED_HOSTS", "DJANGO_CORS_ALLOWED_ORIGINS", "NEXT_PUBLIC_API_MODE", "BID_API_BASE_URL")
$previous = @{}
foreach ($name in $names) { $previous[$name] = [Environment]::GetEnvironmentVariable($name, "Process") }
Push-Location $projectRoot
try {
    if ($Service -eq "api") {
        $python = Join-Path $projectRoot "server\venv\Scripts\python.exe"
        if (-not (Test-Path -LiteralPath $python)) { throw "Python environment missing. Follow README setup first." }
        $env:DJANGO_ALLOWED_HOSTS = "localhost,127.0.0.1,$Address"
        $env:DJANGO_CORS_ALLOWED_ORIGINS = "http://localhost:3001,http://127.0.0.1:3001,http://${Address}:3001"
        Write-Host "BID3 API: http://${Address}:8000  (Ctrl+C to stop)"
        & $python "server\manage.py" runserver "${bindAddress}:8000" --noreload
        if ($LASTEXITCODE -ne 0) { throw "API process exited with code $LASTEXITCODE." }
    } else {
        Set-Location (Join-Path $projectRoot "web")
        if (-not (Test-Path "node_modules\next")) { throw "Run npm.cmd ci in web first." }
        $env:NEXT_PUBLIC_API_MODE = "proxy"
        $env:BID_API_BASE_URL = "http://127.0.0.1:8000"
        Write-Host "Building BID3 with same-origin API proxy ..."
        & npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw "Web build failed. Server was not started." }
        Write-Host "BID3 web: http://${Address}:3001  (Ctrl+C to stop)"
        & npm.cmd run start -- --hostname $bindAddress --port 3001
        if ($LASTEXITCODE -ne 0) { throw "Web process exited with code $LASTEXITCODE." }
    }
} finally {
    Pop-Location
    foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name, $previous[$name], "Process") }
}
