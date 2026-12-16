param([Parameter(Mandatory = $true, Position = 0)][string]$ProjectPath)
$ErrorActionPreference = 'Stop'
$name = 'cocos2x-mcp-server'
$bundle = Join-Path $PSScriptRoot $name
foreach ($item in @('package.json', 'panel\index.js', 'dist\main.js', 'dist\scene-bridge\scene-script.js', 'node_modules\vue\index.js', 'static\icon.png')) {
    if (-not (Test-Path -LiteralPath (Join-Path $bundle $item) -PathType Leaf)) {
        throw 'Extract the entire ZIP before running this installer.'
    }
}
$project = (Get-Item -LiteralPath $ProjectPath).FullName
if (-not (Test-Path -LiteralPath (Join-Path $project 'assets') -PathType Container) -or
    (-not (Test-Path -LiteralPath (Join-Path $project 'project.json') -PathType Leaf) -and
     -not (Test-Path -LiteralPath (Join-Path $project 'settings\project.json') -PathType Leaf))) {
    throw 'Select a Creator 2.x project with assets and project.json or settings/project.json.'
}
$packages = Join-Path $project 'packages'
$directory = [IO.Directory]::CreateDirectory($packages)
if ($directory.Attributes -band [IO.FileAttributes]::ReparsePoint) {
    throw 'Refusing to install through a packages link or junction.'
}
$target = Join-Path $packages $name
if (Test-Path -LiteralPath $target) {
    throw 'Extension already exists. Back it up and move it outside packages first.'
}
$temp = Join-Path $packages ('.cocos2x-mcp-' + [guid]::NewGuid().ToString('N'))
try {
    [void][IO.Directory]::CreateDirectory($temp)
    foreach ($item in @('dist', 'panel', 'i18n', 'static', 'node_modules', 'package.json', 'README.md')) {
        Copy-Item -LiteralPath (Join-Path $bundle $item) -Destination $temp -Recurse -Force
    }
    [IO.Directory]::Move($temp, $target)
} finally {
    if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Force -Recurse }
}
Write-Output "Installed $target"
Write-Output 'Reopen Creator and choose vberAI Cocos MCP 2.x from the package menu.'
