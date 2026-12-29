# Checks the real page with real clicks and touches, in headless Edge.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File tests/page.ps1
#   powershell -NoProfile -ExecutionPolicy Bypass -File tests/page.ps1 -Steps my-steps.ps1 -Shots some-folder
#
# Runs tests/page-steps.ps1 unless given other steps. Screenshots go to -Shots.
param(
  [string]$Steps = "$PSScriptRoot\page-steps.ps1",
  [string]$Shots = (Join-Path $env:TEMP 'turn-game-shots')
)
$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
$port = 9337
$url = ([Uri](Resolve-Path "$PSScriptRoot\..\index.html").Path).AbsoluteUri
$userData = Join-Path $env:TEMP ('turn-game-' + [guid]::NewGuid())
[void](New-Item -ItemType Directory -Force $Shots)
$script:failed = 0
$script:lastId = 0
$noCancel = [Threading.CancellationToken]::None

# ---- For the steps ----

function Invoke-Cdp($method, $params) {
  $script:lastId++
  $json = @{ id = $script:lastId; method = $method; params = $params } | ConvertTo-Json -Depth 6 -Compress
  $bytes = [Text.Encoding]::UTF8.GetBytes($json)
  $socket.SendAsync([ArraySegment[byte]]$bytes, 'Text', $true, $noCancel).Wait()
  while ($true) {
    $stream = New-Object IO.MemoryStream
    do {
      $buffer = New-Object byte[] 65536
      $part = $socket.ReceiveAsync([ArraySegment[byte]]$buffer, $noCancel).Result
      $stream.Write($buffer, 0, $part.Count)
    } while (-not $part.EndOfMessage)
    $reply = [Text.Encoding]::UTF8.GetString($stream.ToArray()) | ConvertFrom-Json
    if ($reply.id -eq $script:lastId) { return $reply.result }
  }
}
# Runs JavaScript in the page and returns its value.
function Get-Js($code) { (Invoke-Cdp 'Runtime.evaluate' @{ expression = $code; returnByValue = $true }).result.value }
function Assert-Js($name, $code) {
  if ((Get-Js $code) -eq $true) { "PASS $name" } else { $script:failed++; "FAIL $name" }
}
function Wait-Js($code, $seconds = 8) {
  for ($i = 0; $i -lt $seconds * 10 -and (Get-Js $code) -ne $true; $i++) { Start-Sleep -Milliseconds 100 }
}
function Get-Centre($element) {
  (Get-Js "(()=>{const r=($element).getBoundingClientRect();return (r.x+r.width/2)+','+(r.y+r.height/2)})()").Split(',') | ForEach-Object { [double]$_ }
}
# These take JavaScript for an element, such as "endTurnEl".
function Move-To($element) {
  $x, $y = Get-Centre $element
  [void](Invoke-Cdp 'Input.dispatchMouseEvent' @{ type = 'mouseMoved'; x = $x; y = $y })
}
function Send-Click($element) {
  Move-To $element
  $x, $y = Get-Centre $element
  foreach ($type in 'mousePressed', 'mouseReleased') {
    [void](Invoke-Cdp 'Input.dispatchMouseEvent' @{ type = $type; x = $x; y = $y; button = 'left'; clickCount = 1 })
  }
}
function Send-Tap($element) {
  $x, $y = Get-Centre $element
  [void](Invoke-Cdp 'Input.dispatchTouchEvent' @{ type = 'touchStart'; touchPoints = @(@{ x = $x; y = $y }) })
  [void](Invoke-Cdp 'Input.dispatchTouchEvent' @{ type = 'touchEnd'; touchPoints = @() })
  Start-Sleep -Milliseconds 350
}
function Set-Phone($width = 360, $height = 640) {
  [void](Invoke-Cdp 'Emulation.setTouchEmulationEnabled' @{ enabled = $true })
  [void](Invoke-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = $width; height = $height; deviceScaleFactor = 2; mobile = $true })
  Start-Sleep -Milliseconds 300
}
function Update-Page {
  [void](Get-Js 'window.isOldPage = true')
  [void](Invoke-Cdp 'Page.reload' @{})
  Wait-Js '!window.isOldPage && document.readyState === "complete"' 20
  [void](Get-Js 'window.errors = []; window.onerror = (message, file, line) => errors.push(`${message} (${file.split("/").pop()}:${line})`)')
}
# A pop-up's button ignores clicks for 0.7 seconds.
function Close-Popup { Start-Sleep -Milliseconds 800; Send-Click 'document.getElementById("close-popup")'; Start-Sleep -Milliseconds 200 }
function Save-Shot($name) {
  $data = (Invoke-Cdp 'Page.captureScreenshot' @{ format = 'png' }).data
  [IO.File]::WriteAllBytes("$Shots\$name.png", [Convert]::FromBase64String($data))
}

# ---- Run ----

$browser = Start-Process $edge -PassThru -ArgumentList '--headless', '--disable-gpu', '--allow-file-access-from-files', "--remote-debugging-port=$port", "--user-data-dir=`"$userData`"", '--window-size=1000,800', $url
try {
  for ($i = 0; $i -lt 40 -and -not $page; $i++) {
    Start-Sleep -Milliseconds 250
    try { $page = (Invoke-RestMethod "http://127.0.0.1:$port/json") | Where-Object { $_.type -eq 'page' } | Select-Object -First 1 } catch {}
  }
  if (-not $page) { throw 'Edge did not start.' }
  $socket = New-Object Net.WebSockets.ClientWebSocket
  $socket.ConnectAsync([Uri]$page.webSocketDebuggerUrl, $noCancel).Wait()
  Update-Page
  . (Resolve-Path $Steps).Path
  Assert-Js 'no errors in the page' 'errors.length === 0'
  Get-Js 'errors.join("\n")'
  "Screenshots: $Shots"
} finally {
  if ($socket -and $socket.State -eq 'Open') { try { [void](Invoke-Cdp 'Browser.close' @{}) } catch {} }
  if (-not $browser.WaitForExit(3000)) { Stop-Process -Id $browser.Id -Force -ErrorAction SilentlyContinue }
  Remove-Item -Recurse -Force $userData -ErrorAction SilentlyContinue
}
exit $script:failed
