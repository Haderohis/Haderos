<?php
// Photos de HadeTools (Timeline, Voyage) stockées chez l'utilisateur au lieu de Supabase :
//
// - Nextcloud relié (onglet Photos) → dans Nextcloud : /HadeTools/<id utilisateur>/<uuid>.jpg ;
// - sinon sur le disque du serveur, HORS de public_html : ~/haderos-photos/<id utilisateur>/<uuid>.jpg
//   (jamais touché par le déploiement FTP). « to_nextcloud » déplace ensuite ces fichiers dans Nextcloud.
// La référence en base (« hd:<uid>/<uuid>.jpg ») est la même dans les deux cas.
// - Qui est connecté ? On demande à Supabase (/auth/v1/user) avec le jeton de session envoyé par l'app.
// - Qui peut voir une photo ? Son propriétaire, et toute personne qui voit un moment de Timeline,
//   un jeu d'un objectif à deux, un voyage ou un élément de voyage qui l'utilise (vérifié en lisant ces tables avec le jeton
//   de la personne : les règles RLS de Supabase décident, comme pour le reste de l'app).
// - Affichage : liens signés (HMAC) valables ~1 h, comme les liens signés Supabase.
//   La clé de signature est créée toute seule au premier appel (~/haderos-photos/.secret).
//
// Actions (?a=) :
//   POST upload  corps = image (JPEG/PNG/WebP)       → { ref: "hd:<uid>/<uuid>.jpg" }
//   POST sign    { paths: [...] }                    → { urls: { path: url }, exp }
//   GET  view    &p=&e=&s=  (lien signé, sans jeton) → l'image
//   POST share   { paths: [...], with: id }  (les siennes, Play Together) → { done: [paths] }
//   POST delete  { paths: [...] }  (les siennes)     → { deleted }
//   GET  list    (les siennes)                       → { files: [{ name, size, created_at, where }], bytes, local_count, nextcloud }
//   POST to_nextcloud  (les siennes, disque → Nextcloud) → { moved, left }

require __DIR__ . '/_nextcloud.php';

// Dossier Nextcloud des photos de l'app : directement dans /Photos-site/<uid>_<uuid>.jpg (demande utilisateur 2026-12-19),
// visibles dans l'onglet Photos. Le préfixe <uid>_ dit à quel compte est la photo (jamais confondue avec ses photos à lui). Ancien emplacement (quelques minutes en prod) : /HadeTools/<uid>/<uuid>.jpg, encore lu.
const NC_DIR = '/Photos-site';
const NC_OLD = '/HadeTools';
// Photos d'un autre compte que le propriétaire du Nextcloud : dans le dossier de ce compte (/HadeTools-comptes/<uid>/),
// pour qu'il les voie dans son onglet Photos. Avant le 2026-12-19 au soir elles allaient aussi dans /Photos-site (encore lu).
function nc_path(string $p): string {
  $uid = explode('/', $p)[0];
  $name = str_replace('/', '_', $p);
  return ($uid === (nc_conf()['owner'] ?? '') ? NC_DIR : "/HadeTools-comptes/$uid") . '/' . $name;
}
function nc_site_path(string $p): string { return NC_DIR . '/' . str_replace('/', '_', $p); }
function nc_old_path(string $p): string { return NC_OLD . '/' . $p; }
// Quelques minutes, le dossier a été écrit en minuscules (« /photos-site ») : encore lu
function nc_lower_path(string $p): string { return '/photos-site/' . str_replace('/', '_', $p); }

