<?php
// Photos de HadeTools stockées sur le serveur o2switch (espace disque illimité) au lieu de Supabase.
//
// - Les fichiers sont HORS de public_html : ~/haderos-photos/<id utilisateur>/<uuid>.jpg
//   → impossibles à ouvrir directement, et jamais touchés par le déploiement FTP.
// - Qui est connecté ? On demande à Supabase (/auth/v1/user) avec le jeton de session envoyé par l'app.
// - Qui peut voir une photo ? Son propriétaire, et toute personne qui voit un moment de Timeline,
//   un voyage ou un élément de voyage qui l'utilise (vérifié en lisant ces tables avec le jeton
//   de la personne : les règles RLS de Supabase décident, comme pour le reste de l'app).
// - Affichage : liens signés (HMAC) valables ~1 h, comme les liens signés Supabase.
//   La clé de signature est créée toute seule au premier appel (~/haderos-photos/.secret).
//
// Actions (?a=) :
//   POST upload  corps = image (JPEG/PNG/WebP)       → { ref: "hd:<uid>/<uuid>.jpg" }
//   POST sign    { paths: [...] }                    → { urls: { path: url }, exp }
//   GET  view    &p=&e=&s=  (lien signé, sans jeton) → l'image
//   POST delete  { paths: [...] }  (les siennes)     → { deleted }
//   GET  list    (les siennes)                       → { files: [{ name, size, created_at }], bytes }

require __DIR__ . '/_common.php';

const MAX_BYTES = 20 * 1024 * 1024;
const TTL = 3600;
const EXT = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];

function valid_path(string $p): bool {
  return (bool) preg_match('#^' . UUID . '/' . UUID . '\.(jpg|png|webp)$#', $p);
}

function sign(string $p, int $exp): string {
  return hash_hmac('sha256', "$p|$exp", secret());
}


function body_paths(): array {
  $paths = json_body()['paths'] ?? [];
  if (!is_array($paths)) return [];
  return array_values(array_unique(array_filter(array_map('strval', $paths), 'valid_path')));
}

// Parmi ces photos d'autres personnes, celles que je vois via un moment, un voyage ou un élément de voyage
function readable_by(array $paths, string $jwt): array {
  if (!$paths) return [];
  $refs = array_map(fn($p) => 'hd:' . $p, $paths);
  $in = rawurlencode('(' . implode(',', array_map(fn($r) => '"' . $r . '"', $refs)) . ')');
  $arr = rawurlencode('{' . implode(',', array_map(fn($r) => '"' . $r . '"', $refs)) . '}');
  $seen = [];
  foreach ((supabase_get("/rest/v1/timeline_moments?select=photo&photo=in.$in", $jwt) ?? []) as $r) $seen[$r['photo'] ?? ''] = true;
  foreach ((supabase_get("/rest/v1/trips?select=cover&cover=in.$in", $jwt) ?? []) as $r) $seen[$r['cover'] ?? ''] = true;
  foreach ((supabase_get("/rest/v1/trip_items?select=photos&photos=ov.$arr", $jwt) ?? []) as $r) {
    foreach (($r['photos'] ?? []) as $p) $seen[$p] = true;
  }
  return array_values(array_filter($paths, fn($p) => isset($seen['hd:' . $p])));
}

$a = $_GET['a'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

if ($a === 'view' && ($method === 'GET' || $method === 'HEAD')) {
  $p = (string) ($_GET['p'] ?? '');
  $e = (int) ($_GET['e'] ?? 0);
  $s = (string) ($_GET['s'] ?? '');
  if (!valid_path($p) || $e < time() || !hash_equals(sign($p, $e), $s)) { http_response_code(403); exit; }
  $file = photos_root() . '/' . $p;
  if (!is_file($file)) { http_response_code(404); exit; }
  $etag = '"' . md5($p . filemtime($file)) . '"';
  header('Cache-Control: private, max-age=' . max(0, $e - time()));
  header('ETag: ' . $etag);
  header('X-Content-Type-Options: nosniff');
  if (trim($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) { http_response_code(304); exit; }
  $ext = pathinfo($p, PATHINFO_EXTENSION);
  header('Content-Type: ' . (array_search($ext, EXT, true) ?: 'application/octet-stream'));
  header('Content-Length: ' . filesize($file));
  if ($method === 'GET') readfile($file);
  exit;
}

if ($a === 'upload' && $method === 'POST') {
  [$uid] = auth();
  $len = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
  if ($len <= 0 || $len > MAX_BYTES) out(413, ['error' => 'size']);
  $data = (string) file_get_contents('php://input');
  if (strlen($data) === 0 || strlen($data) > MAX_BYTES) out(413, ['error' => 'size']);
  $info = @getimagesizefromstring($data);
  $ext = EXT[$info['mime'] ?? ''] ?? null;
  if (!$info || !$ext) out(415, ['error' => 'type']);
  $dir = photos_root() . '/' . $uid;
  if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) out(500, ['error' => 'storage']);
  $b = random_bytes(16);
  $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
  $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
  $id = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
  $path = "$uid/$id.$ext";
  if (file_put_contents(photos_root() . '/' . $path, $data, LOCK_EX) !== strlen($data)) out(500, ['error' => 'write']);
  out(200, ['ref' => 'hd:' . $path, 'size' => strlen($data)]);
}

if ($a === 'sign' && $method === 'POST') {
  [$uid, $jwt] = auth();
  $paths = array_slice(body_paths(), 0, 500);
  $mine = array_filter($paths, fn($p) => str_starts_with($p, "$uid/"));
  $ok = array_merge($mine, readable_by(array_values(array_diff($paths, $mine)), $jwt));
  // Expiration arrondie à l'heure : le lien reste le même pendant un moment → le navigateur garde l'image en cache
  $exp = (intdiv(time() + TTL, TTL) + 1) * TTL;
  $base = strtok($_SERVER['REQUEST_URI'], '?');
  $urls = [];
  foreach ($ok as $p) $urls[$p] = $base . '?a=view&p=' . rawurlencode($p) . "&e=$exp&s=" . sign($p, $exp);
  out(200, ['urls' => $urls, 'exp' => $exp]);
}

if ($a === 'delete' && $method === 'POST') {
  [$uid] = auth();
  $n = 0;
  foreach (body_paths() as $p) {
    if (!str_starts_with($p, "$uid/")) continue;
    $file = photos_root() . '/' . $p;
    if (is_file($file) && unlink($file)) $n++;
  }
  out(200, ['deleted' => $n]);
}

if ($a === 'list' && $method === 'GET') {
  [$uid] = auth();
  $files = [];
  $bytes = 0;
  $dir = photos_root() . '/' . $uid;
  if (is_dir($dir)) {
    foreach (scandir($dir) ?: [] as $f) {
      if (!valid_path("$uid/$f")) continue;
      $size = (int) filesize("$dir/$f");
      $bytes += $size;
      $files[] = ['name' => $f, 'size' => $size, 'created_at' => gmdate('c', (int) filemtime("$dir/$f"))];
    }
  }
  out(200, ['files' => $files, 'bytes' => $bytes]);
}

out(404, ['error' => 'action']);
