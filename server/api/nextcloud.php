<?php
// Onglet Photos de HadeTools : passerelle vers le Nextcloud de l'utilisateur (offre o2switch).
//
// - Les identifiants Nextcloud (adresse, identifiant, MOT DE PASSE D'APPLICATION) sont saisis une fois dans l'app
//   et rangés côté serveur, hors de public_html : ~/haderos-photos/nextcloud.json (droits 0600).
//   Ils ne repartent jamais vers le navigateur.
// - Le compte Haderos qui fait la configuration en devient le propriétaire : lui seul peut voir les photos,
//   en ajouter, ou déconnecter Nextcloud. (Pour tout remettre à zéro : supprimer ce fichier dans cPanel.)
// - Miniatures et photos : liens signés (HMAC, ~1 h) vers cette passerelle, qui les relit chez Nextcloud.
//
// Actions (?a=) :
//   GET  status                          → { configured, owner, url?, user? }
//   POST setup  { url, user, password }  → teste la connexion puis enregistre
//   POST reset                           → déconnecte (propriétaire)
//   GET  list   &path=/Photos-site/…            → { path, items: [{ name, path, dir, type, size, mtime, thumb?, full?, file? }] }
//   GET  thumb  &id=&x=&e=&s=            → miniature JPEG (lien signé)
//   GET  file   &p=&e=&s=                → fichier d'origine (lien signé)
//   POST upload &path=&name=  corps = fichier → { item }
//   GET  quota                           → { mine, others, used, available } (octets ; available < 0 = illimité)
//   POST share  { path, with: [ids] }    → partage une de mes photos (with vide = ne plus partager)
//   GET  shared                          → photos partagées avec moi
//   POST unshare { id }                  → retire une photo de MES partages reçus (la photo n'est pas touchée)
//   POST delete { path }                  → supprime (corbeille Nextcloud) un fichier de Photos-site dont on est propriétaire

require __DIR__ . '/_nextcloud.php';

const TTL = 3600;
// L'onglet ne montre QUE ce dossier (et ses sous-dossiers), et seulement les fichiers dont l'utilisateur est propriétaire
// (pas ceux qu'on lui a partagés). Demande utilisateur 2026-12-19.
const ROOT = '/Photos-site'; // nom exact du dossier dans le Nextcloud de l'utilisateur (avec la majuscule)
// Les autres comptes Haderos utilisent aussi ce Nextcloud (choix utilisateur 2026-12-19), chacun dans son dossier :
// /HadeTools-comptes/<id du compte>. Chacun ne voit que le sien ; le partage se fait photo par photo (shares.json).
const USERS_ROOT = '/HadeTools-comptes';

function in_root(string $p, string $root = ROOT): bool { return $p === $root || str_starts_with($p, $root . '/'); }

// Compte connecté → [config Nextcloud, id du compte, est-ce le propriétaire du Nextcloud, dossier racine du compte]
function user_ctx(): array {
  [$uid] = auth();
  $c = nc_conf();
  if (!$c) out(409, ['error' => 'not_configured']);
  $admin = ($c['owner'] ?? '') === $uid;
  return [$c, $uid, $admin, $admin ? ROOT : USERS_ROOT . '/' . $uid];
}

// ─── Partages (fichier JSON hors du site) ──────────────────────────────────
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

// Identifiant Nextcloud du propriétaire du compte (peut différer de l'identifiant de connexion) : propriétaire de la racine
function nc_uid(array &$c): ?string {
  if (!empty($c['uid'])) return $c['uid'];
  [$code, $xml] = nc_request($c, 'PROPFIND', dav_url($c, '/'), ['Depth: 0', 'Content-Type: application/xml'],
    '<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns"><d:prop><oc:owner-id/></d:prop></d:propfind>');
  $doc = $code === 207 ? @simplexml_load_string($xml) : false;
  if ($doc === false) return null;
  $uid = (string) $doc->children('DAV:')->response->propstat->children('DAV:')->prop->children('http://owncloud.org/ns')->{'owner-id'};
  if ($uid === '') return null;
  $c['uid'] = $uid;
  if (is_file(nc_file())) { $tmp = nc_file() . '.' . bin2hex(random_bytes(4)); file_put_contents($tmp, json_encode($c)); chmod($tmp, 0600); rename($tmp, nc_file()); }
  return $uid;
}
const MAX_UPLOAD = 512 * 1024 * 1024;

function nc_sign(string $what, int $exp): string { return hash_hmac('sha256', "nc|$what|$exp", secret()); }

