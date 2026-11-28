# Le o que esta tocando no Windows (GSMTC, o mesmo do painel de midia do sistema).
# A capa e buscada no processo principal (o PowerShell 5.1 nao le streams WinRT).
# Escreve uma linha JSON no stdout quando algo muda; le comandos no stdin: toggle | next | prev | play | pause
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]
function Await($op, [Type]$type) {
  $t = $asTaskGeneric.MakeGenericMethod($type).Invoke($null, @($op))
  $null = $t.Wait(5000)
  if ($t.IsCompleted) { $t.Result } else { $null }
}

$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])

$lastLine = ''
# [Console]::In.ReadLineAsync() bloqueia no .NET Framework; StreamReader sobre o stdin cru le de fato em segundo plano.
$stdin = New-Object System.IO.StreamReader([Console]::OpenStandardInput(), [System.Text.Encoding]::UTF8)
$pending = $stdin.ReadLineAsync()

while ($true) {
  try {
    if ($pending.IsCompleted) {
      $cmd = $pending.Result
      if ($null -eq $cmd) { break }
      $s = $mgr.GetCurrentSession()
      if ($s) {
        switch ($cmd.Trim()) {
          'toggle' { $null = Await ($s.TryTogglePlayPauseAsync()) ([bool]) }
          'next'   { $null = Await ($s.TrySkipNextAsync()) ([bool]) }
          'prev'   { $null = Await ($s.TrySkipPreviousAsync()) ([bool]) }
          'play'   { $null = Await ($s.TryPlayAsync()) ([bool]) }
          'pause'  { $null = Await ($s.TryPauseAsync()) ([bool]) }
        }
      }
      $pending = $stdin.ReadLineAsync()
      Start-Sleep -Milliseconds 250
    }

    $s = $mgr.GetCurrentSession()
    if (-not $s) {
      $line = '{"none":true}'
    } else {
      $p = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
      $info = $s.GetPlaybackInfo()
      $tl = $s.GetTimelineProperties()
      $obj = [ordered]@{
        app         = $s.SourceAppUserModelId
        title       = $p.Title
        artist      = $p.Artist
        album       = $p.AlbumTitle
        status      = [string]$info.PlaybackStatus
        position    = [math]::Round($tl.Position.TotalSeconds, 1)
        duration    = [math]::Round($tl.EndTime.TotalSeconds, 1)
        lastUpdated = $tl.LastUpdatedTime.ToUnixTimeMilliseconds()
      }
      $line = $obj | ConvertTo-Json -Compress
    }
    if ($line -ne $lastLine) {
      [Console]::Out.WriteLine($line)
      [Console]::Out.Flush()
      $lastLine = $line
    }
  } catch {
    [Console]::Out.WriteLine((@{ error = $_.Exception.Message } | ConvertTo-Json -Compress))
    [Console]::Out.Flush()
    Start-Sleep -Seconds 2
  }
  Start-Sleep -Milliseconds 700
}
