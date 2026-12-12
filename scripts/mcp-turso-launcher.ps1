# Launcher for the mcp-turso-cloud MCP server.
# Reads Turso credentials from the Windows *User* environment scope at spawn
# time, so rotating TURSO_API_TOKEN takes effect on the next MCP (re)connect
# without restarting OpenCode (whose service process env can be stale).
$ErrorActionPreference = "Continue"

$token = [Environment]::GetEnvironmentVariable("TURSO_API_TOKEN", "User")
if (-not $token) { $token = $env:TURSO_API_TOKEN }
$org = [Environment]::GetEnvironmentVariable("TURSO_ORGANIZATION", "User")
if (-not $org) { $org = $env:TURSO_ORGANIZATION }
$defaultDb = [Environment]::GetEnvironmentVariable("TURSO_DEFAULT_DATABASE", "User")
if (-not $defaultDb) { $defaultDb = $env:TURSO_DEFAULT_DATABASE }

if (-not $token -or -not $org) {
  Write-Error "TURSO_API_TOKEN / TURSO_ORGANIZATION not set (User scope). See FIRSTMILEDEV_INTERNAL_PLAN.md Phase 1."
  exit 1
}

$env:TURSO_API_TOKEN = $token
$env:TURSO_ORGANIZATION = $org
if ($defaultDb) { $env:TURSO_DEFAULT_DATABASE = $defaultDb }

& npx -y mcp-turso-cloud
exit $LASTEXITCODE
