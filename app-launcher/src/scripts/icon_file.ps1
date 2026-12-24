param([string]$InPath, [string]$OutPath)
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Drawing;
public class HiResIco {
  [DllImport("user32.dll", SetLastError=true, CharSet=CharSet.Unicode)]
  static extern uint PrivateExtractIcons(string szFileName, int nIconIndex, int cxIcon, int cyIcon, IntPtr[] phicon, uint[] piconid, uint nIcons, uint flags);
  [DllImport("user32.dll", SetLastError=true)]
  [return: MarshalAs(UnmanagedType.Bool)]
  static extern bool DestroyIcon(IntPtr hIcon);
  public static Bitmap Extract(string p, int sz) {
    IntPtr[] h = new IntPtr[1]; uint[] ids = new uint[1];
    uint c = PrivateExtractIcons(p, 0, sz, sz, h, ids, 1, 0);
    if (c > 0 && h[0] != IntPtr.Zero) {
      try { using (Icon ic = Icon.FromHandle(h[0])) { return new Bitmap(ic.ToBitmap()); } }
      finally { DestroyIcon(h[0]); }
    }
    return null;
  }
}
"@
try {
  $bmp = $null
  foreach ($sz in @(256, 128, 64)) {
    if ($bmp -eq $null) { try { $bmp = [HiResIco]::Extract($InPath, $sz) } catch {} }
  }
  if ($bmp -eq $null) {
    try {
      $ico = [System.Drawing.Icon]::ExtractAssociatedIcon($InPath)
      if ($ico) { $bmp = $ico.ToBitmap(); $ico.Dispose() }
    } catch {}
  }
  if ($bmp) {
    $bmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
  }
} catch {}
