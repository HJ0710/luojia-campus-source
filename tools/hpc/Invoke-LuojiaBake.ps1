# Only for the local WHU SSH alias already configured by the workstation owner.
# No arguments = probe only. -Run will prepare, submit, wait and verify.
[CmdletBinding()]
param([switch]$Run, [switch]$Install, [string]$Account='')
$ErrorActionPreference = 'Stop'
$Project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
$Python = Join-Path $Project '.terrain\Scripts\python.exe'
$Work = Join-Path $Project 'research\gis\work'
$Options = @('-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', '-o', 'StrictHostKeyChecking=yes')
function Invoke-CampusSsh([string]$RemoteCommand) {
    $OutputLines = & ssh @Options whu $RemoteCommand
    if ($LASTEXITCODE -ne 0) { throw "SSH or cluster command failed ($LASTEXITCODE)" }
    return $OutputLines
}
if ($Run -and $Account -notmatch '^[a-zA-Z0-9_-]+$') { throw 'Invalid account name' }
if ($Install -and -not $Run) { throw 'Use -Install with -Run' }
$Nodes = @(Invoke-CampusSsh 'sinfo -M priv -p priv_v100x4 -N --noheader -o "%N|%T|%E|%H"')
Write-Output $Nodes
$Ready = @($Nodes | Where-Object { $_ -match '^[^|]+\|idle\|' })
if ($Ready.Count -eq 0) {
    Write-Output 'No idle private V100. No files transferred or jobs submitted.'
    return
}
if (-not $Run) { Write-Output 'Private partition is available. Probe ended.'; return }
if (-not (Test-Path -LiteralPath $Python -PathType Leaf)) { throw 'Install local GIS tools before preparing a job.' }
$UserName = (Invoke-CampusSsh 'id -un').Trim()
if ($UserName -notmatch '^[a-zA-Z0-9_-]+$') { throw 'Unexpected remote user' }
$Remote = "/scratch/$UserName/szr/luojia-campus"
$Session = 'light-' + [DateTime]::UtcNow.ToString('yyyyMMddTHHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0,8)
$Folder = "$Remote/$Session"
$InputFile = Join-Path $Work 'surface.npz'
$Returned = Join-Path $Work "$Session.npz"
Invoke-CampusSsh "test -x /project/$UserName/envs/shuttercalib-py310/bin/python && test -w /scratch/$UserName/szr"
& $Python (Join-Path $PSScriptRoot 'prepare.py') --out $InputFile
if ($LASTEXITCODE -ne 0) { throw 'Input preparation failed.' }
$Payload = @($InputFile,(Join-Path $PSScriptRoot 'bake.py'),(Join-Path $PSScriptRoot 'light.sbatch'))
Invoke-CampusSsh "umask 077 && mkdir -p $Remote && mkdir $Folder"
Write-Output "Scratch $Folder"
& scp @Options @Payload "whu:$Folder/"
if ($LASTEXITCODE -ne 0) { throw 'Upload failed.' }
# The account and private partition are explicitly fixed again at submission.
# No fallback to the fee-based public partition. The command waits for exit.
$Batch = "sbatch --parsable --wait -M priv -p priv_v100x4 -A $Account --gres=gpu:1 -c 4 --time=00:20:00 light.sbatch"
& ssh @Options -o ServerAliveInterval=45 -o ServerAliveCountMax=8 whu "cd $Folder && $Batch"
if ($LASTEXITCODE -ne 0) { throw "Job did not report success. Inspect the job logs in $Folder." }
& scp @Options "whu:$Folder/light.npz" $Returned
if ($LASTEXITCODE -ne 0) { throw 'Download failed.' }
$Params = @((Join-Path $PSScriptRoot 'finish.py'),'--input',$InputFile,'--result',$Returned)
if ($Install) { $Params += '--install' }
& $Python @Params
if ($LASTEXITCODE -ne 0) { throw 'Validation failed. The web atlas was not changed.' }