function owner_conf(): array {
  [$uid] = auth();
  $c = nc_conf();
  if (!$c) out(409, ['error' => 'not_configured']);
  if (($c['owner'] ?? '') !== $uid) out(403, ['error' => 'not_owner']);
  return $c;
}

const PROPS = '<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns" xmlns:nc="http://nextcloud.org/ns"><d:prop>'
  . '<d:getlastmodified/><d:getcontenttype/><d:getcontentlength/><d:resourcetype/><oc:fileid/><oc:owner-id/><nc:has-preview/><nc:metadata-photos-original_date_time/></d:prop></d:propfind>';

// ─── Date de prise de vue (pour filtrer par date dans l'onglet Photos) ─────
// Nextcloud ≥ 28 la donne (nc:metadata-photos-original_date_time). Sinon : on lit le début du JPEG (EXIF
// DateTimeOriginal) et on garde le résultat dans ~/haderos-photos/taken.json (fileid → date) pour ne le faire qu'une fois.
function exif_taken(string $d): ?string {
  if (substr($d, 0, 2) !== "\xFF\xD8") return null;
  $o = 2; $n = strlen($d);
  while ($o + 4 <= $n) {
    if ($d[$o] !== "\xFF") return null;
    $m = ord($d[$o + 1]); $len = unpack('n', substr($d, $o + 2, 2))[1];
    if ($m === 0xE1 && substr($d, $o + 4, 6) === "Exif\0\0") return tiff_taken(substr($d, $o + 10, $len - 8));
    if ($m === 0xDA) return null; // début de l'image : plus de métadonnées
    $o += 2 + $len;
  }
  return null;
}
function tiff_taken(string $t): ?string {
  if (strlen($t) < 8) return null;
  $le = substr($t, 0, 2) === 'II';
  $u16 = fn($o) => $o + 2 <= strlen($t) ? unpack($le ? 'v' : 'n', substr($t, $o, 2))[1] : 0;
  $u32 = fn($o) => $o + 4 <= strlen($t) ? unpack($le ? 'V' : 'N', substr($t, $o, 4))[1] : 0;
  $find = function (int $ifd, int $tag) use ($u16, $u32, $t): ?int {
    $cnt = $u16($ifd);
    for ($i = 0; $i < $cnt && $i < 500; $i++) {
      $e = $ifd + 2 + 12 * $i;
      if ($u16($e) === $tag) return $u32($e + 8);
    }
    return null;
  };
  $ifd0 = $u32(4);
  $exif = $find($ifd0, 0x8769);
  $off = ($exif ? ($find($exif, 0x9003) ?? $find($exif, 0x9004)) : null) ?? $find($ifd0, 0x0132);
  if (!$off) return null;
  $v = substr($t, $off, 19); // « 2024:07:14 18:32:05 »
  if (!preg_match('/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/', $v, $m) || $m[1] === '0000') return null;
  return "$m[1]-$m[2]-$m[3] $m[4]:$m[5]:$m[6]";
}
function taken_file(): string { return photos_root() . '/taken.json'; }

function item_from(\SimpleXMLElement $r, string $userRoot): ?array {
  $href = rawurldecode((string) $r->children('DAV:')->href);
  $pos = strpos($href, $userRoot);
  if ($pos === false) return null;
  $path = clean_path(substr($href, $pos + strlen($userRoot)));
  $prop = null;
  foreach ($r->children('DAV:')->propstat as $ps) {
    if (str_contains((string) $ps->children('DAV:')->status, '200')) { $prop = $ps->children('DAV:')->prop; break; }
  }
  if (!$prop) return null;
  $dir = isset($prop->resourcetype) && str_contains((string) $prop->resourcetype->asXML(), 'collection');
  $oc = $prop->children('http://owncloud.org/ns');
  $nc = $prop->children('http://nextcloud.org/ns');
  return [
    'name' => $path === '/' ? '' : basename($path),
    'path' => $path,
    'dir' => $dir,
    'type' => (string) $prop->getcontenttype,
    'size' => (int) $prop->getcontentlength,
    'mtime' => strtotime((string) $prop->getlastmodified) ?: 0,
    'id' => (string) $oc->fileid,
    'owner' => (string) $oc->{'owner-id'},
    'preview' => ((string) $nc->{'has-preview'}) === 'true',
    'taken' => ($ts = (int) $nc->{'metadata-photos-original_date_time'}) > 0 ? gmdate('Y-m-d H:i:s', $ts) : null,
  ];
}