// Envoie une photo dans Nextcloud (si relié). true si elle y est.
function nc_put(string $p, string $data, int $mtime = 0): bool {
  $c = nc_conf();
  if (!$c) return false;
  if (!nc_mkdirs($c, dirname(nc_path($p)))) return false;
  // X-OC-MTime : le fichier garde la date de prise de vue (tri et filtres de l'onglet Photos)
  [$code] = nc_request($c, 'PUT', dav_url($c, nc_path($p)), array_merge(['Content-Type: application/octet-stream'], $mtime ? ["X-OC-MTime: $mtime"] : []), $data);
  return $code === 201 || $code === 204;
}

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
  foreach ((supabase_get("/rest/v1/duo_games?select=photo&photo=in.$in", $jwt) ?? []) as $r) $seen[$r['photo'] ?? ''] = true;
  foreach ((supabase_get("/rest/v1/duo_photos?select=photo&photo=in.$in", $jwt) ?? []) as $r) $seen[$r['photo'] ?? ''] = true;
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
  $ext = pathinfo($p, PATHINFO_EXTENSION);
  $type = array_search($ext, EXT, true) ?: 'application/octet-stream';
  // &d=1 : version d'affichage (aperçu Nextcloud 2048 px) au lieu de l'original, plus légère pour les listes
  $display = ($_GET['d'] ?? '') === '1';
  // &w=512 en plus : miniature (grille de l'objectif à deux)
  $side = ($_GET['w'] ?? '') === '512' ? 512 : 2048;
  $etag = '"' . md5($p . ($display ? '|d' . ($side === 512 ? '512' : '') : '')) . '"'; // une photo ne change jamais (nom aléatoire, jamais réécrit)
  header('Cache-Control: private, max-age=' . max(0, $e - time()));
  header('ETag: ' . $etag);
  header('X-Content-Type-Options: nosniff');
  if (trim($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) { http_response_code(304); exit; }
  $file = photos_root() . '/' . $p;
  if (is_file($file)) {
    header("Content-Type: $type");
    header('Content-Length: ' . filesize($file));
    if ($method === 'GET') readfile($file);
    exit;
  }
  // Pas (plus) sur le disque : dans Nextcloud
  $c = nc_conf();
  if (!$c) { http_response_code(404); exit; }
  if ($method === 'HEAD') { header("Content-Type: $type"); exit; }
  $out = fopen('php://output', 'wb');
  $cands = array_unique([nc_path($p), nc_site_path($p), nc_lower_path($p), nc_old_path($p)]);
  // Envoie la réponse de Nextcloud seulement si elle est bonne (200) : sinon rien n'est écrit et on essaie la suite
  $stream = function (string $url, string $defType) use ($c, $out): int {
    $status = 0; $ctype = '';
    $ch = curl_init($url);
    curl_setopt_array($ch, [
      CURLOPT_USERPWD => $c['user'] . ':' . $c['password'],
      CURLOPT_HTTPHEADER => ['OCS-APIRequest: true'],
      CURLOPT_TIMEOUT => 120, CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_FOLLOWLOCATION => false,
      CURLOPT_HEADERFUNCTION => function ($ch, $h) use (&$status, &$ctype, $defType) {
        if (preg_match('#^HTTP/\S+\s+(\d+)#', $h, $m)) { $status = (int) $m[1]; return strlen($h); }
        if ($status !== 200) return strlen($h);
        if (stripos($h, 'content-length:') === 0) header(trim($h));
        if (stripos($h, 'content-type:') === 0) $ctype = trim(substr($h, 13));
        if (trim($h) === '') header('Content-Type: ' . (str_starts_with($ctype, 'image/') ? $ctype : $defType));
        return strlen($h);
      },
      CURLOPT_WRITEFUNCTION => function ($ch, $data) use (&$status, $out) { if ($status === 200) fwrite($out, $data); return strlen($data); },
    ]);
    curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return $code;
  };
  $code = 0;
  if ($display) {
    foreach ($cands as $alt) {
      $u = rtrim($c['url'], '/') . '/index.php/core/preview.png?' . http_build_query(['file' => $alt, 'x' => $side, 'y' => $side, 'a' => 1, 'forceIcon' => 0]);
      if (($code = $stream($u, 'image/jpeg')) === 200) exit;
    }
  }
  foreach ($cands as $alt) {
    if (($code = $stream(dav_url($c, $alt), $type)) === 200) break;
  }
  if ($code !== 200 && !headers_sent()) http_response_code(404);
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
  $b = random_bytes(16);
  $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
  $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
  $id = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
  $path = "$uid/$id.$ext";
  $mt = (int) ($_GET['mtime'] ?? 0); // date de prise de vue envoyée par l'app (secondes)
  if ($mt < 946684800 || $mt > time() + 86400) $mt = 0;
  // Nextcloud relié → la photo y va ; sinon (ou s'il ne répond pas) sur le disque du serveur
  if (nc_put($path, $data, $mt)) out(200, ['ref' => 'hd:' . $path, 'size' => strlen($data), 'where' => 'nextcloud']);
  $dir = photos_root() . '/' . $uid;
  if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) out(500, ['error' => 'storage']);
  if (file_put_contents(photos_root() . '/' . $path, $data, LOCK_EX) !== strlen($data)) out(500, ['error' => 'write']);
  if ($mt) @touch(photos_root() . '/' . $path, $mt);
  out(200, ['ref' => 'hd:' . $path, 'size' => strlen($data), 'where' => 'server']);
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
  // &d=1 : l'app affiche l'aperçu 2048 px (les originaux peuvent peser plusieurs Mo)
  foreach ($ok as $p) $urls[$p] = $base . '?a=view&p=' . rawurlencode($p) . "&e=$exp&s=" . sign($p, $exp) . '&d=1';
  out(200, ['urls' => $urls, 'exp' => $exp]);
}

