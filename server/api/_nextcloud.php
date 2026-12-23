<?php
// Accès au Nextcloud de l'utilisateur (WebDAV), partagé par nextcloud.php (onglet Photos) et photos.php
// (photos de la Timeline et des voyages, rangées dans Nextcloud quand il est relié). Pas appelable directement.
require_once __DIR__ . '/_common.php';

function nc_file(): string { return photos_root() . '/nextcloud.json'; }

function nc_conf(): ?array {
  if (!is_file(nc_file())) return null;
  $c = json_decode((string) file_get_contents(nc_file()), true);
  return is_array($c) && !empty($c['url']) ? $c : null;
}


// Chemin relatif à la racine Nextcloud de l'utilisateur, normalisé (« /Photos/2024 »), sans « .. »
function clean_path(string $p): string {
  $parts = [];
  foreach (explode('/', str_replace('\\', '/', $p)) as $seg) {
    if ($seg === '' || $seg === '.') continue;
    if ($seg === '..') out(400, ['error' => 'path']);
    $parts[] = $seg;
  }
  return '/' . implode('/', $parts);
}

function dav_url(array $c, string $path): string {
  $enc = implode('/', array_map('rawurlencode', array_filter(explode('/', $path), 'strlen')));
  return rtrim($c['url'], '/') . '/remote.php/dav/files/' . rawurlencode($c['user']) . '/' . $enc;
}

// Requête vers Nextcloud. $sink : ressource où écrire le corps (streaming), sinon corps renvoyé.
function nc_request(array $c, string $method, string $url, array $headers = [], $body = null, $sink = null, ?callable $onHeader = null): array {
  $ch = curl_init($url);
  $opts = [
    CURLOPT_CUSTOMREQUEST => $method,
    CURLOPT_USERPWD => $c['user'] . ':' . $c['password'],
    CURLOPT_HTTPHEADER => array_merge(['OCS-APIRequest: true'], $headers),
    CURLOPT_TIMEOUT => 120,
    CURLOPT_CONNECTTIMEOUT => 10,
    CURLOPT_FOLLOWLOCATION => false,
  ];
  if ($method === 'HEAD') $opts[CURLOPT_NOBODY] = true;
  if ($body !== null) {
    if (is_resource($body)) {
      $opts[CURLOPT_UPLOAD] = true; $opts[CURLOPT_INFILE] = $body;
      $st = @fstat($body);
      $opts[CURLOPT_INFILESIZE] = ($st && $st['size'] > 0) ? $st['size'] : (int) ($_SERVER['CONTENT_LENGTH'] ?? -1);
    } else $opts[CURLOPT_POSTFIELDS] = $body;
  }
  if ($sink) {
    $code = 0;
    $opts[CURLOPT_HEADERFUNCTION] = function ($ch, $h) use ($onHeader) { if ($onHeader) $onHeader($h); return strlen($h); };
    $opts[CURLOPT_WRITEFUNCTION] = function ($ch, $data) use ($sink) { fwrite($sink, $data); return strlen($data); };
  } else {
    $opts[CURLOPT_RETURNTRANSFER] = true;
  }
  curl_setopt_array($ch, $opts);
  $res = curl_exec($ch);
  $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
  $err = curl_error($ch);
  curl_close($ch);
  return [$code, $sink ? '' : (string) $res, $err];
}


// Crée le dossier et ses parents s'ils n'existent pas (405 = existe déjà)
function nc_mkdirs(array $c, string $path): bool {
  $cur = '';
  foreach (array_filter(explode('/', $path), 'strlen') as $seg) {
    $cur .= '/' . $seg;
    [$code] = nc_request($c, 'MKCOL', dav_url($c, $cur));
    if (!in_array($code, [201, 405], true)) return false;
  }
  return true;
}

// ─── Partages (fichier JSON hors du site) ──────────────────────────────────
// id → { owner, path, name, type, fileid, mtime, with: [ids], at, auto?: [ids] }
// auto = personnes ajoutées d'office par Play Together : gardé même si le partage est retiré ensuite,
// pour ne pas le remettre à la prochaine ouverture de l'album.
function shares_file(): string { return photos_root() . '/shares.json'; }
function shares_update(callable $fn) {
  $root = photos_root();
  if (!is_dir($root)) @mkdir($root, 0700, true);
  $fh = fopen(shares_file(), 'c+');
  flock($fh, LOCK_EX);
  $all = json_decode((string) stream_get_contents($fh), true) ?: [];
  $res = $fn($all);
  ftruncate($fh, 0); rewind($fh); fwrite($fh, json_encode($all)); fflush($fh);
  flock($fh, LOCK_UN); fclose($fh);
  @chmod(shares_file(), 0600);
  return $res;
}
function shares_all(): array {
  return is_file(shares_file()) ? (json_decode((string) file_get_contents(shares_file()), true) ?: []) : [];
}