$a = $_GET['a'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

// ─── Liens signés (pas de jeton : ce sont des <img>) ───────────────────────

if (($a === 'thumb' || $a === 'file') && ($method === 'GET' || $method === 'HEAD')) {
  $e = (int) ($_GET['e'] ?? 0);
  $s = (string) ($_GET['s'] ?? '');
  $c = nc_conf();
  $p = '';
  if (!$c || $e < time()) { http_response_code(403); exit; }
  if ($a === 'thumb') {
    $id = (string) ($_GET['id'] ?? '');
    $x = (int) ($_GET['x'] ?? 256);
    if (!preg_match('/^\d+$/', $id) || !in_array($x, [256, 512, 2048], true) || !hash_equals(nc_sign("t|$id|$x", $e), $s)) { http_response_code(403); exit; }
    $url = rtrim($c['url'], '/') . '/index.php/core/preview?' . http_build_query(['fileId' => $id, 'x' => $x, 'y' => $x, 'a' => $x === 2048 ? 1 : 0, 'forceIcon' => 0]);
    $type = 'image/jpeg';
  } else {
    $p = clean_path((string) ($_GET['p'] ?? ''));
    if (!(in_root($p) || in_root($p, USERS_ROOT)) || !hash_equals(nc_sign("f|$p", $e), $s)) { http_response_code(403); exit; }
    $url = dav_url($c, $p);
    $type = 'application/octet-stream';
  }
  // En-têtes de Nextcloud repris (type, taille) une fois le statut connu
  $status = 0;
  $sent = false;
  $out = fopen('php://output', 'wb');
  $forward = ['content-type', 'content-length', 'last-modified', 'etag'];
  $onHeader = function ($h) use (&$status, &$sent, $forward, $e, $a, $p) {
    if (preg_match('#^HTTP/\S+\s+(\d+)#', $h, $m)) { $status = (int) $m[1]; return; }
    if ($status !== 200) return;
    [$k] = explode(':', $h, 2) + [''];
    if (in_array(strtolower(trim($k)), $forward, true)) header(trim($h));
    if (trim($h) === '' && !$sent) {
      $sent = true;
      header('Cache-Control: private, max-age=' . max(0, $e - time()));
      header('X-Content-Type-Options: nosniff');
      if ($a === 'file') header("Content-Disposition: inline; filename*=UTF-8''" . rawurlencode(basename($p)));
    }
  };
  if ($method === 'HEAD') { http_response_code(200); exit; }
  [$code] = nc_request($c, 'GET', $url, [], null, $out, $onHeader);
  if ($code !== 200 && !headers_sent()) http_response_code($code === 404 ? 404 : 502);
  exit;
}

// ─── Configuration ─────────────────────────────────────────────────────────

if ($a === 'status' && $method === 'GET') {
  [$uid] = auth();
  $c = nc_conf();
  $owner = $c && ($c['owner'] ?? '') === $uid;
  out(200, ['configured' => (bool) $c, 'owner' => $owner] + ($owner ? ['url' => $c['url'], 'user' => $c['user']] : []));
}

if ($a === 'setup' && $method === 'POST') {
  [$uid] = auth();
  $old = nc_conf();
  if ($old && ($old['owner'] ?? '') !== $uid) out(403, ['error' => 'not_owner']);
  $b = json_body();
  $url = trim((string) ($b['url'] ?? ''));
  if ($url !== '' && !preg_match('#^https?://#i', $url)) $url = 'https://' . $url;
  // Adresse collée depuis le navigateur (…/index.php/apps/files…) → racine du Nextcloud
  $url = preg_replace('#/(index\.php|apps|remote\.php|login).*$#i', '', rtrim($url, '/'));
  $user = trim((string) ($b['user'] ?? ''));
  $password = trim((string) ($b['password'] ?? ''));
  if (!preg_match('#^(https://[^\s/]+|http://127\.0\.0\.1(:\d+)?)(/[^\s]*)?$#i', $url) || $user === '' || $password === '') out(400, ['error' => 'fields']);
  $c = ['url' => $url, 'user' => $user, 'password' => $password, 'owner' => $uid];
  [$code, , $err] = nc_request($c, 'PROPFIND', dav_url($c, '/'), ['Depth: 0', 'Content-Type: application/xml'], PROPS);
  if ($code === 401) out(400, ['error' => 'login']);
  if ($code !== 207) out(400, ['error' => 'unreachable', 'detail' => $err ?: "HTTP $code"]);
  $root = photos_root();
  if (!is_dir($root) && !@mkdir($root, 0700, true) && !is_dir($root)) out(500, ['error' => 'storage']);
  $tmp = nc_file() . '.' . bin2hex(random_bytes(4));
  file_put_contents($tmp, json_encode($c));
  chmod($tmp, 0600);
  rename($tmp, nc_file());
  out(200, ['ok' => true]);
}

if ($a === 'reset' && $method === 'POST') {
  owner_conf();
  @unlink(nc_file());
  out(200, ['ok' => true]);
}

// ─── Parcourir / ajouter ───────────────────────────────────────────────────

if ($a === 'list' && $method === 'GET') {
  [$c, $uid, $admin, $root] = user_ctx();
  $path = clean_path((string) ($_GET['path'] ?? $root));
  if (!in_root($path, $root)) $path = $root;
  if (!$admin && $path === $root) nc_mkdirs($c, $root); // premier passage : dossier du compte
  $me = $admin ? nc_uid($c) : null; // filtre « mes fichiers » : seulement pour le propriétaire du Nextcloud
  [$code, $xml] = nc_request($c, 'PROPFIND', dav_url($c, $path), ['Depth: 1', 'Content-Type: application/xml'], PROPS);
  if ($code === 404) out(404, ['error' => $path === $root ? 'no_root' : 'not_found', 'root' => $root]);
  if ($code === 401) out(502, ['error' => 'login']);
  if ($code !== 207) out(502, ['error' => 'nextcloud', 'detail' => "HTTP $code"]);
  $doc = @simplexml_load_string($xml);
  if ($doc === false) out(502, ['error' => 'nextcloud']);
  $userRoot = '/remote.php/dav/files/' . $c['user'];
  $exp = (intdiv(time() + TTL, TTL) + 1) * TTL;
  $base = strtok($_SERVER['REQUEST_URI'], '?');
  $items = [];
  // Mes partages, par chemin → personnes
  $mine = [];
  foreach (shares_all() as $sid => $sh) if (($sh['owner'] ?? '') === $uid) $mine[$sh['path']] = ['id' => $sid, 'with' => $sh['with'] ?? []];
  foreach ($doc->children('DAV:')->response as $r) {
    $it = item_from($r, $userRoot);
    if (!$it || $it['path'] === $path) continue;
    if ($me !== null && $it['owner'] !== '' && $it['owner'] !== $me) continue; // partagé par quelqu'un d'autre
    if (!$it['dir']) {
      $isImg = str_starts_with($it['type'], 'image/');
      $isVid = str_starts_with($it['type'], 'video/');
      if (!$isImg && !$isVid) continue;
      if ($it['preview'] && $it['id']) {
        foreach (['thumb' => 256, 'full' => 2048] as $k => $x) {
          $it[$k] = "$base?a=thumb&id={$it['id']}&x=$x&e=$exp&s=" . nc_sign("t|{$it['id']}|$x", $exp);
        }
      }
      $it['file'] = "$base?a=file&p=" . rawurlencode($it['path']) . "&e=$exp&s=" . nc_sign("f|{$it['path']}", $exp);
    }
    unset($it['preview'], $it['owner']);
    if (isset($mine[$it['path']])) $it['share'] = $mine[$it['path']];
    $items[] = $it;
  }
  // Dates de prise de vue manquantes : cache, sinon lecture du début des JPEG (au plus ~6 s par appel, la suite au prochain)
  $cache = is_file(taken_file()) ? (json_decode((string) file_get_contents(taken_file()), true) ?: []) : [];
  $changed = false;
  $t0 = microtime(true);
  foreach ($items as &$it) {
    if ($it['dir'] || $it['taken'] || !$it['id']) continue;
    $key = $it['id'] . ':' . $it['mtime'];
    if (array_key_exists($key, $cache)) { $it['taken'] = $cache[$key] ?: null; continue; }
    if ($it['type'] !== 'image/jpeg' || microtime(true) - $t0 > 6) continue;
    [$code, $head] = nc_request($c, 'GET', dav_url($c, $it['path']), ['Range: bytes=0-131071']);
    if ($code !== 206 && $code !== 200) continue;
    $it['taken'] = exif_taken(substr($head, 0, 131072));
    $cache[$key] = $it['taken'] ?? '';
    $changed = true;
  }
  unset($it);
  if ($changed) { @file_put_contents(taken_file(), json_encode($cache), LOCK_EX); @chmod(taken_file(), 0600); }
  out(200, ['path' => $path, 'root' => $root, 'items' => $items, 'exp' => $exp, 'admin' => $admin]);
}

if ($a === 'upload' && $method === 'POST') {
  [$c, , , $root] = user_ctx();
  $dir = clean_path((string) ($_GET['path'] ?? $root));
  if (!in_root($dir, $root)) out(403, ['error' => 'path']);
  nc_mkdirs($c, $dir);
  $name = preg_replace('#[/\\\\\x00-\x1f]#', '_', trim((string) ($_GET['name'] ?? '')));
  if ($name === '' || $name === '.' || $name === '..') $name = 'photo-' . date('Ymd-His') . '.jpg';
  $len = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
  if ($len <= 0 || $len > MAX_UPLOAD) out(413, ['error' => 'size']);
  // Ne jamais écraser : « photo.jpg » existe → « photo (2).jpg »
  $target = clean_path("$dir/$name");
  for ($i = 2; $i < 100; $i++) {
    [$code] = nc_request($c, 'HEAD', dav_url($c, $target));
    if ($code === 404) break;
    $info = pathinfo($name);
    $target = clean_path("$dir/" . $info['filename'] . " ($i)" . (isset($info['extension']) ? '.' . $info['extension'] : ''));
  }
  $in = fopen('php://input', 'rb');
  $type = $_SERVER['CONTENT_TYPE'] ?? 'application/octet-stream';
  // X-OC-MTime : le fichier garde la date de prise de vue envoyée par l'app (tri et filtres par date)
  $mt = (int) ($_GET['mtime'] ?? 0);
  $hdr = ["Content-Type: $type"];
  if ($mt >= 946684800 && $mt <= time() + 86400) $hdr[] = "X-OC-MTime: $mt";
  [$code, , $err] = nc_request($c, 'PUT', dav_url($c, $target), $hdr, $in);
  if ($code !== 201 && $code !== 204) out(502, ['error' => 'nextcloud', 'detail' => $err ?: "HTTP $code"]);
  out(200, ['path' => $target]);
}

if ($a === 'quota' && $method === 'GET') {
  [$c, , $admin, $root] = user_ctx();
  // Propriétaire : tout le compte Nextcloud. Autres comptes : la taille de leur dossier, et la place libre du Nextcloud.
  $q = function (string $path) use ($c): ?\SimpleXMLElement {
    [$code, $xml] = nc_request($c, 'PROPFIND', dav_url($c, $path), ['Depth: 0', 'Content-Type: application/xml'],
      '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:quota-used-bytes/><d:quota-available-bytes/></d:prop></d:propfind>');
    $doc = $code === 207 ? @simplexml_load_string($xml) : false;
    return $doc === false ? null : $doc->children('DAV:')->response->propstat->children('DAV:')->prop;
  };
  $all = $q('/');
  if (!$all) out(502, ['error' => 'nextcloud']);
  $size = fn(?\SimpleXMLElement $p): float => $p ? max(0, (float) $p->{'quota-used-bytes'}) : 0;
  $total = $size($all);
  $accounts = $size($q(USERS_ROOT)); // dossiers des autres comptes
  if ($admin) {
    // Propriétaire : tout ce qui n'est pas dans les dossiers des autres comptes est à lui
    $mine = max(0, $total - $accounts);
    $others = $accounts;
  } else {
    $mine = $size($q($root));
    $others = max(0, $total - $mine);
  }
  $av = (string) $all->{'quota-available-bytes'};
  out(200, ['mine' => $mine, 'others' => $others, 'used' => $total, 'available' => $av === '' ? -3 : (float) $av]);
}

if ($a === 'delete' && $method === 'POST') {
  [$c, $uid, $admin, $root] = user_ctx();
  $path = clean_path((string) (json_body()['path'] ?? ''));
  if (!in_root($path, $root) || $path === $root) out(403, ['error' => 'path']);
  // Seulement un fichier (pas un dossier) dont on est propriétaire
  [$code, $xml] = nc_request($c, 'PROPFIND', dav_url($c, $path), ['Depth: 0', 'Content-Type: application/xml'], PROPS);
  if ($code === 404) out(404, ['error' => 'not_found']);
  $doc = $code === 207 ? @simplexml_load_string($xml) : false;
  $it = $doc !== false ? item_from($doc->children('DAV:')->response, '/remote.php/dav/files/' . $c['user']) : null;
  $me = $admin ? nc_uid($c) : null;
  if (!$it || $it['dir'] || ($me !== null && $it['owner'] !== '' && $it['owner'] !== $me)) out(403, ['error' => 'not_allowed']);
  [$code] = nc_request($c, 'DELETE', dav_url($c, $path));
  if ($code !== 204) out(502, ['error' => 'nextcloud', 'detail' => "HTTP $code"]);
  shares_update(function (&$all) use ($uid, $path) { foreach ($all as $k => $sh) if ($sh['owner'] === $uid && $sh['path'] === $path) unset($all[$k]); });
  out(200, ['ok' => true]);
}

// Partager une de mes photos avec d'autres comptes ({ path, with: [ids] } ; with vide = arrêter de partager)
if ($a === 'share' && $method === 'POST') {
  [$c, $uid, $admin, $root] = user_ctx();
  $b = json_body();
  $path = clean_path((string) ($b['path'] ?? ''));
  if (!in_root($path, $root) || $path === $root) out(403, ['error' => 'path']);
  $with = array_values(array_unique(array_filter(array_map('strtolower', array_map('strval', (array) ($b['with'] ?? []))),
    fn($x) => preg_match('/^' . UUID . '$/', $x) && $x !== $uid)));
  [$code, $xml] = nc_request($c, 'PROPFIND', dav_url($c, $path), ['Depth: 0', 'Content-Type: application/xml'], PROPS);
  $doc = $code === 207 ? @simplexml_load_string($xml) : false;
  $it = $doc !== false ? item_from($doc->children('DAV:')->response, '/remote.php/dav/files/' . $c['user']) : null;
  $me = $admin ? nc_uid($c) : null;
  if (!$it || $it['dir'] || ($me !== null && $it['owner'] !== '' && $it['owner'] !== $me)) out(403, ['error' => 'not_allowed']);
  $id = shares_update(function (&$all) use ($uid, $path, $with, $it) {
    foreach ($all as $k => $sh) if ($sh['owner'] === $uid && $sh['path'] === $path) unset($all[$k]);
    if (!$with) return null;
    $id = bin2hex(random_bytes(8));
    $all[$id] = ['owner' => $uid, 'path' => $path, 'name' => $it['name'], 'type' => $it['type'], 'fileid' => $it['id'], 'mtime' => $it['mtime'], 'with' => $with, 'at' => time()];
    return $id;
  });
  out(200, ['share' => $id ? ['id' => $id, 'with' => $with] : null]);
}

// Photos que d'autres comptes ont partagées avec moi
if ($a === 'shared' && $method === 'GET') {
  [$c, $uid] = user_ctx();
  $exp = (intdiv(time() + TTL, TTL) + 1) * TTL;
  $base = strtok($_SERVER['REQUEST_URI'], '?');
  $items = [];
  foreach (shares_all() as $sid => $sh) {
    if (!in_array($uid, $sh['with'] ?? [], true)) continue;
    $it = ['id' => $sid, 'name' => $sh['name'], 'path' => $sh['path'], 'type' => $sh['type'], 'mtime' => $sh['mtime'] ?? 0, 'from' => $sh['owner']];
    if (!empty($sh['fileid'])) foreach (['thumb' => 256, 'full' => 2048] as $k => $x) $it[$k] = "$base?a=thumb&id={$sh['fileid']}&x=$x&e=$exp&s=" . nc_sign("t|{$sh['fileid']}|$x", $exp);
    $it['file'] = "$base?a=file&p=" . rawurlencode($sh['path']) . "&e=$exp&s=" . nc_sign("f|{$sh['path']}", $exp);
    $items[] = $it;
  }
  out(200, ['items' => $items]);
}

// La personne qui reçoit un partage peut le retirer pour elle seule : la photo reste chez son propriétaire
if ($a === 'unshare' && $method === 'POST') {
  [, $uid] = user_ctx();
  $id = (string) (json_body()['id'] ?? '');
  $ok = shares_update(function (&$all) use ($uid, $id) {
    if (!isset($all[$id]) || !in_array($uid, $all[$id]['with'] ?? [], true)) return false;
    $all[$id]['with'] = array_values(array_diff($all[$id]['with'], [$uid]));
    if (!$all[$id]['with']) unset($all[$id]);
    return true;
  });
  if (!$ok) out(404, ['error' => 'not_found']);
  out(200, ['ok' => true]);
}

out(404, ['error' => 'action']);