if ($a === 'delete' && $method === 'POST') {
  [$uid] = auth();
  $c = nc_conf();
  $n = 0;
  foreach (body_paths() as $p) {
    if (!str_starts_with($p, "$uid/")) continue;
    $file = photos_root() . '/' . $p;
    if (is_file($file) && unlink($file)) { $n++; continue; }
    if ($c) {
      [$code] = nc_request($c, 'DELETE', dav_url($c, nc_path($p)));
      foreach (array_unique([nc_site_path($p), nc_lower_path($p), nc_old_path($p)]) as $alt) if ($code === 404) [$code] = nc_request($c, 'DELETE', dav_url($c, $alt));
      if ($code === 204) $n++;
      // Plus de fichier : son partage n'a plus de sens
      if ($code === 204 || $code === 404) shares_update(function (&$all) use ($uid, $p) {
        foreach ($all as $k => $sh) if (($sh['owner'] ?? '') === $uid && in_array($sh['path'] ?? '', [nc_path($p), nc_site_path($p)], true)) unset($all[$k]);
      });
    }
  }
  out(200, ['deleted' => $n]);
}

// Partage d'office avec une personne (Play Together) : elle les voit dans Photos → « Partagées avec moi ».
// Relançable : une photo déjà partagée d'office avec elle est laissée telle quelle, même si le partage a été retiré depuis.
if ($a === 'share' && $method === 'POST') {
  [$uid] = auth();
  $c = nc_conf();
  if (!$c) out(409, ['error' => 'not_configured']);
  $to = strtolower((string) (json_body()['with'] ?? ''));
  if (!preg_match('/^' . UUID . '$/', $to) || $to === $uid) out(400, ['error' => 'with']);
  $known = [];
  foreach (shares_all() as $sh) if (($sh['owner'] ?? '') === $uid && in_array($to, $sh['auto'] ?? [], true)) $known[$sh['path']] = true;
  $done = [];
  foreach (array_slice(body_paths(), 0, 20) as $p) {
    if (!str_starts_with($p, "$uid/")) continue;
    $path = nc_path($p);
    if (isset($known[$path])) { $done[] = $p; continue; }
    [$code, $xml] = nc_request($c, 'PROPFIND', dav_url($c, $path), ['Depth: 0', 'Content-Type: application/xml'],
      '<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns"><d:prop><d:getlastmodified/><d:getcontenttype/><oc:fileid/></d:prop></d:propfind>');
    $doc = $code === 207 ? @simplexml_load_string($xml) : false;
    if ($doc === false) continue; // pas (encore) dans Nextcloud : réessayé à la prochaine ouverture de l'album
    $prop = $doc->children('DAV:')->response->propstat->children('DAV:')->prop;
    $info = ['name' => basename($path), 'type' => (string) $prop->getcontenttype ?: 'image/jpeg',
      'fileid' => (string) $prop->children('http://owncloud.org/ns')->fileid, 'mtime' => strtotime((string) $prop->getlastmodified) ?: 0];
    shares_update(function (&$all) use ($uid, $path, $to, $info) {
      foreach ($all as $k => $sh) {
        if (($sh['owner'] ?? '') !== $uid || ($sh['path'] ?? '') !== $path) continue;
        $all[$k]['with'] = array_values(array_unique(array_merge($sh['with'] ?? [], [$to])));
        $all[$k]['auto'] = array_values(array_unique(array_merge($sh['auto'] ?? [], [$to])));
        return;
      }
      $all[bin2hex(random_bytes(8))] = ['owner' => $uid, 'path' => $path] + $info + ['with' => [$to], 'auto' => [$to], 'at' => time()];
    });
    $done[] = $p;
  }
  out(200, ['done' => $done]);
}

