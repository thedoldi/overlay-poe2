# Ajudante do Windows. O Electron não faz estas quatro coisas sozinho, então este processo faz por ele:
#   1. avisa quando algo é copiado (sem abrir a área de transferência)
#   2. diz se o jogo está na frente e onde fica a janela dele
#   3. fotografa a janela do jogo, só quando o overlay pede (quando você aperta a tecla, ou enquanto a marca na árvore está ligada)
#   4. lê o texto da foto com o leitor (OCR) do próprio Windows
# Não lê a memória do jogo, não aperta tecla e não clica.
#
# Entrada: uma linha JSON por pedido: { id, cmd, ... }.  Saída: { id, ok, ... } ou um aviso { ev, ... }.
# Quando o overlay fecha, a entrada acaba e este processo também.
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding $false
$saida = New-Object System.IO.StreamWriter ([Console]::OpenStandardOutput()), $utf8
$saida.AutoFlush = $true
$entrada = New-Object System.IO.StreamReader ([Console]::OpenStandardInput()), $utf8
function Enviar($o) { $saida.WriteLine((ConvertTo-Json $o -Compress -Depth 6)) }

Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
public static class Win {
  [StructLayout(LayoutKind.Sequential)] public struct Rect { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct Ponto { public int X, Y; }
  [DllImport("user32.dll")] public static extern uint GetClipboardSequenceNumber();
  [DllImport("user32.dll")] static extern IntPtr GetClipboardOwner();
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out Rect r);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref Ponto p);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint acesso, bool herda, uint pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr h, uint f, StringBuilder s, ref uint n);
  public static void PixelsReais() { try { SetThreadDpiAwarenessContext(new IntPtr(-4)); } catch (EntryPointNotFoundException) { } }
  public static uint Pid(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); return p; }
  // caminho do programa dono da janela (0x1000 = a permissão mínima, só para saber o nome)
  public static string Programa(uint pid) {
    IntPtr p = OpenProcess(0x1000, false, pid);
    if (p == IntPtr.Zero) return "";
    try { var s = new StringBuilder(1024); uint n = 1024; return QueryFullProcessImageName(p, 0, s, ref n) ? s.ToString() : ""; }
    finally { CloseHandle(p); }
  }
  public static bool EhJogo(string exe) {
    return Path.GetFileName(exe).StartsWith("PathOfExile", StringComparison.OrdinalIgnoreCase) && exe.IndexOf("Path of Exile 2", StringComparison.OrdinalIgnoreCase) >= 0;
  }
  public static bool DonoDaCopia(uint pid) { IntPtr d = GetClipboardOwner(); return d == IntPtr.Zero || Pid(d) == pid; }
  public static int[] Area(IntPtr h) {
    Rect r; Ponto p = new Ponto();
    if (!GetClientRect(h, out r) || !ClientToScreen(h, ref p) || r.R < 640 || r.B < 480) return null;
    return new int[] { p.X, p.Y, r.R, r.B };
  }
}
'@
[Win]::PixelsReais()

# ---------- leitor de texto do Windows ----------
$leitor = $null; $esperar = $null
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
  $null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
  $null = [Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime]
  $esperar = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
  $leitor = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage((New-Object Windows.Globalization.Language 'en-US'))
  if (-not $leitor) { $leitor = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
} catch { $leitor = $null }
function Aguardar($operacao, $tipo) { $t = $esperar.MakeGenericMethod($tipo).Invoke($null, @($operacao)); $t.Wait(); $t.Result }

