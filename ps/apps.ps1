# Lista os programas do Menu Iniciar (normais e da Microsoft Store).
param([string]$Saida)
$ErrorActionPreference = 'Stop'
$shell = New-Object -ComObject Shell.Application
$lista = @($shell.NameSpace('shell:AppsFolder').Items() | ForEach-Object {
  [pscustomobject]@{ nome = [string]$_.Name; id = [string]$_.Path }
})
$json = ConvertTo-Json -InputObject $lista -Compress
[IO.File]::WriteAllText($Saida, $json, (New-Object Text.UTF8Encoding($false)))
