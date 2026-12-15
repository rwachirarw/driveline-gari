<?php
declare(strict_types=1);

/* Sales, customers and payments (Figma, Dec 2026): reference numbers, the customer register and
   the documents kept with a sale, a payment or a customer. */

const HEARD_FROM = ['Walk-in', 'Referral', 'Facebook', 'Instagram', 'TikTok', 'WhatsApp', 'Radio', 'Returning customer', 'Other'];
const SETTINGS_GROUPS = ['profile', 'sales_rules', 'templates', 'alerts', 'lists'];
const KIN_RELATIONS = ['Spouse', 'Parent', 'Sibling', 'Child', 'Relative', 'Friend', 'Colleague', 'Other'];

/** SAL-2026-00019: year of the sale, then its number. */
function sale_ref(int $id, ?string $date = null): string
{
  $y = $date ? substr($date, 0, 4) : date('Y');
  return "SAL-$y-" . str_pad((string) $id, 5, '0', STR_PAD_LEFT);
}
function receipt_ref(int $id): string
{
  return 'RCP-' . str_pad((string) $id, 4, '0', STR_PAD_LEFT);
}
function customer_ref(int $id): string
{
  return 'CUS-' . str_pad((string) $id, 5, '0', STR_PAD_LEFT);
}
function docs_dir(): string
{
  return APP_DIR . '/storage/documents';
}

/** Saves an uploaded PDF, JPG or PNG under storage/documents and returns [file, name, size]. */
function store_doc(string $field, string $prefix, int $maxMb = 10): array
{
  $f = $_FILES[$field] ?? null;
  if (!$f || $f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) {
    fail('Choose the file to upload.');
  }
  if ($f['size'] > $maxMb * 1024 * 1024) {
    fail("The file is over $maxMb MB.");
  }
  $bin = file_get_contents($f['tmp_name']);
  $dir = docs_dir();
  if (!is_dir($dir) && !mkdir($dir, 0750, true) && !is_dir($dir)) {
    fail('Could not create the documents folder on the server.');
  }
  $name = $prefix . '-' . bin2hex(random_bytes(8));
  if (str_starts_with($bin, '%PDF-')) {
    $name .= '.pdf';
    if (!move_uploaded_file($f['tmp_name'], "$dir/$name")) {
      fail('Could not save the file.');
    }
  } else {
    $info = @getimagesizefromstring($bin);
    if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG], true)) {
      fail('The file must be a PDF, JPG or PNG.');
    }
    $img = @imagecreatefromstring($bin);
    if (!$img) {
      fail('That image could not be read.');
    }
    $name .= '.jpg';
    resize_save($img, 2200, "$dir/$name", 85);
    imagedestroy($img);
  }
  return [$name, mb_substr(basename((string) $f['name']), 0, 150), (int) filesize("$dir/$name")];
}
function drop_doc(?string $file): void
{
  if ($file && is_file(docs_dir() . '/' . basename($file))) {
    @unlink(docs_dir() . '/' . basename($file));
  }
}
/** Sends a stored document to the browser (inline, or as a download). */
function send_doc(?string $file, string $downloadName, bool $download): void
{
  $p = docs_dir() . '/' . basename((string) $file);
  if (!$file || !is_file($p)) {
    fail('That document is not on file.', 404);
  }
  $pdf = str_ends_with($p, '.pdf');
  header('Content-Type: ' . ($pdf ? 'application/pdf' : 'image/jpeg'));
  header(
    'Content-Disposition: ' . ($download ? 'attachment' : 'inline') . '; filename="' .
      preg_replace('/[^A-Za-z0-9_.-]/', '', $downloadName) . ($pdf ? '.pdf' : '.jpg') . '"',
  );
  header('Content-Length: ' . filesize($p));
  header('Cache-Control: private, no-store');
  readfile($p);
  exit();
}

