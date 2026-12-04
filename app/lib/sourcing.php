<?php
declare(strict_types=1);

/* Vehicle sourcing (BP-001): the record of how a car came to the yard: the vehicle, the seller,
   the owner, who bought it for the yard, the agreed terms and the signed agreement. A sourcing
   record becomes a car in the inventory once it has been approved. */

const VEHICLE_LOCATION = [
  'yard' => 'In yard',
  'offsite' => 'Offsite (with owner)',
];
const SOURCING_BUYER = [
  'owner' => 'Business owner',
  'staff' => 'Yard staff',
];
const SOURCING_STATUS = [
  'draft' => 'Draft',
  'pending' => 'Waiting for approval',
  'approved' => 'Approved',
  'rejected' => 'Not approved',
];
/** Text fields of a sourcing record: column => maximum length. */
const SOURCING_TEXT = [
  'make' => 40,
  'model' => 60,
  'color' => 30,
  'chassis' => 40,
  'engine_no' => 40,
  'logbook_no' => 40,
  'seller_name' => 120,
  'seller_id_no' => 40,
  'seller_kra' => 20,
  'seller_address' => 200,
  'owner_name' => 120,
  'owner_id_no' => 40,
  'owner_kra' => 20,
  'buyer_name' => 120,
  'buyer_id_no' => 40,
  'buyer_kra' => 20,
  'arrangement' => 500,
  'remarks' => 1000,
];

