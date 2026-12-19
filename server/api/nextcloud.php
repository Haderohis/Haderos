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
//   GET  list   &path=/Photos            → { path, items: [{ name, path, dir, type, size, mtime, thumb?, full?, file? }] }
//   GET  thumb  &id=&x=&e=&s=            → miniature JPEG (lien signé)
//   GET  file   &p=&e=&s=                → fichier d'origine (lien signé)
//   POST upload &path=&name=  corps = fichier → { item }

require __DIR__ . '/_common.php';

const TTL = 3600;
const MAX_UPLOAD = 512 * 1024 * 1024;

function nc_file(): string { return photos_root() . '/nextcloud.json'; }

function nc_conf(): ?array {
  if (!is_file(nc_file())) return null;
  $c = json_decode((string) file_get_contents(nc_file()), true);
  return is_array($c) && !empty($c['url']) ? $c : null;
}

function nc_sign(string $what, int $exp): string { return hash_hmac('sha256', "nc|$what|$exp", secret()); }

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
      $opts[CURLOPT_INFILESIZE] = (int) ($_SERVER['CONTENT_LENGTH'] ?? -1);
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

function owner_conf(): array {
  [$uid] = auth();
  $c = nc_conf();
  if (!$c) out(409, ['error' => 'not_configured']);
  if (($c['owner'] ?? '') !== $uid) out(403, ['error' => 'not_owner']);
  return $c;
}

const PROPS = '<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns" xmlns:nc="http://nextcloud.org/ns"><d:prop>'
  . '<d:getlastmodified/><d:getcontenttype/><d:getcontentlength/><d:resourcetype/><oc:fileid/><nc:has-preview/></d:prop></d:propfind>';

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
    if (!hash_equals(nc_sign("f|$p", $e), $s)) { http_response_code(403); exit; }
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
  $path = clean_path((string) ($_GET['path'] ?? '/'));
  [$code, $xml] = nc_request($c, 'PROPFIND', dav_url($c, $path), ['Depth: 1', 'Content-Type: application/xml'], PROPS);
  if ($code === 404) out(404, ['error' => 'not_found']);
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
    unset($it['preview']);
    $items[] = $it;
  }
  out(200, ['path' => $path, 'items' => $items, 'exp' => $exp]);
}

if ($a === 'upload' && $method === 'POST') {
  $c = owner_conf();
  $dir = clean_path((string) ($_GET['path'] ?? '/'));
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

out(404, ['error' => 'action']);
