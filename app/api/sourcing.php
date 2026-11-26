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
    ['chassis', 'engine_no', 'logbook_no', 'seller_id_no', 'owner_id_no', 'buyer_id_no']
    as $k
  ) {
    $d[$k] = $d[$k] === null ? null : strtoupper($d[$k]);
  }
  $year = int_in($in, 'year', false);
  if ($year !== null && ($year < 1950 || $year > (int) date('Y') + 1)) {
    fail('Check the year of manufacture.');
  }
  $d['year'] = $year;
  $d['ownership'] = ($in['ownership'] ?? 'yard') === 'third' ? 'third' : 'yard';
  $d['location'] = isset(VEHICLE_LOCATION[$in['location'] ?? '']) ? $in['location'] : 'yard';
  $d['seller_phone'] = phone_ok(str_in($in, 'seller_phone', 30), "seller's phone number");
  $d['buyer_type'] = isset(SOURCING_BUYER[$in['buyer_type'] ?? '']) ? $in['buyer_type'] : null;
  $d['buyer_phone'] = phone_ok(str_in($in, 'buyer_phone', 30), "buyer's phone number");
  if ($d['ownership'] === 'yard') {
    $d['owner_name'] = $d['owner_id_no'] = null;
  }
  if (!$d['buyer_type']) {
    $d['buyer_name'] = $d['buyer_id_no'] = $d['buyer_phone'] = null;
  }
  foreach (['agreed_price', 'deposit', 'commission'] as $k) {
    $d[$k] = isset($in[$k]) && $in[$k] !== '' ? money_in($in, $k) : null;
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
      $r = sourcing_or_fail(int_in($in, 'id'));
      sourcing_editable($r);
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
        ],
        'id = ?',
        [$r['id']],
      );
      audit('sourcing_agreement', 'sourcing', (int) $r['id']);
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
