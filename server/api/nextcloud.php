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
//   GET  quota                           → { used, available } (octets ; available < 0 = illimité)
//   POST delete { path }                  → supprime (corbeille Nextcloud) un fichier de Photos-site dont on est propriétaire

require __DIR__ . '/_nextcloud.php';

const TTL = 3600;
// L'onglet ne montre QUE ce dossier (et ses sous-dossiers), et seulement les fichiers dont l'utilisateur est propriétaire
// (pas ceux qu'on lui a partagés). Demande utilisateur 2026-12-19.
const ROOT = '/Photos-site'; // nom exact du dossier dans le Nextcloud de l'utilisateur (avec la majuscule)

function in_root(string $p): bool { return $p === ROOT || str_starts_with($p, ROOT . '/'); }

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
  . '<d:getlastmodified/><d:getcontenttype/><d:getcontentlength/><d:resourcetype/><oc:fileid/><oc:owner-id/><nc:has-preview/></d:prop></d:propfind>';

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
    if (!in_root($p) || !hash_equals(nc_sign("f|$p", $e), $s)) { http_response_code(403); exit; }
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
  $c = owner_conf();
  $path = clean_path((string) ($_GET['path'] ?? ROOT));
  if (!in_root($path)) $path = ROOT;
  $me = nc_uid($c);
  [$code, $xml] = nc_request($c, 'PROPFIND', dav_url($c, $path), ['Depth: 1', 'Content-Type: application/xml'], PROPS);
  if ($code === 404) out(404, ['error' => $path === ROOT ? 'no_root' : 'not_found', 'root' => ROOT]);
  if ($code === 401) out(502, ['error' => 'login']);
  if ($code !== 207) out(502, ['error' => 'nextcloud', 'detail' => "HTTP $code"]);
  $doc = @simplexml_load_string($xml);
  if ($doc === false) out(502, ['error' => 'nextcloud']);
  $userRoot = '/remote.php/dav/files/' . $c['user'];
  $exp = (intdiv(time() + TTL, TTL) + 1) * TTL;
  $base = strtok($_SERVER['REQUEST_URI'], '?');
  $items = [];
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
    $items[] = $it;
  }
  out(200, ['path' => $path, 'root' => ROOT, 'items' => $items, 'exp' => $exp]);
}

if ($a === 'upload' && $method === 'POST') {
  $c = owner_conf();
  $dir = clean_path((string) ($_GET['path'] ?? ROOT));
  if (!in_root($dir)) out(403, ['error' => 'path']);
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
  [$code, , $err] = nc_request($c, 'PUT', dav_url($c, $target), ["Content-Type: $type"], $in);
  if ($code !== 201 && $code !== 204) out(502, ['error' => 'nextcloud', 'detail' => $err ?: "HTTP $code"]);
  out(200, ['path' => $target]);
}

if ($a === 'quota' && $method === 'GET') {
  $c = owner_conf();
  [$code, $xml] = nc_request($c, 'PROPFIND', dav_url($c, '/'), ['Depth: 0', 'Content-Type: application/xml'],
    '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:quota-used-bytes/><d:quota-available-bytes/></d:prop></d:propfind>');
  $doc = $code === 207 ? @simplexml_load_string($xml) : false;
  if ($doc === false) out(502, ['error' => 'nextcloud']);
  $prop = $doc->children('DAV:')->response->propstat->children('DAV:')->prop;
  $av = (string) $prop->{'quota-available-bytes'};
  out(200, ['used' => (float) $prop->{'quota-used-bytes'}, 'available' => $av === '' ? -3 : (float) $av]);
}

if ($a === 'delete' && $method === 'POST') {
  $c = owner_conf();
  $path = clean_path((string) (json_body()['path'] ?? ''));
  if (!in_root($path) || $path === ROOT) out(403, ['error' => 'path']);
  // Seulement un fichier (pas un dossier) dont on est propriétaire
  [$code, $xml] = nc_request($c, 'PROPFIND', dav_url($c, $path), ['Depth: 0', 'Content-Type: application/xml'], PROPS);
  if ($code === 404) out(404, ['error' => 'not_found']);
  $doc = $code === 207 ? @simplexml_load_string($xml) : false;
  $it = $doc !== false ? item_from($doc->children('DAV:')->response, '/remote.php/dav/files/' . $c['user']) : null;
  $me = nc_uid($c);
  if (!$it || $it['dir'] || ($me !== null && $it['owner'] !== '' && $it['owner'] !== $me)) out(403, ['error' => 'not_allowed']);
  [$code] = nc_request($c, 'DELETE', dav_url($c, $path));
  if ($code !== 204) out(502, ['error' => 'nextcloud', 'detail' => "HTTP $code"]);
  out(200, ['ok' => true]);
}

out(404, ['error' => 'action']);
