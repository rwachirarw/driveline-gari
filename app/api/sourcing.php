<?php
declare(strict_types=1);

/* Vehicle sourcing routes (BP-001). Same shape as routes.php: 'name' => [HTTP method, handler]. */

function sourcing_in(array $in): array
{
  $d = ['plate' => plate_in($in)];
  foreach (SOURCING_TEXT as $k => $max) {
    $d[$k] = str_in($in, $k, $max);
  }
  foreach (
    [
      'chassis',
      'engine_no',
      'logbook_no',
      'seller_id_no',
      'owner_id_no',
      'buyer_id_no',
      'seller_kra',
      'owner_kra',
      'buyer_kra',
    ]
    as $k
  ) {
    $d[$k] = $d[$k] === null ? null : strtoupper($d[$k]);
  }
  foreach (['seller_kra' => "seller's", 'owner_kra' => "owner's", 'buyer_kra' => "buyer's"] as $k => $who) {
    if ($d[$k] !== null) {
      $d[$k] = preg_replace('/\s+/', '', $d[$k]);
      if (!preg_match('/^[AP]\d{9}[A-Z]$/', $d[$k])) {
        fail("Check the $who KRA PIN. It looks like A012345678K.");
      }
    }
  }
  $year = int_in($in, 'year', false);
  if ($year !== null && ($year < 1950 || $year > (int) date('Y') + 1)) {
    fail('Check the year of manufacture.');
  }
  $d['year'] = $year;
  $mi = preg_replace('/[^\d]/', '', (string) ($in['mileage'] ?? ''));
  $d['mileage'] = $mi === '' ? null : (int) $mi;
  if ($d['mileage'] !== null && $d['mileage'] > 2000000) {
    fail('Check the mileage. It looks too high.');
  }
  $d['transmission'] = isset(SOURCING_TRANSMISSIONS[$in['transmission'] ?? '']) ? $in['transmission'] : null;
  $d['ownership'] = ($in['ownership'] ?? 'yard') === 'third' ? 'third' : 'yard';
  $d['location'] = isset(VEHICLE_LOCATION[$in['location'] ?? '']) ? $in['location'] : 'yard';
  $d['seller_phone'] = phone_ok(str_in($in, 'seller_phone', 30), "seller's phone number");
  $d['buyer_type'] = isset(SOURCING_BUYER[$in['buyer_type'] ?? '']) ? $in['buyer_type'] : null;
  $d['buyer_phone'] = phone_ok(str_in($in, 'buyer_phone', 30), "buyer's phone number");
  $d['owner_phone'] = phone_ok(str_in($in, 'owner_phone', 30), "owner's phone number");
  if ($d['ownership'] === 'yard') {
    $d['owner_name'] = $d['owner_id_no'] = $d['owner_kra'] = $d['owner_phone'] = null;
  }
  foreach (['agreed_price', 'deposit', 'commission'] as $k) {
    $d[$k] = isset($in[$k]) && $in[$k] !== '' ? money_in($in, $k) : null;
  }
  /* Third-party (Figma, 1 Dec 2026): the yard does not buy the car, so there is no seller, buyer,
     payment or commission; the owner is paid the agreed price after the car is sold. */
  if ($d['ownership'] === 'third') {
    $d['seller_name'] = $d['seller_id_no'] = $d['seller_kra'] = $d['seller_phone'] = $d['seller_address'] = null;
    $d['buyer_type'] = null;
    $d['deposit'] = 0.0;
    $d['commission'] = null;
    $d['arrangement'] = null;
  }
  if (!$d['buyer_type']) {
    $d['buyer_name'] = $d['buyer_id_no'] = $d['buyer_kra'] = $d['buyer_phone'] = null;
  }
  if ($d['agreed_price'] !== null && $d['deposit'] !== null && $d['deposit'] > $d['agreed_price']) {
    fail('The deposit cannot be more than the agreed price.');
  }
  $d['sourcing_date'] = date_in($in, 'sourcing_date', false) ?? today();
  return $d;
}
function sourcing_editable(array $r): void
{
  if (!in_array($r['status'], ['draft', 'rejected'], true)) {
    fail('This record has been saved for approval and can no longer be changed.', 409);
  }
}

