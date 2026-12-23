<?php
// Données du guide « Lancer une game » (apps/tools, /goals/:id/guide) : TFT.
// Source : serveur MCP public d'OP.GG (https://github.com/opgginc/opgg-mcp), fait pour être lu par des outils.
// Réponses gardées quelques heures dans ~/haderos-photos/guide : OP.GG n'est appelé que quelques fois par jour,
// et la dernière version connue est servie (stale = true) si OP.GG ne répond pas.
//   ?action=tft                              compos du moment, optimisations, recettes d'objets
//   ?action=tft-item&id=DA_InfinityEdge      champions qui portent le mieux un objet
declare(strict_types=1);

require_once __DIR__ . '/_common.php';

const MCP = 'https://mcp-api.op.gg/mcp';
const HOUR = 3600;

// Plusieurs outils en parallèle : [clé => [outil, arguments]] → [clé => texte], null pour un appel raté
function mcp(array $calls): array {
  $multi = curl_multi_init();
  $handles = [];
  foreach ($calls as $key => [$tool, $args]) {
    $ch = curl_init(MCP);
    curl_setopt_array($ch, [
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_CONNECTTIMEOUT => 8,
      CURLOPT_TIMEOUT => 25,
      CURLOPT_ENCODING => '',
      CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json, text/event-stream'],
      CURLOPT_POSTFIELDS => json_encode(['jsonrpc' => '2.0', 'id' => 1, 'method' => 'tools/call', 'params' => ['name' => $tool, 'arguments' => (object) $args]]),
    ]);
    curl_multi_add_handle($multi, $ch);
    $handles[$key] = $ch;
  }
  do {
    $status = curl_multi_exec($multi, $running);
    if ($running) curl_multi_select($multi, 1.0);
  } while ($running && $status === CURLM_OK);
  $res = [];
  foreach ($handles as $key => $ch) {
    $body = (string) curl_multi_getcontent($ch);
    $ok = curl_getinfo($ch, CURLINFO_HTTP_CODE) === 200;
    // Réponse JSON, ou flux SSE (« data: {…} »)
    if ($ok && preg_match('/^data:\s*(\{.*)$/m', $body, $m)) $body = $m[1];
    $r = $ok ? (json_decode($body, true)['result'] ?? null) : null;
    $res[$key] = $r && empty($r['isError']) ? ($r['content'][0]['text'] ?? null) : null;
    curl_multi_remove_handle($multi, $ch);
    curl_close($ch);
  }
  curl_multi_close($multi);
  return $res;
}

// Texte JSON d'un outil → tableau, ou null si l'appel a échoué
function rows(?string $text): ?array {
  $d = $text === null ? null : json_decode($text, true);
  return is_array($d) ? $d : null;
}

function pick(array $row, array $keys): array {
  return array_intersect_key($row, array_flip($keys));
}

function load_tft(): ?array {
  $r = mcp([
    'decks' => ['tft_list_meta_decks', ['lang' => 'fr_FR']],
    'augments' => ['tft_list_augments', ['lang' => 'fr_FR']],
    'items' => ['tft_list_item_combinations', ['lang' => 'fr_FR']],
    // Noms anglais : la recherche marche dans les deux langues (demande utilisateur 2026-12-23)
    'augmentsEn' => ['tft_list_augments', ['lang' => 'en_US']],
    'itemsEn' => ['tft_list_item_combinations', ['lang' => 'en_US']],
  ]);
  $decks = rows($r['decks']); $augments = rows($r['augments']); $items = rows($r['items']);
  if (empty($decks['data']) || empty($items['data']) || empty($augments['rows'])) return null;
  $augmentsEn = rows($r['augmentsEn']); $itemsEn = rows($r['itemsEn']);
  if (empty($augmentsEn['rows']) || empty($itemsEn['data'])) return null;
  $col = array_flip($augments['headers']);
  $colEn = array_flip($augmentsEn['headers']);
  $augmentEn = array_column($augmentsEn['rows'], $colEn['name'], $colEn['apiName']);
  $itemEn = array_column($itemsEn['data'], 'name', 'apiName');
  return [
    'set' => $items['set'] ?? null,
    'meta' => $decks['metadata'] ?? null,
    'decks' => array_map(fn($d) => [
      'id' => $d['id'],
      'name' => $d['name']['fr_FR'] ?? (reset($d['name']) ?: ''),
      'tier' => $d['stat']['opTier'] ?? null,
      'stat' => $d['stat']['label'] ?? [],
      'units' => $d['units'],
      'traits' => $d['traits'],
    ], $decks['data']),
    'augments' => array_map(fn($a) => [
      'id' => $a[$col['apiName']], 'name' => $a[$col['name']], 'en' => $augmentEn[$a[$col['apiName']]] ?? null,
      'desc' => $a[$col['desc']], 'tier' => $a[$col['tier']],
    ], $augments['rows']),
    'items' => array_values(array_map(
      fn($i) => pick($i, ['apiName', 'name', 'category', 'desc', 'composition']) + ['en' => $itemEn[$i['apiName']] ?? null],
      array_filter($items['data'], fn($i) => in_array($i['category'] ?? '', ['component', 'core', 'emblem', 'radiant', 'artifact', 'support'], true) || !empty($i['composition']))
    )),
  ];
}

function load_tft_item(string $id): ?array {
  $list = rows(mcp(['x' => ['tft_list_champions_for_item', ['item_id' => $id]]])['x']);
  if ($list === null) return null;
  return array_map(fn($c) => pick($c, ['characterId', 'totalCount', 'top4Rate', 'avgPlacement']), $list['data'] ?? $list);
}

function cached(string $key, int $ttl, callable $load): void {
  $dir = photos_root() . '/guide';
  if (!is_dir($dir)) @mkdir($dir, 0700, true);
  $file = "$dir/$key.json";
  $old = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;
  if ($old && time() - $old['at'] < $ttl) out(200, $old + ['stale' => false]);
  $data = $load();
  if ($data === null) {
    if ($old) out(200, $old + ['stale' => true]);
    out(502, ['error' => 'source']);
  }
  $new = ['at' => time(), 'data' => $data];
  $tmp = "$file." . bin2hex(random_bytes(4));
  if (@file_put_contents($tmp, json_encode($new)) !== false) @rename($tmp, $file);
  out(200, $new + ['stale' => false]);
}

auth(); // réservé aux comptes Haderos
set_time_limit(90);

function param(string $name, string $regex): string {
  $v = (string) ($_GET[$name] ?? '');
  if (!preg_match($regex, $v)) out(400, ['error' => $name]);
  return $v;
}

switch ($_GET['action'] ?? '') {
  // Changer le nom du cache quand le contenu gardé change (v2 : artefacts, radiants, emblèmes)
  case 'tft': cached('tft-v2', 3 * HOUR, 'load_tft'); break;
  case 'tft-item':
    $id = param('id', '/^\w{3,60}$/D');
    cached("tft-item-$id", 12 * HOUR, fn() => load_tft_item($id));
    break;
  default: out(400, ['error' => 'action']);
}