if ($a === 'list' && $method === 'GET') {
  [$uid] = auth();
  $files = [];
  $bytes = 0;
  $local = 0;
  $dir = photos_root() . '/' . $uid;
  if (is_dir($dir)) {
    foreach (scandir($dir) ?: [] as $f) {
      if (!valid_path("$uid/$f")) continue;
      $size = (int) filesize("$dir/$f");
      $bytes += $size;
      $local++;
      $files[$f] = ['name' => $f, 'size' => $size, 'created_at' => gmdate('c', (int) filemtime("$dir/$f")), 'where' => 'server'];
    }
  }
  $c = nc_conf();
  if ($c) {
    [$code, $xml] = nc_request($c, 'PROPFIND', dav_url($c, dirname(nc_path("$uid/x.jpg"))), ['Depth: 1', 'Content-Type: application/xml'],
      '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:getlastmodified/><d:getcontentlength/></d:prop></d:propfind>');
    $doc = $code === 207 ? @simplexml_load_string($xml) : false;
    if ($doc !== false) {
      foreach ($doc->children('DAV:')->response as $r) {
        $name = basename(rawurldecode((string) $r->children('DAV:')->href));
        if (!str_starts_with($name, "{$uid}_")) continue; // ses photos à lui, ou celles d'un autre compte
        $f = substr($name, strlen($uid) + 1);
        if (!valid_path("$uid/$f") || isset($files[$f])) continue;
        $prop = $r->children('DAV:')->propstat->children('DAV:')->prop;
        $size = (int) $prop->getcontentlength;
        $bytes += $size;
        $files[$f] = ['name' => $f, 'size' => $size, 'created_at' => gmdate('c', strtotime((string) $prop->getlastmodified) ?: 0), 'where' => 'nextcloud'];
      }
    }
  }
  out(200, ['files' => array_values($files), 'bytes' => $bytes, 'local_count' => $local, 'nextcloud' => (bool) $c]);
}

// Mes photos encore sur le disque du serveur → Nextcloud (par lots d'environ 20 s ; relancer tant que left > 0)
if ($a === 'to_nextcloud' && $method === 'POST') {
  [$uid] = auth();
  $c = nc_conf();
  if (!$c) out(409, ['error' => 'not_configured']);
  // Ancien dossier Nextcloud /HadeTools/<uid>/ → /photos-site/<uid>_<uuid>.jpg (déplacement côté Nextcloud)
  [$code, $xml] = nc_request($c, 'PROPFIND', dav_url($c, NC_OLD . "/$uid"), ['Depth: 1', 'Content-Type: application/xml'],
    '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/></d:prop></d:propfind>');
  $old = $code === 207 ? @simplexml_load_string($xml) : false;
  $movedOld = 0;
  if ($old !== false && nc_mkdirs($c, dirname(nc_path("$uid/x.jpg")))) {
    foreach ($old->children('DAV:')->response as $r) {
      $f = basename(rawurldecode((string) $r->children('DAV:')->href));
      if (!valid_path("$uid/$f")) continue;
      [$code] = nc_request($c, 'MOVE', dav_url($c, nc_old_path("$uid/$f")), ['Destination: ' . dav_url($c, nc_path("$uid/$f")), 'Overwrite: F']);
      if ($code === 201 || $code === 204) $movedOld++;
    }
  }
  $dir = photos_root() . '/' . $uid;
  $start = time();
  $moved = 0;
  $left = 0;
  foreach (is_dir($dir) ? (scandir($dir) ?: []) : [] as $f) {
    if (!valid_path("$uid/$f")) continue;
    if (time() - $start > 20) { $left++; continue; }
    $data = (string) file_get_contents("$dir/$f");
    if (nc_put("$uid/$f", $data)) { unlink("$dir/$f"); $moved++; } else $left++;
  }
  out(200, ['moved' => $moved + $movedOld, 'left' => $left]);
}

out(404, ['error' => 'action']);
