# Extrae el ícono de una carpeta/objeto del shell y lo guarda como PNG de 256x256.
#   -Mode dll  : extrae el ícono número -Index de la DLL indicada en -Target (ruta completa)
#   -Mode path : usa la image list JUMBO del shell sobre -Target (y -Alt como alternativa)
param([string]$Mode, [string]$Target, [int]$Index = 0, [string]$Alt = '', [string]$OutPath)
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Drawing;

[ComImport, Guid("46EB5926-582E-4017-9FDF-E8998DAA0950"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IImageListX {
  [PreserveSig] int Add(IntPtr a, IntPtr b, ref int c);
  [PreserveSig] int ReplaceIcon(int i, IntPtr h, ref int p);
  [PreserveSig] int SetOverlayImage(int a, int b);
  [PreserveSig] int Replace(int i, IntPtr a, IntPtr b);
  [PreserveSig] int AddMasked(IntPtr a, uint b, ref int c);
  [PreserveSig] int Draw(IntPtr p);
  [PreserveSig] int Remove(int i);
  [PreserveSig] int GetIcon(int i, uint f, ref IntPtr h);
}

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
public struct SHFILEINFOX {
  public IntPtr hIcon; public int iIcon; public uint dwAttributes;
  [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string szDisplayName;
  [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 80)]  public string szTypeName;
}

public class ShellIco {
  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  static extern uint PrivateExtractIcons(string f, int idx, int cx, int cy, IntPtr[] ph, uint[] pid, uint n, uint fl);
  [DllImport("user32.dll")] static extern bool DestroyIcon(IntPtr h);
  [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
  static extern IntPtr SHGetFileInfo(string p, uint fa, ref SHFILEINFOX s, uint cb, uint f);
  [DllImport("shell32.dll")]
  static extern int SHGetImageList(int n, ref Guid g, out IImageListX p);

  public static Bitmap FromDll(string dll, int idx, int sz) {
    IntPtr[] h = new IntPtr[1]; uint[] ids = new uint[1];
    uint c = PrivateExtractIcons(dll, idx, sz, sz, h, ids, 1, 0);
    if (c > 0 && h[0] != IntPtr.Zero) {
      try { using (var ic = Icon.FromHandle(h[0])) { return new Bitmap(ic.ToBitmap()); } }
      finally { DestroyIcon(h[0]); }
    }
    return null;
  }

  static bool HasContent(Bitmap b) {
    for (int y = 0; y < b.Height; y++)
      for (int x = 0; x < b.Width; x++)
        if (b.GetPixel(x, y).A > 10) return true;
    return false;
  }

  public static Bitmap FromPath(string path) {
    SHFILEINFOX s = new SHFILEINFOX();
    // SHGFI_SYSICONINDEX | SHGFI_ICON
    IntPtr r = SHGetFileInfo(path, 0, ref s, (uint)Marshal.SizeOf(typeof(SHFILEINFOX)), 0x4000 | 0x100);
    if (r == IntPtr.Zero) return null;
    Guid g = new Guid("46EB5926-582E-4017-9FDF-E8998DAA0950");
    try {
      foreach (int shil in new int[] { 4, 2, 1 }) { // JUMBO, EXTRALARGE, LARGE
        try {
          IImageListX lst;
          int hr = SHGetImageList(shil, ref g, out lst);
          if (hr == 0 && lst != null) {
            IntPtr h = IntPtr.Zero;
            lst.GetIcon(s.iIcon, 1, ref h);
            if (h != IntPtr.Zero) {
              Bitmap b;
              try { using (var ic = Icon.FromHandle(h)) { b = new Bitmap(ic.ToBitmap()); } }
              finally { DestroyIcon(h); }
              if (HasContent(b)) return b;
              b.Dispose();
            }
          }
        } catch {}
      }
      if (s.hIcon != IntPtr.Zero) {
        using (var ic = Icon.FromHandle(s.hIcon)) { return new Bitmap(ic.ToBitmap()); }
      }
    } finally {
      if (s.hIcon != IntPtr.Zero) DestroyIcon(s.hIcon);
    }
    return null;
  }
}
"@

function Save-Scaled($bmp) {
  $o = New-Object System.Drawing.Bitmap(256, 256)
  $g = [System.Drawing.Graphics]::FromImage($o)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode     = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode   = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.DrawImage($bmp, 0, 0, 256, 256)
  $g.Dispose(); $bmp.Dispose()
  $o.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $o.Dispose()
}

try {
  $bmp = $null
  if ($Mode -eq 'dll') {
    foreach ($sz in @(256, 128, 48)) {
      if ($bmp -eq $null) { try { $bmp = [ShellIco]::FromDll($Target, $Index, $sz) } catch {} }
    }
    if ($bmp -eq $null -and $Alt) { try { $bmp = [ShellIco]::FromPath($Alt) } catch {} }
  } else {
    foreach ($p in @($Target, $Alt)) {
      if ($bmp -eq $null -and $p) { try { $bmp = [ShellIco]::FromPath($p) } catch {} }
    }
  }
  if ($bmp) { Save-Scaled $bmp }
} catch {}
