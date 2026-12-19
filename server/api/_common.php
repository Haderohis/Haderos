<?php
// Fonctions partagées par les API PHP (photos.php, nextcloud.php). Pas appelable directement (.htaccess).
declare(strict_types=1);

require_once __DIR__ . '/config.php'; // SUPABASE_URL, SUPABASE_ANON_KEY (généré au déploiement)

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

// Dossier privé hors de public_html (~/haderos-photos) : photos, clé de signature
function photos_root(): string {
  $env = getenv('HADEROS_PHOTOS_DIR');
  return rtrim($env ?: dirname(rtrim($_SERVER['DOCUMENT_ROOT'], '/')) . '/haderos-photos', '/');
}

function out(int $code, $data): void {
  http_response_code($code);
  header('Content-Type: application/json; charset=utf-8');
  header('Cache-Control: no-store');
  echo json_encode($data);
  exit;
}

function secret(): string {
  $root = photos_root();
  if (!is_dir($root) && !@mkdir($root, 0700, true) && !is_dir($root)) out(500, ['error' => 'storage']);
  $file = "$root/.secret";
  if (!is_file($file)) {
    $tmp = "$file." . bin2hex(random_bytes(4));
    file_put_contents($tmp, bin2hex(random_bytes(32)));
    chmod($tmp, 0600);
    if (!is_file($file)) rename($tmp, $file); else unlink($tmp);
  }
  return trim((string) file_get_contents($file));
}

function supabase_get(string $path, string $jwt): ?array {
  $ch = curl_init(rtrim(SUPABASE_URL, '/') . $path);
  curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 10,
    CURLOPT_HTTPHEADER => ['apikey: ' . SUPABASE_ANON_KEY, 'Authorization: Bearer ' . $jwt, 'Accept: application/json'],
  ]);
  $body = curl_exec($ch);
  $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
  curl_close($ch);
  if ($body === false || $code < 200 || $code >= 300) return null;
  $data = json_decode((string) $body, true);
  return is_array($data) ? $data : null;
}

// Jeton de session Supabase → id de l'utilisateur (ou 401)
function auth(): array {
  $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
  if (!$h && function_exists('getallheaders')) {
    foreach (getallheaders() as $k => $v) if (strtolower($k) === 'authorization') $h = $v;
  }
  if (!preg_match('/^Bearer\s+(\S+)$/i', $h, $m)) out(401, ['error' => 'auth']);
  $user = supabase_get('/auth/v1/user', $m[1]);
  $uid = strtolower((string) ($user['id'] ?? ''));
  if (!preg_match('/^' . UUID . '$/', $uid)) out(401, ['error' => 'auth']);
  return [$uid, $m[1], (string) ($user['email'] ?? '')];
}

function json_body(): array {
  $d = json_decode((string) file_get_contents('php://input'), true);
  return is_array($d) ? $d : [];
}
