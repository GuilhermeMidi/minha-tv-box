# Salva o icone de cada item como PNG. Entrada: JSON [{alvo, arquivo}].
param([string]$Entrada)
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class Icone {
  [StructLayout(LayoutKind.Sequential)]
  public struct SIZE { public int cx; public int cy; }

  [ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IShellItemImageFactory {
    [PreserveSig] int GetImage(SIZE size, int flags, out IntPtr hbm);
  }

  [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
  static extern void SHCreateItemFromParsingName(string path, IntPtr pbc, [In] ref Guid riid,
    [MarshalAs(UnmanagedType.Interface)] out IShellItemImageFactory item);

  [DllImport("gdi32.dll")]
  static extern bool DeleteObject(IntPtr h);

  public static void Salvar(string alvo, string arquivo) {
    Guid iid = new Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b");
    IShellItemImageFactory f;
    SHCreateItemFromParsingName(alvo, IntPtr.Zero, ref iid, out f);
    SIZE s = new SIZE(); s.cx = 256; s.cy = 256;
    IntPtr h;
    int hr = f.GetImage(s, 4, out h);
    if (hr != 0) Marshal.ThrowExceptionForHR(hr);
    try {
      using (Bitmap b = Image.FromHbitmap(h)) {
        if (Image.GetPixelFormatSize(b.PixelFormat) < 32) { b.Save(arquivo, ImageFormat.Png); return; }
        BitmapData d = b.LockBits(new Rectangle(0, 0, b.Width, b.Height), ImageLockMode.ReadOnly, b.PixelFormat);
        try {
          int[] px = new int[b.Width * b.Height];
          for (int y = 0; y < b.Height; y++)
            Marshal.Copy(new IntPtr(d.Scan0.ToInt64() + (long)y * d.Stride), px, y * b.Width, b.Width);
          bool alfa = false;
          foreach (int p in px) if ((p & unchecked((int)0xFF000000)) != 0) { alfa = true; break; }
          PixelFormat pf = alfa ? PixelFormat.Format32bppPArgb : PixelFormat.Format32bppRgb;
          using (Bitmap o = new Bitmap(b.Width, b.Height, d.Stride, pf, d.Scan0)) o.Save(arquivo, ImageFormat.Png);
        } finally { b.UnlockBits(d); }
      }
    } finally { DeleteObject(h); }
  }
}
'@
$itens = [IO.File]::ReadAllText($Entrada) | ConvertFrom-Json
foreach ($i in $itens) { try { [Icone]::Salvar($i.alvo, $i.arquivo) } catch { } }