# lê um pedaço da imagem, ampliado; as posições voltam em pixels da imagem original
function LerTexto([System.Drawing.Bitmap]$img, [int]$x, [int]$y, [int]$w, [int]$h, [int]$escala) {
  if (-not $leitor) { throw 'Windows has no text reader installed. Add English (United States) in Settings > Time & language.' }
  $max = [Windows.Media.Ocr.OcrEngine]::MaxImageDimension
  while ($escala -gt 1 -and [Math]::Max($w, $h) * $escala -gt $max) { $escala-- }
  $grande = New-Object System.Drawing.Bitmap ($w * $escala), ($h * $escala)
  $mem = New-Object System.IO.MemoryStream
  try {
    $g = [System.Drawing.Graphics]::FromImage($grande)
    $g.InterpolationMode = 'HighQualityBicubic'
    $destino = New-Object System.Drawing.Rectangle 0, 0, $grande.Width, $grande.Height
    $origem = New-Object System.Drawing.Rectangle $x, $y, $w, $h
    $g.DrawImage($img, $destino, $origem, [System.Drawing.GraphicsUnit]::Pixel)
    $g.Dispose()
    $grande.Save($mem, [System.Drawing.Imaging.ImageFormat]::Bmp)
    $mem.Position = 0
    $fluxo = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($mem)
    $dec = Aguardar ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($fluxo)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bits = Aguardar ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $res = Aguardar ($leitor.RecognizeAsync($bits)) ([Windows.Media.Ocr.OcrResult])
    $bits.Dispose()
  } finally { $grande.Dispose(); $mem.Dispose() }
  $linhas = New-Object System.Collections.ArrayList
  foreach ($l in $res.Lines) {
    $palavras = @(foreach ($p in $l.Words) {
      $r = $p.BoundingRect
      @{ t = $p.Text; x = [int]($x + $r.X / $escala); y = [int]($y + $r.Y / $escala); w = [int]($r.Width / $escala); h = [int]($r.Height / $escala) }
    })
    $null = $linhas.Add(@{ t = $l.Text; palavras = $palavras })
  }
  return , $linhas
}

# imagem <-> arquivo de pixels crus (BGRA), que o Node lê sem biblioteca
function Travar($bmp, $modo) { $bmp.LockBits((New-Object System.Drawing.Rectangle 0, 0, $bmp.Width, $bmp.Height), $modo, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb) }
function Pixels($bmp) {
  $d = Travar $bmp 'ReadOnly'
  try { $b = New-Object byte[] ($d.Stride * $bmp.Height); [System.Runtime.InteropServices.Marshal]::Copy($d.Scan0, $b, 0, $b.Length) } finally { $bmp.UnlockBits($d) }
  return [Convert]::ToBase64String($b)
}
function Salvar($bmp, $arquivo) {
  $d = Travar $bmp 'ReadOnly'
  try { $b = New-Object byte[] ($d.Stride * $bmp.Height); [System.Runtime.InteropServices.Marshal]::Copy($d.Scan0, $b, 0, $b.Length) } finally { $bmp.UnlockBits($d) }
  [System.IO.File]::WriteAllBytes($arquivo, $b)
}
function Abrir($arquivo, $w, $h) {
  $b = [System.IO.File]::ReadAllBytes($arquivo)
  $bmp = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $d = Travar $bmp 'WriteOnly'
  try { [System.Runtime.InteropServices.Marshal]::Copy($b, 0, $d.Scan0, $b.Length) } finally { $bmp.UnlockBits($d) }
  return $bmp
}