return [
  /* ---------- vehicle sourcing ---------- */
  'sourcing.save' => [
    'POST',
    function ($in) {
      $u = require_user('manager');
      $id = int_in($in, 'id', false);
      $d = sourcing_in($in);
      if (!$d['plate'] && !$d['make'] && !$d['model'] && !$d['seller_name']) {
        fail('Enter at least the registration number before saving a draft.');
      }
      if ($id) {
        $r = sourcing_or_fail($id);
        sourcing_editable($r);
        update('sourcings', $d + ['updated_at' => date('Y-m-d H:i:s')], 'id = ?', [$id]);
      } else {
        $id = insert('sourcings', $d + ['status' => 'draft', 'created_by' => $u['id']]);
        audit('sourcing_draft', 'sourcing', $id, ['plate' => $d['plate']]);
      }
      return ['ok' => true, 'id' => $id, 'ref' => sourcing_ref($id)];
    },
  ],
  'sourcing.upload' => [
    'POST',
    function ($in) {
      require_user('manager');
      // a draft takes its first agreement here; a saved record can have its agreement replaced
      $r = sourcing_or_fail(int_in($in, 'id'));
      $f = $_FILES['file'] ?? null;
      if (!$f || $f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) {
        fail('Choose the signed agreement (scan or photo).');
      }
      if ($f['size'] > 10 * 1024 * 1024) {
        fail('The file is over 10 MB.');
      }
      $bin = file_get_contents($f['tmp_name']);
      $dir = sourcing_dir();
      if (!is_dir($dir) && !mkdir($dir, 0750, true) && !is_dir($dir)) {
        fail('Could not create the agreements folder on the server.');
      }
      $name = 'src' . $r['id'] . '-' . bin2hex(random_bytes(8));
      if (str_starts_with($bin, '%PDF-')) {
        $name .= '.pdf';
        if (!move_uploaded_file($f['tmp_name'], "$dir/$name")) {
          fail('Could not save the file.');
        }
      } else {
        $info = @getimagesizefromstring($bin);
        if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG], true)) {
          fail('The agreement must be a PDF, JPG or PNG.');
        }
        $img = @imagecreatefromstring($bin);
        if (!$img) {
          fail('That image could not be read.');
        }
        $name .= '.jpg';
        resize_save($img, 2200, "$dir/$name", 85);
        imagedestroy($img);
      }
      if ($r['agreement_file'] && is_file("$dir/" . basename($r['agreement_file']))) {
        @unlink("$dir/" . basename($r['agreement_file']));
      }
      update(
        'sourcings',
        [
          'agreement_file' => $name,
          'agreement_name' => mb_substr(basename((string) $f['name']), 0, 120),
          'agreement_size' => (int) filesize("$dir/$name"),
        ],
        'id = ?',
        [$r['id']],
      );
      // the linked car keeps its own copy of the agreement: refresh it
      if ($r['car_id']) {
        $c = row('SELECT agreement_file FROM cars WHERE id = ?', [$r['car_id']]);
        $copy = 'ag-s' . $r['id'] . '-' . bin2hex(random_bytes(8)) . (str_ends_with($name, '.pdf') ? '.pdf' : '.jpg');
        if (@copy("$dir/$name", "$dir/$copy")) {
          if ($c && $c['agreement_file'] && is_file("$dir/" . basename($c['agreement_file']))) {
            @unlink("$dir/" . basename($c['agreement_file']));
          }
          update('cars', ['agreement_file' => $copy], 'id = ?', [$r['car_id']]);
        }
      }
      audit('sourcing_agreement', 'sourcing', (int) $r['id'], ['replaced' => !empty($r['agreement_file'])]);
      return ['ok' => true];
    },
  ],
  /* The agreement generated from Add Sourced Vehicle (Figma, 15 Dec 2026). */
  'sourcing.agreement_gen' => [
    'POST',
    function ($in) {
      require_user('manager');
      $r = sourcing_or_fail(int_in($in, 'id'));
      update('sourcings', ['agreement_gen' => agreement_gen_in($in)], 'id = ?', [$r['id']]);
      audit('sourcing_agreement_gen', 'sourcing', (int) $r['id']);
      return ['ok' => true];
    },
  ],
  'sourcing.file' => [
    'GET',
    function ($in) {
      require_user('manager');
      $r = sourcing_or_fail(int_in($in, 'id'));
      $p = sourcing_dir() . '/' . basename((string) $r['agreement_file']);
      if (!$r['agreement_file'] || !is_file($p)) {
        fail('No agreement on file for this record.', 404);
      }
      $ext = str_ends_with($p, '.pdf') ? '.pdf' : '.jpg';
      header('Content-Type: ' . ($ext === '.pdf' ? 'application/pdf' : 'image/jpeg'));
      header(
        'Content-Disposition: ' .
          (!empty($in['download']) ? 'attachment' : 'inline') .
          '; filename="Sourcing_Agreement_' .
          preg_replace('/[^A-Za-z0-9]/', '', (string) $r['plate']) .
          $ext .
          '"',
      );
      header('Content-Length: ' . filesize($p));
      header('Cache-Control: private, no-store');
      readfile($p);
      exit();
    },
  ],
  'sourcing.submit' => [
    'POST',
    function ($in) {
      $u = require_user('manager');
      $r = sourcing_or_fail(int_in($in, 'id'));
      sourcing_editable($r);
      if ($miss = sourcing_missing($r)) {
        fail('Still needed: ' . implode(', ', $miss) . '.');
      }
      if ($msg = sourcing_duplicate($r)) {
        fail($msg, 409);
      }
      return tx(function () use ($r, $u) {
        $stamp = approval_for($u);
        update(
          'sourcings',
          [
            'status' => $stamp['approval'],
            'approved_by' => $stamp['approved_by'] ?? null,
            'approved_at' => $stamp['approved_at'] ?? null,
            'reject_reason' => null,
            'submitted_at' => date('Y-m-d H:i:s'),
          ],
          'id = ?',
          [$r['id']],
        );
        audit('sourcing_submit', 'sourcing', (int) $r['id'], [
          'plate' => $r['plate'],
          'agreed_price' => (float) $r['agreed_price'],
        ]);
        $carId = null;
        if ($stamp['approval'] === 'approved') {
          $carId = sourcing_to_inventory($r);
        }
        return [
          'ok' => true,
          'ref' => sourcing_ref((int) $r['id']),
          'status' => $stamp['approval'],
          'car_id' => $carId,
        ];
      });
    },
  ],
  /* Change a record that has already been saved (waiting for approval or approved). An approved
     record is linked to a car in the inventory, so the car's details change with it. */
  'sourcing.update' => [
    'POST',
    function ($in) {
      $u = require_user('manager');
      $r = sourcing_or_fail(int_in($in, 'id'));
      if (!in_array($r['status'], ['pending', 'approved'], true)) {
        fail('Open drafts in Add Sourced Vehicle to change them.', 409);
      }
      $d = sourcing_in($in);
      /* Amount paid comes from recorded payments once the record is saved (Figma: locked field). */
      $d['deposit'] = $r['ownership'] === $d['ownership'] ? (float) $r['deposit'] : $d['deposit'];
      $reason = str_in($in, 'reason', 300);
      $next = array_merge($r, $d);
      /* A new agreement is uploaded right after this call, so it counts as on file. */
      $newFile = !empty($in['new_file']);
      if ($newFile) {
        $next['agreement_file'] = $next['agreement_file'] ?: 'incoming';
      }
      if ($miss = sourcing_missing($next)) {
        fail('Still needed: ' . implode(', ', $miss) . '.');
      }
      if ($msg = sourcing_duplicate($next)) {
        fail($msg, 409);
      }
      $changed = [];
      foreach ($d as $k => $v) {
        if ((string) ($r[$k] ?? '') !== (string) ($v ?? '')) {
          $changed[$k] = ['from' => $r[$k], 'to' => $v];
        }
      }
      if (!$changed && !$newFile) {
        fail('Nothing has changed.');
      }
      $labels = [
        'plate' => 'Registration Number', 'make' => 'Make', 'model' => 'Model', 'color' => 'Colour',
        'chassis' => 'Chassis Number', 'engine_no' => 'Engine No.', 'logbook_no' => 'Log Book No.',
        'year' => 'Year of Manufacture', 'mileage' => 'Mileage', 'transmission' => 'Transmission',
        'location' => 'Vehicle Location', 'sourcing_date' => 'Sourcing Date', 'ownership' => 'Sourcing Type',
        'seller_name' => "Seller's Name", 'seller_id_no' => "Seller's National ID", 'seller_kra' => "Seller's KRA PIN",
        'seller_phone' => "Seller's Phone", 'buyer_type' => 'Buyer Type', 'buyer_name' => "Buyer's Name",
        'buyer_id_no' => "Buyer's National ID", 'buyer_kra' => "Buyer's KRA PIN", 'buyer_phone' => "Buyer's Phone",
        'owner_name' => "Owner's Name", 'owner_id_no' => "Owner's National ID", 'owner_kra' => "Owner's KRA PIN",
        'owner_phone' => "Owner's Phone", 'agreed_price' => 'Agreed Price', 'commission' => 'Commission',
        'arrangement' => 'Payment Arrangement',
      ];
      $show = [];
      foreach ($changed as $k => $x) {
        if (isset($labels[$k])) {
          $show[] = ['field' => $k, 'label' => $labels[$k], 'from' => $x['from'], 'to' => $x['to']];
        }
      }
      if (isset($changed['agreed_price']) && $d['ownership'] === 'yard') {
        $later = (float) val('SELECT COALESCE(SUM(amount),0) FROM car_payouts WHERE car_id = ? AND voided_at IS NULL AND approval = "approved"', [(int) $r['car_id']]);
        $show[] = [
          'field' => 'balance',
          'label' => 'Balance to Seller',
          'from' => max(0, (float) $r['agreed_price'] - (float) $r['deposit'] - $later),
          'to' => max(0, (float) $d['agreed_price'] - (float) $d['deposit'] - $later),
          'auto' => true,
        ];
      }
      if ($newFile) {
        $show[] = [
          'field' => 'agreement',
          'label' => 'Sourcing Agreement',
          'from' => $r['agreement_name'] ?: ($r['agreement_file'] ? 'Previous file' : 'None'),
          'to' => mb_substr((string) str_in($in, 'new_file', 120), 0, 120) ?: 'New file',
        ];
        $changed['agreement'] = ['from' => $r['agreement_name'], 'to' => 'new file'];
      }
      $changed['_reason'] = $reason;
      return tx(function () use ($r, $d, $u, $changed, $show, $reason) {
        update(
          'sourcings',
          $d + ['updated_at' => date('Y-m-d H:i:s'), 'updated_by' => $u['id']],
          'id = ?',
          [$r['id']],
        );
        if ($r['car_id']) {
          $car = [
            'plate' => $d['plate'],
            'make' => $d['make'],
            'model' => $d['model'],
            'color' => $d['color'],
            'chassis' => $d['chassis'],
            'engine_no' => $d['engine_no'],
            'logbook_no' => $d['logbook_no'],
            'location' => $d['location'],
            'ownership' => $d['ownership'] === 'yard' ? 'yard' : 'consignment',
            'seller_name' => $d['seller_name'],
            'seller_phone' => $d['seller_phone'],
            'owner_name' => $d['owner_name'],
            'owner_id_no' => $d['owner_id_no'],
            'seller_amount' => $d['agreed_price'],
          ];
          if ($d['year'] !== null) {
            $car['year'] = $d['year'];
          }
          if ($d['mileage'] !== null) {
            $car['mileage'] = $d['mileage'];
          }
          $car['transmission'] = $d['transmission'];
          if ($d['ownership'] === 'yard') {
            $car['buy_price'] = $d['agreed_price'];
          }
          update('cars', $car, 'id = ?', [$r['car_id']]);
        }
        audit('sourcing_edit', 'sourcing', (int) $r['id'], $changed);
        return [
          'ok' => true,
          'id' => (int) $r['id'],
          'ref' => sourcing_ref((int) $r['id'], $r['created_at']),
          'updated_at' => date('Y-m-d H:i:s'),
          'by' => $u['name'],
          'reason' => $reason,
          'changes' => $show,
        ];
      });
    },
  ],
  /* Void a saved record (Figma, 2 Dec 2026): it stays in the history but leaves lists, reports and,
     if not sold, the inventory. Not allowed once money has moved; reverse the payments first. */
  'sourcing.void' => [
    'POST',
    function ($in) {
      $u = require_user('manager');
      $r = sourcing_or_fail(int_in($in, 'id'));
      if ($r['status'] === 'void') {
        fail('This record is already voided.');
      }
      if (strtoupper(trim((string) ($in['confirm'] ?? ''))) !== 'VOID') {
        fail('Type VOID to confirm.');
      }
      $why = (string) ($in['reason'] ?? '');
      if (!in_array($why, SOURCING_VOID_REASONS, true)) {
        fail('Choose the reason.');
      }
      $c = $r['car_id'] ? row('SELECT * FROM cars WHERE id = ? AND deleted_at IS NULL', [$r['car_id']]) : null;
      if ($c && $c['status'] === 'sold') {
        fail('This car has been sold. A sold record cannot be voided.');
      }
      $pays = $r['car_id'] ? (int) val('SELECT COUNT(*) FROM car_payouts WHERE car_id = ? AND voided_at IS NULL', [$r['car_id']]) : 0;
      if ($pays || ($r['ownership'] === 'yard' && (float) $r['deposit'] > 0 && $r['status'] !== 'draft')) {
        fail('This record has payments to the seller or owner. Reverse the payments first.');
      }
      $note = str_in($in, 'note', 500);
      tx(function () use ($r, $c, $u, $why, $note) {
        update(
          'sourcings',
          ['status' => 'void', 'void_reason' => $why, 'void_note' => $note, 'voided_by' => $u['id'], 'voided_at' => date('Y-m-d H:i:s')],
          'id = ?',
          [$r['id']],
        );
        if ($c) {
          update('cars', ['deleted_at' => date('Y-m-d H:i:s')], 'id = ?', [$c['id']]);
        }
        audit('sourcing_void', 'sourcing', (int) $r['id'], ['reason' => $why, 'note' => $note, 'car' => $c['stock_no'] ?? null]);
      });
      return ['ok' => true];
    },
  ],
  'sourcing.delete' => [
    'POST',
    function ($in) {
      require_user('manager');
      $r = sourcing_or_fail(int_in($in, 'id'));
      sourcing_editable($r);
      update('sourcings', ['deleted_at' => date('Y-m-d H:i:s')], 'id = ?', [$r['id']]);
      audit('sourcing_delete', 'sourcing', (int) $r['id'], ['plate' => $r['plate']]);
      return ['ok' => true];
    },
  ],
];
