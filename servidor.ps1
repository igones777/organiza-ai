# Servidor simples para abrir o site em http://localhost:8080
# (o login com Google não funciona abrindo o arquivo direto).
# Como usar: clique com o botão direito neste arquivo > "Executar com o PowerShell".
# Para parar: feche a janela.
$porta = 8080
$pasta = $PSScriptRoot
$tipos = @{ ".html" = "text/html; charset=utf-8"; ".css" = "text/css; charset=utf-8"; ".js" = "text/javascript; charset=utf-8";
            ".png" = "image/png"; ".jpg" = "image/jpeg"; ".svg" = "image/svg+xml"; ".ico" = "image/x-icon"; ".json" = "application/json" }
$ouvinte = New-Object System.Net.HttpListener
$ouvinte.Prefixes.Add("http://localhost:$porta/")
$ouvinte.Start()
Write-Host "Site no ar em http://localhost:$porta  (feche esta janela para parar)" -ForegroundColor Green
Start-Process "http://localhost:$porta/"
try {
  while ($ouvinte.IsListening) {
    $ctx = $ouvinte.GetContext()
    $caminho = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart("/"))
    if ($caminho -eq "") { $caminho = "index.html" }
    $arquivo = [IO.Path]::GetFullPath((Join-Path $pasta $caminho))
    $resp = $ctx.Response
    # só entrega arquivos de dentro desta pasta
    if ($arquivo.StartsWith($pasta) -and (Test-Path $arquivo -PathType Leaf)) {
      $bytes = [IO.File]::ReadAllBytes($arquivo)
      $ext = [IO.Path]::GetExtension($arquivo).ToLower()
      $resp.ContentType = if ($tipos[$ext]) { $tipos[$ext] } else { "application/octet-stream" }
      $resp.OutputStream.Write($bytes, 0, $bytes.Length)
    } else {
      $resp.StatusCode = 404
      $b = [Text.Encoding]::UTF8.GetBytes("Página não encontrada")
      $resp.OutputStream.Write($b, 0, $b.Length)
    }
    $resp.Close()
  }
} finally { $ouvinte.Stop() }