$foto = $null; $jogoNaFrente = $null; $area = ''; $exe = ''; $janela = [IntPtr]::Zero; $pid1 = 0; $volta = 0
function Atender($p) {
  switch ($p.cmd) {
    'foto' {
      if ($script:foto) { $script:foto.Dispose(); $script:foto = $null }
      $h = [Win]::GetForegroundWindow()
      if (-not [Win]::EhJogo([Win]::Programa([Win]::Pid($h)))) { throw 'click on the game first' }
      $a = [Win]::Area($h)
      if (-not $a) { throw 'the game window is too small' }
      $script:foto = New-Object System.Drawing.Bitmap $a[2], $a[3], ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
      $g = [System.Drawing.Graphics]::FromImage($script:foto)
      $g.CopyFromScreen($a[0], $a[1], 0, 0, $script:foto.Size); $g.Dispose()
      Salvar $script:foto $p.arquivo
      return @{ x = $a[0]; y = $a[1]; w = $a[2]; h = $a[3] }
    }
    # a mesma foto, já reduzida: serve só para ver para onde a árvore andou
    'fotoPequena' {
      $h = [Win]::GetForegroundWindow()
      if (-not [Win]::EhJogo([Win]::Programa([Win]::Pid($h)))) { throw 'click on the game first' }
      $a = [Win]::Area($h)
      if (-not $a) { throw 'the game window is too small' }
      $alto = [int]$p.alto; $largo = [int][Math]::Floor($a[2] * $alto / $a[3])
      $inteira = New-Object System.Drawing.Bitmap $a[2], $a[3], ([System.Drawing.Imaging.PixelFormat]::Format32bppRgb)
      $pequena = New-Object System.Drawing.Bitmap $largo, $alto, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
      try {
        $g = [System.Drawing.Graphics]::FromImage($inteira); $g.CopyFromScreen($a[0], $a[1], 0, 0, $inteira.Size); $g.Dispose()
        $g = [System.Drawing.Graphics]::FromImage($pequena); $g.InterpolationMode = 'HighQualityBilinear'
        $g.DrawImage($inteira, (New-Object System.Drawing.Rectangle 0, 0, $largo, $alto)); $g.Dispose()
        Salvar $pequena $p.arquivo
      } finally { $inteira.Dispose(); $pequena.Dispose() }
      return @{ x = $a[0]; y = $a[1]; w = $a[2]; h = $a[3]; largo = $largo; alto = $alto }
    }
    # só uns pedacinhos da janela, para saber se algo mudou sem fotografar tudo
    'olhar' {
      $h = [Win]::GetForegroundWindow()
      if (-not [Win]::EhJogo([Win]::Programa([Win]::Pid($h)))) { throw 'click on the game first' }
      $a = [Win]::Area($h)
      if (-not $a) { throw 'the game window is too small' }
      $px = New-Object System.Collections.ArrayList
      foreach ($c in $p.caixas) {
        $b = New-Object System.Drawing.Bitmap ([int]$c.w), ([int]$c.h), ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
        try {
          $g = [System.Drawing.Graphics]::FromImage($b); $g.CopyFromScreen($a[0] + $c.x, $a[1] + $c.y, 0, 0, $b.Size); $g.Dispose()
          $null = $px.Add((Pixels $b))
        } finally { $b.Dispose() }
      }
      return @{ px = $px }
    }
    'ler' {
      if (-not $script:foto) { throw 'no picture' }
      return @{ linhas = (LerTexto $script:foto $p.x $p.y $p.w $p.h $p.escala) }
    }
    'lerArquivo' {
      $b = Abrir $p.arquivo $p.w $p.h
      try { return @{ linhas = (LerTexto $b 0 0 $p.w $p.h $p.escala) } } finally { $b.Dispose() }
    }
    'soltar' { if ($script:foto) { $script:foto.Dispose(); $script:foto = $null }; return @{} }
    default { throw "unknown request: $($p.cmd)" }
  }
}

$copias = [Win]::GetClipboardSequenceNumber()
Enviar @{ ev = 'pronto'; leitor = [bool]$leitor }
$pedido = $entrada.ReadLineAsync()
while ($true) {
  if ($pedido.Wait(80)) {
    $linha = $pedido.Result
    if ($null -eq $linha) { break }
    $pedido = $entrada.ReadLineAsync()
    $p = $null
    try {
      $p = ConvertFrom-Json $linha
      $r = Atender $p
      $r.id = $p.id; $r.ok = $true
      Enviar $r
    } catch { if ($p) { Enviar @{ id = $p.id; ok = $false; erro = $_.Exception.Message } } }
  }
  $h = [Win]::GetForegroundWindow()
  $volta++
  if ($h -ne $janela -or $volta -ge 12) {
    $volta = 0; $janela = $h; $pid1 = [Win]::Pid($h)
    $prog = [Win]::Programa($pid1); $sim = [Win]::EhJogo($prog)
    if ($sim) {
      $a = [Win]::Area($h)
      if ($a -and "$a" -ne $area) { $area = "$a"; Enviar @{ ev = 'janela'; x = $a[0]; y = $a[1]; w = $a[2]; h = $a[3] } }
      if ($prog -ne $exe) { $exe = $prog; Enviar @{ ev = 'exe'; caminho = $prog } }
    }
    if ($sim -ne $jogoNaFrente) { $jogoNaFrente = $sim; Enviar @{ ev = 'frente'; jogo = $sim } }
  }
  $n = [Win]::GetClipboardSequenceNumber()
  if ($n -ne $copias) {
    $copias = $n
    if ($jogoNaFrente -and [Win]::DonoDaCopia($pid1)) { Enviar @{ ev = 'copia' } }
  }
}