function sourcing_dir(): string
{
  return APP_DIR . '/storage/agreements';
}
/** SRC-2026-000146: year the record was created, then its number (Figma, 2 Dec 2026). */
function sourcing_ref(int $id, ?string $created = null): string
{
  $y = $created ? substr($created, 0, 4) : date('Y');
  return "SRC-$y-" . str_pad((string) $id, 6, '0', STR_PAD_LEFT);
}
const SOURCING_TRANSMISSIONS = ['automatic' => 'Automatic', 'manual' => 'Manual', 'cvt' => 'CVT'];
const SOURCING_VOID_REASONS = [
  'Entered by mistake',
  'Duplicate record',
  'Owner withdrew the car',
  'Deal cancelled',
  'Other',
];
/** When the balance is due: "within 30 days" in the payment arrangement, counted from the sourcing date. */
function sourcing_due(array $r): ?string
{
  if (empty($r['sourcing_date']) || !preg_match('/(\d{1,3})\s*days?/i', (string) ($r['arrangement'] ?? ''), $m)) {
    return null;
  }
  return date('Y-m-d', strtotime($r['sourcing_date'] . ' +' . (int) $m[1] . ' days'));
}
function sourcing_or_fail(int $id): array
{
  $r = row('SELECT * FROM sourcings WHERE id = ? AND deleted_at IS NULL', [$id]);
  if (!$r) {
    fail('Sourcing record not found.', 404);
  }
  return $r;
}
/** What is still missing before a record can be saved for approval (BP-001 step 9). */
function sourcing_missing(array $r): array
{
  $need = [
    'plate' => 'registration number',
    'make' => 'vehicle make',
    'model' => 'model',
    'chassis' => 'chassis number',
    'engine_no' => 'engine number',
    'logbook_no' => 'logbook number',
    'color' => 'colour',
    'year' => 'year of manufacture',
    'mileage' => 'mileage',
    'agreement_file' => 'signed agreement',
  ];
  if ($r['ownership'] === 'yard') {
    $need += [
      'seller_name' => "seller's full name",
      'seller_id_no' => "seller's national ID",
      'seller_phone' => "seller's phone number",
      'arrangement' => 'payment arrangement',
    ];
  } else {
    $need += [
      'owner_name' => "owner's full name",
      'owner_id_no' => "owner's national ID",
      'owner_phone' => "owner's phone number",
    ];
  }
  if ($r['ownership'] === 'yard' && $r['buyer_type']) {
    $need += [
      'buyer_name' => "buyer's full name",
      'buyer_id_no' => "buyer's national ID",
      'buyer_phone' => "buyer's phone number",
    ];
  }
  $miss = [];
  foreach ($need as $k => $label) {
    if (trim((string) ($r[$k] ?? '')) === '') {
      $miss[] = $label;
    }
  }
  if ($r['agreed_price'] === null || (float) $r['agreed_price'] <= 0) {
    $miss[] = 'agreed price';
  }
  if ($r['ownership'] === 'yard' && $r['deposit'] === null) {
    $miss[] = 'amount paid';
  }
  return $miss;
}
/** A message when the same vehicle is already in the yard or in another sourcing record. */
function sourcing_duplicate(array $r): ?string
{
  foreach (['plate' => 'Registration', 'chassis' => 'Chassis number', 'engine_no' => 'Engine number', 'logbook_no' => 'Logbook number'] as $col => $label) {
    $v = trim((string) ($r[$col] ?? ''));
    if ($v === '') {
      continue;
    }
    // compare without spaces or dashes and in capitals, so "KDA 118Q" and "kda118q" match
    $norm = fn($x) => "REPLACE(REPLACE(UPPER($x), ' ', ''), '-', '')";
    $key = strtoupper(str_replace([' ', '-'], '', $v));
    $c = $col === 'plate' || column_exists('cars', $col) ? row(
      'SELECT stock_no FROM cars WHERE ' . $norm($col) . " = ? AND deleted_at IS NULL AND status <> 'sold' AND id <> ?",
      [$key, (int) ($r['car_id'] ?? 0)],
    ) : null;
    if ($c) {
      return "$label $v is already in the vehicle register" .
        ($c['stock_no'] ? " ({$c['stock_no']})" : '') .
        '.';
    }
    $o = row(
      'SELECT id FROM sourcings WHERE ' . $norm($col) . " = ? AND deleted_at IS NULL AND status = 'pending' AND id <> ?",
      [$key, (int) ($r['id'] ?? 0)],
    );
    if ($o) {
      return "$label $v is already on sourcing record " . sourcing_ref((int) $o['id']) . '.';
    }
  }
  return null;
}
/** Approved: put the vehicle in the central register (the inventory) and link the two. */
function sourcing_to_inventory(array $r): int
{
  if ($r['car_id']) {
    return (int) $r['car_id'];
  }
  if ($msg = sourcing_duplicate($r)) {
    fail($msg);
  }
  $agreement = null;
  $from = sourcing_dir() . '/' . basename((string) $r['agreement_file']);
  if ($r['agreement_file'] && is_file($from)) {
    $agreement =
      'ag-s' .
      $r['id'] .
      '-' .
      bin2hex(random_bytes(8)) .
      (str_ends_with($from, '.pdf') ? '.pdf' : '.jpg');
    if (!@copy($from, sourcing_dir() . '/' . $agreement)) {
      $agreement = null;
    }
  }
  $id = insert('cars', [
    'plate' => $r['plate'],
    'make' => $r['make'],
    'model' => $r['model'],
    'year' => $r['year'],
    'color' => $r['color'],
    'chassis' => $r['chassis'],
    'engine_no' => $r['engine_no'],
    'logbook_no' => $r['logbook_no'],
    'body' => 'sedan',
    'source' => 'local',
    'status' => 'prep',
    'in_date' => $r['sourcing_date'] ?: today(),
    'ownership' => $r['ownership'] === 'yard' ? 'yard' : 'consignment',
    'location' => $r['location'],
    'buy_price' => $r['ownership'] === 'yard' ? $r['agreed_price'] : null,
    'mileage' => $r['mileage'] ?? null,
    'transmission' => $r['transmission'] ?? null,
    'seller_name' => $r['ownership'] === 'yard' ? $r['seller_name'] : $r['owner_name'],
    'seller_phone' => $r['ownership'] === 'yard' ? $r['seller_phone'] : $r['owner_phone'],
    'owner_id_no' => $r['owner_id_no'],
    'owner_name' => $r['owner_name'],
    'seller_amount' => $r['agreed_price'],
    'agreement_file' => $agreement,
    'sourcing_id' => $r['id'],
    'created_by' => $r['created_by'],
    'notes' => $r['remarks'],
  ]);
  update('cars', ['stock_no' => stock_no_for($id)], 'id = ?', [$id]);
  update('sourcings', ['car_id' => $id], 'id = ?', [$r['id']]);
  audit('car_add', 'car', $id, [
    'plate' => $r['plate'],
    'model' => $r['model'],
    'sourcing' => sourcing_ref((int) $r['id']),
  ]);
  return $id;
}
/** Sourcing records for the screen (managers and the owner only). */
function sourcing_list(): array
{
  $paid = [];
  foreach (
    rows(
      'SELECT car_id, SUM(amount) AS paid FROM car_payouts WHERE voided_at IS NULL AND approval = "approved" GROUP BY car_id',
    )
    as $p
  ) {
    $paid[(int) $p['car_id']] = (float) $p['paid'];
  }
  return array_map(function ($r) use ($paid) {
    foreach (['id', 'car_id', 'year', 'created_by', 'approved_by', 'agreement_size'] as $k) {
      $r[$k] = $r[$k] === null ? null : (int) $r[$k];
    }
    foreach (['agreed_price', 'deposit', 'commission'] as $k) {
      $r[$k] = $r[$k] === null ? null : (float) $r[$k];
    }
    $r['ref'] = sourcing_ref($r['id'], $r['created_at']);
    $r['agreement_file'] = !empty($r['agreement_file']);
    $r['mileage'] = $r['mileage'] === null ? null : (int) $r['mileage'];
    $later = $r['car_id'] ? $paid[$r['car_id']] ?? 0.0 : 0.0;
    /* Yard owned: the seller has been paid the amount paid at sourcing plus later payments.
       Third-party: the owner is paid only after the sale (payouts). */
    $r['paid'] = $r['ownership'] === 'yard' ? (float) $r['deposit'] + $later : $later;
    $r['payments'] = $later;
    $r['owed'] = $r['agreed_price'] === null ? null : max(0, $r['agreed_price'] - $r['paid']);
    $r['balance'] = $r['owed'];
    $r['due_date'] = $r['ownership'] === 'yard' && $r['owed'] > 0 ? sourcing_due($r) : null;
    $r['car_status'] = $r['car_status'] ?? null;
    unset($r['deleted_at']);
    return $r;
  }, rows(
    'SELECT s.*, u.name AS by_name, e.name AS edited_name, c.status AS car_status FROM sourcings s LEFT JOIN users u ON u.id = s.created_by
      LEFT JOIN users e ON e.id = s.updated_by LEFT JOIN cars c ON c.id = s.car_id AND c.deleted_at IS NULL WHERE s.deleted_at IS NULL ORDER BY s.id DESC',
  ));
}
