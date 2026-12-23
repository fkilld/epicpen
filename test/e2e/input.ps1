param([string]$action, [string]$a, [string]$b, [string]$c, [string]$d)
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class Native {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int x; public int y; }
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint flags);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, System.Text.StringBuilder text, int max);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint data, UIntPtr extra);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
}
"@
[Native]::SetProcessDPIAware() | Out-Null
function Down { [Native]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero) }
function Up { [Native]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero) }
if ($action -eq "drag") {
  $x1 = [int]$a; $y1 = [int]$b; $x2 = [int]$c; $y2 = [int]$d
  [Native]::SetCursorPos($x1, $y1) | Out-Null; Start-Sleep -Milliseconds 100
  Down
  for ($i = 1; $i -le 20; $i++) {
    [Native]::SetCursorPos($x1 + ($x2 - $x1) * $i / 20, $y1 + ($y2 - $y1) * $i / 20) | Out-Null
    [Native]::mouse_event(1, 0, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 15
  }
  Up
}
if ($action -eq "click") {
  [Native]::SetCursorPos([int]$a, [int]$b) | Out-Null; Start-Sleep -Milliseconds 100
  Down; Start-Sleep -Milliseconds 50; Up
}
if ($action -eq "ctrlalt") {
  $vk = [byte][char]$a
  [Native]::keybd_event(0x11, 0, 0, [UIntPtr]::Zero)
  [Native]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero)
  [Native]::keybd_event($vk, 0, 0, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 50
  [Native]::keybd_event($vk, 0, 2, [UIntPtr]::Zero)
  [Native]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
  [Native]::keybd_event(0x11, 0, 2, [UIntPtr]::Zero)
}
if ($action -eq "who") {
  $p = New-Object Native+POINT
  $p.x = [int]$a; $p.y = [int]$b
  $h = [Native]::GetAncestor([Native]::WindowFromPoint($p), 2)
  $id = [uint32]0
  [Native]::GetWindowThreadProcessId($h, [ref]$id) | Out-Null
  $proc = Get-Process -Id $id
  $title = New-Object System.Text.StringBuilder 256
  [Native]::GetWindowText($h, $title, 256) | Out-Null
  Write-Output "$($proc.ProcessName) '$title'"
}