/** The customer fields from a form (Add Customer, or the buyer on New Sale). */
function customer_input(array $in, string $pre = ''): array
{
  $g = fn(string $k, int $max = 120) => str_in($in, $pre . $k, $max);
  $d = [
    'name' => str_in($in, $pre . 'name', 120, true),
    'phone' => phone_ok(str_in($in, $pre . 'phone', 30, true), 'phone number'),
    'phone2' => phone_ok($g('phone2', 30), 'alternative phone number'),
    'id_no' => $g('id_no', 30),
    'kra' => ($k = $g('kra', 30)) ? strtoupper($k) : null,
    'email' => $g('email'),
    'address' => $g('address', 160),
    'town' => $g('town', 60),
    'county' => $g('county', 60),
    'postal' => $g('postal', 60),
    'occupation' => $g('occupation'),
    'company' => $g('company'),
    'kin_name' => $g('kin_name'),
    'kin_relation' => $g('kin_relation', 40),
    'kin_phone' => phone_ok($g('kin_phone', 30), 'next of kin phone number'),
    'heard_from' => $g('heard_from', 40),
    'salesperson_id' => int_in($in, $pre . 'salesperson_id', false),
    'contact_pref' => in_array($in[$pre . 'contact_pref'] ?? '', ['call', 'sms', 'whatsapp'], true) ? $in[$pre . 'contact_pref'] : null,
    'notes' => $g('notes', 1000),
  ];
  if ($d['email'] && !filter_var($d['email'], FILTER_VALIDATE_EMAIL)) {
    fail('Enter a valid email address.');
  }
  if ($d['kra'] && !preg_match('/^[AP]\d{9}[A-Z]$/', $d['kra'])) {
    fail('Enter a valid KRA PIN, e.g. A012345678K.');
  }
  return $d;
}
/** Another customer with this phone or national ID, if any. */
function customer_clash(array $d, ?int $self = null): ?string
{
  // phone numbers can be shared (a couple, a company line), so only ID and KRA PIN must be unique
  foreach (['id_no' => 'national ID', 'kra' => 'KRA PIN'] as $k => $l) {
    if (!$d[$k]) {
      continue;
    }
    $o = row("SELECT id, name FROM customers WHERE $k = ? AND deleted_at IS NULL AND id <> ? LIMIT 1", [$d[$k], $self ?? 0]);
    if ($o) {
      return "A customer with this $l is already registered: " . $o['name'] . ' (' . customer_ref((int) $o['id']) . ').';
    }
  }
  return null;
}
/** Finds or creates the customer for a sale and fills in any details the profile is missing. */
function customer_for_sale(array $in, array $u): int
{
  $id = int_in($in, 'customer_id', false);
  $d = [
    'name' => str_in($in, 'buyer_name', 120, true),
    'phone' => phone_ok(str_in($in, 'buyer_phone', 30, true), 'phone number for the buyer'),
    'id_no' => str_in($in, 'buyer_id_no', 30),
    'kra' => ($k = str_in($in, 'buyer_kra', 30)) ? strtoupper($k) : null,
    'email' => str_in($in, 'buyer_email', 120),
    'address' => str_in($in, 'buyer_address', 160),
    'postal' => str_in($in, 'buyer_postal', 60),
  ];
  $c = $id ? row('SELECT * FROM customers WHERE id = ? AND deleted_at IS NULL', [$id]) : null;
  // an existing customer: same National ID, else same phone and same name
  if (!$c && $d['id_no']) {
    $c = row('SELECT * FROM customers WHERE id_no = ? AND deleted_at IS NULL LIMIT 1', [$d['id_no']]);
  }
  if (!$c) {
    $c = row('SELECT * FROM customers WHERE phone = ? AND name = ? AND deleted_at IS NULL LIMIT 1', [$d['phone'], $d['name']]);
  }
  if ($c) {
    // the ID or KRA PIN typed for the buyer must not belong to a different customer
    if ($m = customer_clash($d, (int) $c['id'])) {
      fail($m);
    }
  } elseif ($m = customer_clash($d)) {
    fail($m);
  }
  if ($c) {
    $fill = [];
    foreach ($d as $k => $v) {
      if ($v !== null && $v !== '' && (string) $c[$k] !== (string) $v) {
        $fill[$k] = $v;
      }
    }
    if ($fill) {
      update('customers', $fill + ['updated_at' => date('Y-m-d H:i:s')], 'id = ?', [$c['id']]);
    }
    return (int) $c['id'];
  }
  return insert('customers', $d + ['salesperson_id' => int_in($in, 'agent_id', false) ?: $u['id'], 'created_by' => $u['id']]);
}
function customer_list(): array
{
  return array_map(function ($c) {
    foreach (['id', 'salesperson_id', 'created_by'] as $k) {
      $c[$k] = $c[$k] === null ? null : (int) $c[$k];
    }
    $c['ref'] = customer_ref($c['id']);
    foreach (['id_front', 'id_back', 'kra_file'] as $k) {
      $c[$k] = !empty($c[$k]);
    }
    unset($c['deleted_at']);
    return $c;
  }, rows('SELECT c.*, u.name AS by_name FROM customers c LEFT JOIN users u ON u.id = c.created_by WHERE c.deleted_at IS NULL ORDER BY c.id DESC'));
}

/** The settings groups the Settings pages save, decoded for the app. */
function settings_groups(): array
{
  $o = [];
  foreach (SETTINGS_GROUPS as $k) {
    $o[$k] = json_decode((string) setting('cfg_' . $k, ''), true) ?: null;
  }
  return $o;
}
