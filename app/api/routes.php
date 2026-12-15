<?php
declare(strict_types=1);

/* API routes: 'name' => [HTTP method, handler(array $in)] */

function car_or_fail(int $id): array
{
  $c = row('SELECT * FROM cars WHERE id = ? AND deleted_at IS NULL', [$id]);
  if (!$c) {
    fail('Car not found.', 404);
  }
  return $c;
}
function plate_in(array $in): ?string
{
  $p = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) ($in['plate'] ?? '')));
  if ($p === '') {
    return null;
  }
  if (preg_match('/^([A-Z]{3})(\d{1,4})([A-Z]?)$/', $p, $m)) {
    return "$m[1] $m[2]$m[3]";
  }
  return mb_substr($p, 0, 20);
}
function engine_cc($v): ?int
{
  // "2.0L", "2.0", "1998", "1500cc" -> cc
  $s = strtolower(trim((string) $v));
  if ($s === '') {
    return null;
  }
  if (!preg_match('/^(\d+(?:\.\d+)?)\s*(l|litres?|cc)?$/', $s, $m)) {
    fail('Enter the engine as litres (e.g. 2.0L) or cc (e.g. 1998).');
  }
  $n = (float) $m[1];
  $cc =
    (($m[2] ?? '') !== '' && $m[2] !== 'cc') || $n < 20 ? (int) round($n * 1000) : (int) round($n);
  if ($cc < 500 || $cc > 9000) {
    fail('Check the engine size.');
  }
  return $cc;
}
function logbook_in(array $in, array $old = []): array
{
  $st = (string) ($in['logbook_status'] ?? '');
  if ($st !== '' && !isset(LOGBOOK_STATUS[$st])) {
    fail('Choose the logbook status.');
  }
  return [
    'logbook_status' => $st ?: null,
    'logbook_no' => ($n = str_in($in, 'logbook_no', 40)) ? strtoupper($n) : null,
    'logbook_date' => date_in($in, 'logbook_date', false),
    'logbook_office' => str_in($in, 'logbook_office', 60),
    'logbook_remarks' => str_in($in, 'logbook_remarks', 300),
    'logbook' => in_array($st, ['with_us', 'released'], true) ? 'present' : ($st ? 'missing' : $old['logbook'] ?? null),
  ] + (array_key_exists('logbook_from', $in) ? [
    'logbook_from' => str_in($in, 'logbook_from', 120),
    'logbook_owner' => str_in($in, 'logbook_owner', 120),
    'logbook_storage' => str_in($in, 'logbook_storage', 60),
    'logbook_by' => int_in($in, 'logbook_by', false),
    'logbook_follow' => date_in($in, 'logbook_follow', false),
  ] : []);
}
function logbook_logged(int $carId, array $old, array $new, int $uid): void
{
  if (
    ($old['logbook_status'] ?? null) === $new['logbook_status'] &&
    ($old['logbook_no'] ?? null) === $new['logbook_no'] &&
    ($old['logbook_remarks'] ?? null) === $new['logbook_remarks']
  ) {
    return;
  }
  if (!$new['logbook_status']) {
    return;
  }
  insert('car_logbook_log', [
    'car_id' => $carId,
    'date' =>
      $new['logbook_status'] === 'with_us' && $new['logbook_date'] ? $new['logbook_date'] : today(),
    'status' => $new['logbook_status'],
    'remarks' => $new['logbook_remarks'] ?? null,
    'user_id' => $uid,
  ]);
  audit('car_logbook', 'car', $carId, [
    'status' => $new['logbook_status'],
    'no' => $new['logbook_no'],
  ]);
}
function logbook_dir(): string
{
  return APP_DIR . '/storage/logbooks';
}
function phone_ok(?string $p, string $label): ?string
{
  if ($p === null || trim($p) === '') {
    return null;
  }
  if (!phone_e164($p)) {
    fail("Enter a valid Kenyan $label, e.g. 0712 345 678.");
  }
  return trim($p);
}
function method_in(array $in): string
{
  $m = (string) ($in['method'] ?? 'mpesa');
  if (!isset(PAY_METHODS[$m]) || in_array($m, ['tradein', 'before'], true)) {
    fail('Choose how it was paid.');
  }
  return $m;
}
function add_payment(array $data): int
{
  if ($data['method'] === 'mpesa' && $data['amount'] > MPESA_MAX) {
    fail(
      'M-Pesa allows up to KES ' .
        number_format(MPESA_MAX) .
        ' in one transaction. Record it as two payments, or as a bank transfer.',
    );
  }
  if ($data['method'] === 'mpesa' && !empty($data['reference'])) {
    $ref = strtoupper(preg_replace('/\s+/', '', $data['reference']));
    if (
      val(
        'SELECT id FROM payments WHERE voided_at IS NULL AND method = "mpesa" AND reference = ?',
        [$ref],
      )
    ) {
      fail("M-Pesa code $ref has already been recorded.");
    }
    $data['reference'] = $ref;
  }
  return insert('payments', $data);
}

return [
  /* ---------- sign in ---------- */
  'auth.me' => [
    'GET',
    function () {
      $u = current_user();
      return [
        'user' => $u,
        'csrf' => $_SESSION['csrf'],
        'business' => setting('business_name', 'Car yard'),
        'location' => setting('location', ''),
        'mail' => $u && $u['role'] === 'owner' ? mail_ready() : null,
        'pw_code' => $u && $u['role'] === 'owner' ? setting('pw_code', 'managers') : null,
        'pw_code_me' => $u ? pw_code_needed($u) : false,
      ];
    },
  ],
  'auth.login' => [
    'POST',
    function ($in) {
      $u = do_login(
        (string) ($in['email'] ?? ''),
        (string) ($in['password'] ?? ''),
        !empty($in['remember']),
      );
      return ['user' => $u, 'csrf' => $_SESSION['csrf']];
    },
  ],
  'auth.forgot' => [
    'POST',
    function ($in) {
      reset_request((string) ($in['email'] ?? ''));
      return ['ok' => true];
    },
  ],
  'auth.reset_check' => [
    'GET',
    function ($in) {
      $r = reset_row((string) ($in['token'] ?? ''));
      return ['ok' => true, 'email' => $r['email'], 'purpose' => $r['purpose'] ?? 'reset', 'name' => explode(' ', (string) $r['name'])[0]];
    },
  ],
  'auth.reset' => [
    'POST',
    function ($in) {
      reset_finish((string) ($in['token'] ?? ''), (string) ($in['password'] ?? ''));
      return ['ok' => true];
    },
  ],
  'auth.logout' => [
    'POST',
    function () {
      if (current_user()) {
        audit('logout');
      }
      $_SESSION = [];
      session_regenerate_id(true);
      $_SESSION['csrf'] = bin2hex(random_bytes(20));
      return ['ok' => true, 'csrf' => $_SESSION['csrf']];
    },
  ],
  'auth.password' => [
    'POST',
    function ($in) {
      $u = require_user();
      $row = row('SELECT password_hash FROM users WHERE id = ?', [$u['id']]);
      if (!password_verify((string) ($in['current'] ?? ''), $row['password_hash'])) {
        fail('Your current password is not right.');
      }
      if ((string) ($in['new'] ?? '') !== (string) ($in['confirm'] ?? $in['new'] ?? '')) {
        fail('The new passwords do not match.');
      }
      if (pw_code_needed($u)) {
        $code = preg_replace('/\D/', '', (string) ($in['code'] ?? ''));
        if ($code === '') {
          // check the new password first, so a code is only sent for a change that can go through
          password_acceptable((int) $u['id'], (string) ($in['new'] ?? ''));
          return ['code_sent' => true, 'to' => pw_code_send($u), 'minutes' => PW_CODE_MINUTES];
        }
        pw_code_check($u, $code);
      }
      set_password($u['id'], (string) ($in['new'] ?? ''));
      audit('password_change', 'user', $u['id']);
      password_changed_mail((int) $u['id'], 'self');
      // every session is logged out, this one too: log in again with the new password
      $_SESSION = [];
      session_regenerate_id(true);
      $_SESSION['csrf'] = bin2hex(random_bytes(20));
      return ['ok' => true, 'csrf' => $_SESSION['csrf']];
    },
  ],

  'state' => [
    'GET',
    function () {
      return app_state(require_user());
    },
  ],

  /* ---------- stock ---------- */
  'cars.save' => [
    'POST',
    function ($in) {
      $u = require_user('manager');
      $id = int_in($in, 'id', false);
      $model = str_in($in, 'model', 60, true);
      $body = (string) ($in['body'] ?? 'sedan');
      if (!in_array($body, BODIES, true)) {
        $body = 'sedan';
      }
      $year = int_in($in, 'year', false);
      if ($year !== null && ($year < 1950 || $year > (int) date('Y') + 1)) {
        fail('Check the year of manufacture.');
      }
      $ask = isset($in['ask']) && $in['ask'] !== '' ? money_in($in, 'ask') : null;
      $floor = isset($in['floor']) && $in['floor'] !== '' ? money_in($in, 'floor') : null;
      if ($ask !== null && $floor !== null && $floor > $ask) {
        fail('The lowest price cannot be above the asking price.');
      }
      $insp = [];
      foreach (INSPECTION_KEYS as $k) {
        $v = str_in($in['inspection'] ?? [], $k, 40);
        if ($v !== null) {
          $insp[$k] = $v;
        }
      }
      if (!$id) {
        // a new car needs the main details
        foreach (
          [
            'make' => 'the make',
            'plate' => 'the plate',
            'body' => 'the body type',
            'year' => 'the year of manufacture',
            'color' => 'the colour',
            'fuel' => 'the fuel type',
            'gearbox' => 'the gearbox',
            'ask' => 'the asking price',
            'logbook_status' => 'the logbook status',
          ]
          as $k => $l
        ) {
          if (trim((string) ($in[$k] ?? '')) === '') {
            fail("Please fill in $l.");
          }
        }
      }
      $plate = plate_in($in);
      if (
        $plate &&
        val(
          'SELECT id FROM cars WHERE plate = ? AND deleted_at IS NULL AND status <> "sold" AND id <> ?',
          [$plate, (int) $id],
        )
      ) {
        fail("$plate is already in stock.");
      }
      $data = [
        'plate' => $plate,
        'make' => str_in($in, 'make', 40),
        'model' => $model,
        'body' => $body,
        'year' => $year,
        'mileage' => int_in($in, 'mileage', false),
        'cc' => array_key_exists('engine', $in)
          ? engine_cc($in['engine'])
          : int_in($in, 'cc', false),
        'fuel' => str_in($in, 'fuel', 20),
        'gearbox' => str_in($in, 'gearbox', 20),
        'color' => str_in($in, 'color', 30),
        'chassis' => str_in($in, 'chassis', 40),
        'ask_price' => $ask,
        'floor_price' => $floor,
        'buy_price' => isset($in['buy']) && $in['buy'] !== '' ? money_in($in, 'buy') : null,
        'source' => in_array($in['source'] ?? '', ['local', 'import', 'tradein'], true)
          ? $in['source']
          : 'local',
        'in_date' => date_in($in, 'in_date', false) ?? today(),
        'inspection' => $insp ? json_encode($insp) : null,
        'featured' => !empty($in['featured']) ? 1 : 0,
        'notes' => str_in($in, 'notes', 2000),
        'ownership' => isset(OWNERSHIP[$in['ownership'] ?? '']) ? $in['ownership'] : 'yard',
        'location' => isset(VEHICLE_LOCATION[$in['location'] ?? '']) ? $in['location'] : 'yard',
        'engine_no' => ($en = str_in($in, 'engine_no', 40)) ? strtoupper($en) : null,
        'seller_name' => str_in($in, 'seller_name', 120),
        'seller_phone' => phone_ok(str_in($in, 'seller_phone', 30), "seller's phone number"),
        'seller_amount' =>
          isset($in['seller_amount']) && $in['seller_amount'] !== ''
            ? money_in($in, 'seller_amount')
            : null,
      ];
      if ($data['ownership'] !== 'yard' && !$data['seller_name']) {
        fail("Enter the owner / seller's name for a third-party car.");
      }
      if ($id) {
        $c = car_or_fail($id);
        $lb = logbook_in($in, $c);
        $data += $lb;
        update('cars', $data + ['updated_at' => date('Y-m-d H:i:s')], 'id = ?', [$id]);
        logbook_logged($id, $c, $lb, $u['id']);
        $changed = [];
        foreach (['ask_price', 'floor_price', 'buy_price', 'plate', 'model'] as $k) {
          if ((string) $c[$k] !== (string) $data[$k]) {
            $changed[$k] = [$c[$k], $data[$k]];
          }
        }
        audit('car_update', 'car', $id, $changed);
      } else {
        $data['status'] = !empty($in['ready']) ? 'available' : 'prep';
        $data['created_by'] = $u['id'];
        $lb = logbook_in($in);
        $data += $lb;
        $id = insert('cars', $data);
        update('cars', ['stock_no' => stock_no_for($id)], 'id = ?', [$id]);
        logbook_logged($id, [], $lb, $u['id']);
        audit('car_add', 'car', $id, ['plate' => $plate, 'model' => $model]);
      }
      return ['ok' => true, 'id' => $id];
    },
  ],
  'cars.status' => [
    'POST',
    function ($in) {
      require_user('manager');
      $c = car_or_fail(int_in($in, 'id'));
      $to = (string) ($in['status'] ?? '');
      if (
        !in_array($to, ['prep', 'available'], true) ||
        !in_array($c['status'], ['prep', 'available'], true)
      ) {
        fail('That change is not possible for this car.');
      }
      update('cars', ['status' => $to, 'updated_at' => date('Y-m-d H:i:s')], 'id = ?', [$c['id']]);
      audit('car_status', 'car', (int) $c['id'], ['to' => $to]);
      return ['ok' => true];
    },
  ],
  'cars.delete' => [
    'POST',
    function ($in) {
      require_user('owner');
      $c = car_or_fail(int_in($in, 'id'));
      if (val('SELECT id FROM sales WHERE car_id = ? AND voided_at IS NULL', [$c['id']])) {
        fail('This car has a sale. Cancel the sale first.');
      }
      update('cars', ['deleted_at' => date('Y-m-d H:i:s')], 'id = ?', [$c['id']]);
      audit('car_delete', 'car', (int) $c['id'], [
        'plate' => $c['plate'],
        'reason' => str_in($in, 'reason', 200),
      ]);
      return ['ok' => true];
    },
  ],
  'cars.history' => [
    'GET',
    function ($in) {
      require_user();
      $c = car_or_fail(int_in($in, 'id'));
      $sales = array_map(
        'intval',
        array_column(rows('SELECT id FROM sales WHERE car_id = ?', [$c['id']]), 'id'),
      );
      $ev = rows(
        'SELECT a.created_at, a.action, a.details, u.name FROM audit_log a LEFT JOIN users u ON u.id = a.user_id WHERE (a.entity = "car" AND a.entity_id = ?)' .
          ($sales
            ? ' OR (a.entity = "sale" AND a.entity_id IN (' . implode(',', $sales) . '))'
            : '') .
          ' ORDER BY a.id',
        [$c['id']],
      );
      $price = null;
      foreach ($ev as $e) {
        if (
          $e['action'] === 'car_update' &&
          strpos((string) $e['details'], 'ask_price') !== false
        ) {
          $price = substr($e['created_at'], 0, 10);
        }
      }
      $res = null;
      $sold = null;
      foreach ($ev as $e) {
        if ($e['action'] === 'car_reserved') {
          $res = substr($e['created_at'], 0, 10);
        }
        if ($e['action'] === 'car_sold') {
          $sold = substr($e['created_at'], 0, 10);
        }
      }
      $s = row(
        'SELECT date, reserved FROM sales WHERE car_id = ? AND voided_at IS NULL ORDER BY id DESC LIMIT 1',
        [$c['id']],
      );
      if ($s && !$s['reserved'] && !$sold) {
        $sold = $s['date'] ?: $c['sold_date'];
      }
      $lbIn = val('SELECT MIN(date) FROM car_logbook_log WHERE car_id = ? AND status = "with_us"', [
        $c['id'],
      ]);
      return [
        'steps' => [
          ['k' => 'added', 'date' => $c['in_date'] ?: substr($c['created_at'], 0, 10)],
          ['k' => 'logbook', 'date' => $c['logbook_date'] ?: $lbIn],
          ['k' => 'price', 'date' => $price],
          ['k' => 'reserved', 'date' => $res],
          ['k' => 'sold', 'date' => $c['status'] === 'sold' ? ($sold ?: $c['sold_date']) : null],
        ],
        'events' => array_map(
          fn($e) => ['at' => $e['created_at'], 'action' => $e['action'], 'by' => $e['name']],
          array_slice(array_reverse($ev), 0, 30),
        ),
      ];
    },
  ],

  /* ---------- the car's own logbook ---------- */
  'logbooks.save' => [
    'POST',
    function ($in) {
      $u = require_user('manager');
      $c = car_or_fail(int_in($in, 'car_id'));
      $lb = logbook_in($in, $c);
      if (!$lb['logbook_status']) {
        fail('Choose the logbook status.');
      }
      if (in_array($lb['logbook_status'], ['with_us', 'released'], true) && !$lb['logbook_no']) {
        fail('Enter the logbook number.');
      }
      if ($lb['logbook_status'] === 'with_us' && array_key_exists('logbook_storage', $lb) && !$lb['logbook_storage']) {
        fail('Enter where the logbook is stored.');
      }
      update('cars', $lb + ['updated_at' => date('Y-m-d H:i:s')], 'id = ?', [$c['id']]);
      logbook_logged((int) $c['id'], $c, $lb, $u['id']);
      return ['ok' => true];
    },
  ],
  'logbooks.history' => [
    'GET',
    function ($in) {
      require_user('manager');
      return rows(
        'SELECT l.date, l.status, l.remarks, u.name FROM car_logbook_log l LEFT JOIN users u ON u.id = l.user_id WHERE l.car_id = ? ORDER BY l.date DESC, l.id DESC',
        [int_in($in, 'car_id')],
      );
    },
  ],
  'logbooks.upload' => [
    'POST',
    function ($in) {
      $u = require_user('manager');
      $c = car_or_fail(int_in($in, 'car_id'));
      $f = $_FILES['file'] ?? null;
      if (!$f || $f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) {
        fail('Choose the logbook scan or photo.');
      }
      if ($f['size'] > 10 * 1024 * 1024) {
        fail('The file is over 10 MB.');
      }
      $bin = file_get_contents($f['tmp_name']);
      $dir = logbook_dir();
      if (!is_dir($dir) && !mkdir($dir, 0750, true) && !is_dir($dir)) {
        fail('Could not create the logbook folder on the server.');
      }
      $name = 'lb' . $c['id'] . '-' . bin2hex(random_bytes(8));
      if (str_starts_with($bin, '%PDF-')) {
        $name .= '.pdf';
        if (!move_uploaded_file($f['tmp_name'], "$dir/$name")) {
          fail('Could not save the file.');
        }
      } else {
        $info = @getimagesizefromstring($bin);
        if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG], true)) {
          fail('The logbook must be a PDF, JPG or PNG.');
        }
        $img = @imagecreatefromstring($bin);
        if (!$img) {
          fail('That image could not be read.');
        }
        $name .= '.jpg';
        resize_save($img, 2200, "$dir/$name", 85);
        imagedestroy($img); // re-encoded: no hidden data
      }
      if ($c['logbook_file'] && is_file("$dir/" . basename($c['logbook_file']))) {
        @unlink("$dir/" . basename($c['logbook_file']));
      }
      update(
        'cars',
        [
          'logbook_file' => $name,
          'logbook_file_name' => mb_substr(basename((string) ($f['name'] ?? 'logbook')), 0, 160),
          'logbook_file_size' => (int) filesize("$dir/$name"),
          'logbook_uploaded_at' => date('Y-m-d H:i:s'),
          'logbook_uploaded_by' => $u['id'] ?? null,
        ],
        'id = ?',
        [$c['id']],
      );
      audit('logbook_scan', 'car', (int) $c['id']);
      return ['ok' => true];
    },
  ],
  'logbooks.file' => [
    'GET',
    function ($in) {
      require_user('manager');
      $c = car_or_fail(int_in($in, 'car_id'));
      $p = logbook_dir() . '/' . basename((string) $c['logbook_file']);
      if (!$c['logbook_file'] || !is_file($p)) {
        fail('No logbook scan for this car.', 404);
      }
      header('Content-Type: ' . (str_ends_with($p, '.pdf') ? 'application/pdf' : 'image/jpeg'));
      header(
        'Content-Disposition: inline; filename="logbook-' .
          preg_replace('/[^A-Za-z0-9]/', '', (string) $c['plate']) .
          (str_ends_with($p, '.pdf') ? '.pdf' : '.jpg') .
          '"',
      );
      header('Content-Length: ' . filesize($p));
      header('Cache-Control: private, no-store');
      readfile($p);
      exit();
    },
  ],

  'costs.add' => [
    'POST',
    function ($in) {
      $u = require_user('manager');
      $c = car_or_fail(int_in($in, 'car_id'));
      $cat = (string) ($in['category'] ?? '');
      if (!in_array($cat, COST_TYPES, true)) {
        fail('Choose the type of cost.');
      }
      $id = insert('car_costs', [
        'car_id' => $c['id'],
        'date' => date_in($in, 'date', false) ?? today(),
        'category' => $cat,
        'description' => str_in($in, 'description', 200),
        'amount' => money_in($in, 'amount', true, false),
        'created_by' => $u['id'],
      ]);
      audit('cost_add', 'car', (int) $c['id'], ['cost' => $id, 'amount' => $in['amount']]);
      return ['ok' => true];
    },
  ],
  'costs.delete' => [
    'POST',
    function ($in) {
      require_user('manager');
      $x = row('SELECT * FROM car_costs WHERE id = ? AND deleted_at IS NULL', [int_in($in, 'id')]);
      if (!$x) {
        fail('Cost not found.', 404);
      }
      update('car_costs', ['deleted_at' => date('Y-m-d H:i:s')], 'id = ?', [$x['id']]);
      audit('cost_delete', 'car', (int) $x['car_id'], [
        'amount' => $x['amount'],
        'category' => $x['category'],
      ]);
      return ['ok' => true];
    },
  ],
  'photos.upload' => [
    'POST',
    function ($in) {
      require_user();
      $c = car_or_fail(int_in($in, 'car_id'));
      $files = $_FILES['photos'] ?? null;
      if (!$files) {
        fail('Choose the photos to add.');
      }
      $names = is_array($files['tmp_name']) ? $files['tmp_name'] : [$files['tmp_name']];
      $errs = is_array($files['error']) ? $files['error'] : [$files['error']];
      if (count($names) > 20) {
        fail('Add up to 20 photos at a time.');
      }
      $added = 0;
      foreach ($names as $i => $tmp) {
        if (($errs[$i] ?? 0) !== UPLOAD_ERR_OK) {
          fail(
            ($errs[$i] ?? 0) === UPLOAD_ERR_INI_SIZE
              ? 'A photo is too large for the server.'
              : 'A photo did not upload. Please try again.',
          );
        }
        if (!is_uploaded_file($tmp)) {
          fail('Upload failed.');
        }
        save_car_photo((int) $c['id'], $tmp);
        $added++;
      }
      audit('photos_add', 'car', (int) $c['id'], ['count' => $added]);
      return ['ok' => true, 'added' => $added];
    },
  ],
  'photos.delete' => [
    'POST',
    function ($in) {
      require_user('manager');
      $p = row('SELECT * FROM car_photos WHERE id = ?', [int_in($in, 'id')]);
      if (!$p) {
        fail('Photo not found.', 404);
      }
      q('DELETE FROM car_photos WHERE id = ?', [$p['id']]);
      delete_photo_files($p);
      audit('photo_delete', 'car', (int) $p['car_id']);
      return ['ok' => true];
    },
  ],
  'photos.cover' => [
    'POST',
    function ($in) {
      require_user('manager');
      $p = row('SELECT * FROM car_photos WHERE id = ?', [int_in($in, 'id')]);
      if (!$p) {
        fail('Photo not found.', 404);
      }
      q('UPDATE car_photos SET sort = sort + 1 WHERE car_id = ?', [$p['car_id']]);
      update('car_photos', ['sort' => 0], 'id = ?', [$p['id']]);
      return ['ok' => true];
    },
  ],

  /* ---------- selling ---------- */
  'sales.create' => [
    'POST',
    function ($in) {
      $u = require_user();
      return tx(function () use ($u, $in) {
        $c = car_or_fail(int_in($in, 'car_id'));
        $existing = null;
        if ($c['status'] === 'reserved') {
          $existing = row(
            'SELECT * FROM sales WHERE car_id = ? AND reserved = 1 AND voided_at IS NULL ORDER BY id DESC LIMIT 1',
            [$c['id']],
          );
        } elseif (!in_array($c['status'], ['available', 'prep'], true)) {
          fail('This car is not on sale.');
        }
        $reserveOnly = !empty($in['reserve']);
        $name = str_in($in, 'buyer_name', 120, true);
        $phone = phone_ok(str_in($in, 'buyer_phone', 30, true), 'phone number for the buyer');
        $price = money_in($in, 'price', true, false);
        if (
          $c['floor_price'] !== null &&
          $price < (float) $c['floor_price'] &&
          $u['role'] === 'sales'
        ) {
          fail(
            'That price is below the lowest price for this car. Ask the owner or a manager to record it.',
          );
        }
        $type = (string) ($in['type'] ?? 'cash');
        if (!in_array($type, ['cash', 'credit', 'bank'], true)) {
          fail('Choose how the buyer is paying.');
        }
        $now = isset($in['amount']) && $in['amount'] !== '' ? money_in($in, 'amount') : 0.0;
        $method = $now > 0 ? method_in($in) : 'cash';
        $date = date_in($in, 'date', false) ?? today();
        if ($date > today()) {
          fail('The date cannot be in the future.');
        }
        $tiv = 0.0;
        $tiCar = null;
        if (!$existing && !empty($in['trade_in']) && (float) ($in['trade_in']['value'] ?? 0) > 0) {
          $t = $in['trade_in'];
          $tiv = money_in($t, 'value', true, false);
          $tiCar = insert('cars', [
            'plate' => plate_in($t),
            'model' => str_in($t, 'model', 60, true),
            'make' => str_in($t, 'make', 40),
            'body' => in_array($t['body'] ?? '', BODIES, true) ? $t['body'] : 'sedan',
            'source' => 'tradein',
            'buy_price' => $tiv,
            'status' => 'prep',
            'in_date' => $date,
            'notes' => 'Traded in by ' . $name . '.',
            'created_by' => $u['id'],
          ]);
          update('cars', ['stock_no' => stock_no_for($tiCar)], 'id = ?', [$tiCar]);
        }
        $paidBefore = $existing
          ? (float) val(
            'SELECT COALESCE(SUM(amount),0) FROM payments WHERE sale_id = ? AND voided_at IS NULL',
            [$existing['id']],
          )
          : 0.0;
        $data = [
          'customer_id' => customer_for_sale($in, $u),
          'buyer_name' => $name,
          'buyer_phone' => $phone,
          'buyer_id_no' => str_in($in, 'buyer_id_no', 30),
          'buyer_kra' => ($k = str_in($in, 'buyer_kra', 30)) ? strtoupper($k) : null,
          'buyer_email' => str_in($in, 'buyer_email', 120),
          'buyer_address' => str_in($in, 'buyer_address', 160),
          'price' => $price,
          'type' => $type,
          'agent_id' => int_in($in, 'agent_id', false) ?: $u['id'],
          'notes' => str_in($in, 'notes', 1000),
          'date' => $date,
        ];
        if (isset($in['commission']) && $in['commission'] !== '') {
          if (!in_array($u['role'], ['owner', 'manager'], true)) {
            fail('Only the owner or a manager can set the commission.');
          }
          $data['commission_amount'] = money_in($in, 'commission') ?: null;
        }
        $appr = approval_for($u);
        if (!$existing || $appr['approval'] === 'pending') {
          $data += $appr;
        }
        $enq = int_in($in, 'enquiry_id', false);
        if ($enq && row('SELECT id FROM enquiries WHERE id = ? AND deleted_at IS NULL', [$enq])) {
          $data['enquiry_id'] = $enq;
        } else {
          $enq = null;
        }
        if ($reserveOnly) {
          if ($now <= 0) {
            fail('Enter the booking deposit.');
          }
          $data += [
            'reserved' => 1,
            'hold_until' => date(
              'Y-m-d',
              strtotime($date . ' +' . (int) setting('hold_days', '7') . ' days'),
            ),
          ];
        } else {
          $data['reserved'] = 0;
          $data['hold_until'] = null;
          $data['balance_due'] = null;
          $upfront = $paidBefore + $now + $tiv;
          if ($type === 'credit') {
            $months = int_in($in, 'months');
            if ($months < 1 || $months > 60) {
              fail('Choose the number of months (1 to 60).');
            }
            $rate =
              isset($in['rate']) && $in['rate'] !== ''
                ? (float) $in['rate']
                : (float) setting('credit_rate', '0');
            if ($rate < 0 || $rate > 20) {
              fail('Check the interest rate (% a month).');
            }
            $minDep = round(($price * (float) setting('min_deposit', '0')) / 100, -2);
            if ($upfront + 0.5 < $minDep && $u['role'] === 'sales') {
              fail(
                'The deposit is below the minimum of KES ' .
                  number_format($minDep) .
                  '. Ask the owner or a manager.',
              );
            }
            $amount = round($price - $upfront, 2);
            if ($amount <= 0) {
              fail('The buyer has paid in full; record it as a cash sale.');
            }
            $t = credit_terms($amount, $months, $rate);
            // "First Due" on the form: the first instalment falls one month after credit_start
            $first = date_in($in, 'first_due', false);
            if ($first && $first <= $date) {
              fail('The first installment must fall after the sale date.');
            }
            $start = $first ? date('Y-m-d', strtotime($first . ' -1 month')) : $date;
            $data += [
              'credit_amount' => $amount,
              'credit_months' => $months,
              'credit_rate' => $rate,
              'credit_interest' => $t['interest'],
              'credit_monthly' => $t['monthly'],
              'credit_start' => $start,
              'logbook' => 'held',
            ];
          } elseif ($type === 'bank') {
            $data['bank'] = str_in($in, 'bank', 60, true);
            $data['finance_ref'] = str_in($in, 'finance_ref', 60);
            $data['finance_officer'] = str_in($in, 'finance_officer', 120);
            $data['finance_officer_phone'] = str_in($in, 'finance_officer_phone', 30);
            $data['finance_amount'] =
              isset($in['finance_amount']) && $in['finance_amount'] !== ''
                ? money_in($in, 'finance_amount', true, false)
                : round($price - $upfront, 2);
            if ($data['finance_amount'] + $upfront > $price + 0.5) {
              fail('The financed amount plus what the buyer has paid is more than the price.');
            }
          } elseif ($upfront + 0.5 < $price) {
            // a cash sale paid in part: the rest is due by a date (Figma: Sales Records "Cash · Overdue")
            $due = date_in($in, 'balance_due', false);
            if (!$due || $due < $date) {
              fail('Enter the date the balance of the cash price is due, or record the full price.');
            }
            $data['balance_due'] = $due;
          }
        }
        if ($existing) {
          $sid = (int) $existing['id'];
          update('sales', $data, 'id = ?', [$sid]);
        } else {
          $sid = insert(
            'sales',
            $data + [
              'car_id' => $c['id'],
              'created_by' => $u['id'],
              'trade_in_car' => $tiCar,
              'trade_in_value' => $tiv ?: null,
            ],
          );
          if ($tiv > 0) {
            insert(
              'payments',
              [
                'sale_id' => $sid,
                'date' => $date,
                'amount' => $tiv,
                'method' => 'tradein',
                'note' => 'Trade-in car',
                'created_by' => $u['id'],
              ] + $appr,
            );
          }
        }
        if ($now > 0) {
          add_payment(
            [
              'sale_id' => $sid,
              'date' => $date,
              'amount' => $now,
              'method' => $method,
              'reference' => str_in($in, 'reference', 60),
              'note' => $reserveOnly
                ? 'Booking deposit'
                : ($type === 'credit'
                  ? 'Deposit'
                  : ($existing
                    ? 'Balance'
                    : 'Payment')),
              'created_by' => $u['id'],
            ] + $appr,
          );
        }
        update(
          'cars',
          $reserveOnly ? ['status' => 'reserved'] : ['status' => 'sold', 'sold_date' => $date],
          'id = ?',
          [$c['id']],
        );
        if ($enq) {
          update(
            'enquiries',
            [
              'status' => $reserveOnly ? 'negotiating' : 'won',
              'sale_id' => $sid,
              'car_id' => $c['id'],
              'updated_at' => date('Y-m-d H:i:s'),
            ],
            'id = ?',
            [$enq],
          );
        }
        audit($reserveOnly ? 'car_reserved' : 'car_sold', 'sale', $sid, [
          'car' => $c['plate'],
          'price' => $price,
          'type' => $type,
          'approval' => $appr['approval'],
        ]);
        return ['ok' => true, 'sale_id' => $sid, 'ref' => sale_ref($sid, $date), 'customer_id' => $data['customer_id'], 'pending' => $appr['approval'] === 'pending'];
      });
    },
  ],
  'sales.pay' => [
    'POST',
    function ($in) {
      $u = require_user();
      $s = load_sale(int_in($in, 'sale_id'));
      $amt = money_in($in, 'amount', true, false);
      $date = date_in($in, 'date', false) ?? today();
      if ($date > today()) {
        fail('The date cannot be in the future.');
      }
      $id = add_payment(
        [
          'sale_id' => $s['id'],
          'date' => $date,
          'amount' => $amt,
          'method' => method_in($in),
          'reference' => str_in($in, 'reference', 60),
          'note' =>
            str_in($in, 'note', 200) ?? ($s['type'] === 'credit' ? 'Instalment' : 'Payment'),
          'late_fee' => isset($in['late_fee']) && $in['late_fee'] !== '' ? (money_in($in, 'late_fee') ?: null) : null,
          'received_by' => int_in($in, 'received_by', false) ?: $u['id'],
          'created_by' => $u['id'],
        ] + ($appr = approval_for($u)),
      );
      if ($appr['approval'] === 'approved') {
        after_payment(['sale_id' => $s['id'], 'loan_id' => null]);
      }
      $s2 = load_sale((int) $s['id']);
      audit('payment_add', 'sale', (int) $s['id'], [
        'payment' => $id,
        'amount' => $amt,
        'approval' => $appr['approval'],
      ]);
      return [
        'ok' => true,
        'id' => $id,
        'ref' => receipt_ref($id),
        'balance' => $s2['balance'],
        'paid' => $s2['paid'],
        'next_due' => $s2['next_due'],
        'pay_status' => $s2['pay_status'],
        'pending' => $appr['approval'] === 'pending',
      ];
    },
  ],
  'sales.edit' => [
    'POST',
    function ($in) {
      $u = require_user('manager');
      $s = load_sale(int_in($in, 'id'));
      $data = [
        'buyer_name' => str_in($in, 'buyer_name', 120),
        'buyer_phone' => phone_ok(str_in($in, 'buyer_phone', 30), 'phone number'),
        'buyer_phone2' => phone_ok(str_in($in, 'buyer_phone2', 30), 'second phone number'),
        'buyer_id_no' => str_in($in, 'buyer_id_no', 30),
        'buyer_kra' => str_in($in, 'buyer_kra', 30),
        'date' => date_in($in, 'date', false),
        'notes' => str_in($in, 'notes', 1000),
        'price' => isset($in['price']) && $in['price'] !== '' ? money_in($in, 'price') : null,
      ];
      if ($s['type'] === 'credit') {
        $amount = money_in($in, 'credit_amount', true, false);
        $months = int_in($in, 'months', false);
        $rate = (float) ($in['rate'] ?? 0);
        $t = $months ? credit_terms($amount, $months, $rate) : ['interest' => 0, 'monthly' => null];
        $data += [
          'credit_amount' => $amount,
          'credit_months' => $months,
          'credit_rate' => $rate,
          'credit_interest' => $t['interest'],
          'credit_monthly' => $t['monthly'],
          'credit_start' => date_in($in, 'credit_start', false),
        ];
      }
      tx(function () use ($s, $data, $in, $u) {
        update('sales', $data, 'id = ?', [$s['id']]);
        // "balance today" on a sale loaded from the old sheet: kept as one "paid before the system" line
        if ($s['legacy'] && isset($in['balance']) && $in['balance'] !== '') {
          $bal = money_in($in, 'balance');
          q(
            'UPDATE payments SET voided_at = NOW(), void_reason = "Balance corrected" WHERE sale_id = ? AND method = "before" AND voided_at IS NULL',
            [$s['id']],
          );
          $other = (float) val(
            'SELECT COALESCE(SUM(amount),0) FROM payments WHERE sale_id = ? AND voided_at IS NULL',
            [$s['id']],
          );
          $s2 = load_sale((int) $s['id']);
          $before = round(($s2['payable'] ?? 0) - $bal - $other, 2);
          if ($before < 0) {
            fail('That balance is more than the amount owed.');
          }
          if ($before > 0) {
            insert('payments', [
              'sale_id' => $s['id'],
              'date' => $s2['date'] ?? today(),
              'amount' => $before,
              'method' => 'before',
              'note' => 'Paid before the system',
              'created_by' => $u['id'],
            ]);
          }
          update('sales', ['balance_known' => 1], 'id = ?', [$s['id']]);
        }
      });
      audit('sale_edit', 'sale', (int) $s['id']);
      return ['ok' => true];
    },
  ],
  'sales.logbook' => [
    'POST',
    function ($in) {
      require_user();
      $s = load_sale(int_in($in, 'id'));
      $to = (string) ($in['to'] ?? '');
      if (!in_array($to, ['pending', 'initiated', 'transferred', 'held'], true)) {
        fail('Invalid step.');
      }
      if (
        in_array($to, ['initiated', 'transferred'], true) &&
        ($s['approval'] ?? 'approved') !== 'approved'
      ) {
        fail(
          'This sale is waiting for the owner\'s approval. Release the logbook after it is approved.',
        );
      }
      /* A sale whose agreement was generated on New Sale: the car is released only once the signed
         copy is attached (Figma, 15 Dec 2026). */
      if (in_array($to, ['initiated', 'transferred'], true) && !empty($s['agreement_gen']) && empty($s['agreement_file'])) {
        fail('Upload the signed copy of the sales agreement first. The car can’t be released until it is attached.');
      }
      if (
        $to === 'transferred' &&
        in_array($s['type'], ['credit', 'bank'], true) &&
        ($s['balance'] ?? 0) > 0
      ) {
        fail(
          'The buyer still owes KES ' .
            number_format((float) $s['balance']) .
            '. Transfer the logbook when the balance is paid.',
        );
      }
      update('sales', ['logbook' => $to], 'id = ?', [$s['id']]);
      audit('logbook', 'sale', (int) $s['id'], ['to' => $to]);
      return ['ok' => true];
    },
  ],
  'sales.void' => [
    'POST',
    function ($in) {
      require_user('owner');
      $s = load_sale(int_in($in, 'id'));
      $why = str_in($in, 'reason', 200, true);
      tx(function () use ($s, $why) {
        update('sales', ['voided_at' => date('Y-m-d H:i:s'), 'void_reason' => $why], 'id = ?', [
          $s['id'],
        ]);
        q(
          'UPDATE payments SET voided_at = NOW(), void_reason = ? WHERE sale_id = ? AND voided_at IS NULL',
          ['Sale cancelled: ' . $why, $s['id']],
        );
        update('cars', ['status' => 'available', 'sold_date' => null], 'id = ?', [$s['car_id']]);
      });
      audit('sale_void', 'sale', (int) $s['id'], ['reason' => $why, 'paid' => $s['paid']]);
      return ['ok' => true];
    },
  ],
  'payments.void' => [
    'POST',
    function ($in) {
      require_user('owner');
      $p = row('SELECT * FROM payments WHERE id = ? AND voided_at IS NULL', [int_in($in, 'id')]);
      if (!$p) {
        fail('Payment not found.', 404);
      }
      $why = str_in($in, 'reason', 200, true);
      update('payments', ['voided_at' => date('Y-m-d H:i:s'), 'void_reason' => $why], 'id = ?', [
        $p['id'],
      ]);
      audit(
        'payment_void',
        $p['sale_id'] ? 'sale' : 'loan',
        (int) ($p['sale_id'] ?: $p['loan_id']),
        ['amount' => $p['amount'], 'reason' => $why],
      );
      return ['ok' => true];
    },
  ],

  /* ---------- logbook loans ---------- */
  'loans.save' => [
    'POST',
    function ($in) {
      $u = require_user('manager');
      $id = int_in($in, 'id', false);
      $amount = money_in($in, 'amount', true, false);
      $months = int_in($in, 'months', false);
      $rate = isset($in['rate']) && $in['rate'] !== '' ? (float) $in['rate'] : 0.0;
      if ($rate < 0 || $rate > 30) {
        fail('Check the interest rate (% a month).');
      }
      $date = date_in($in, 'date', false) ?? today();
      $interest =
        isset($in['interest']) && $in['interest'] !== ''
          ? money_in($in, 'interest')
          : ($months
            ? round((($amount * $rate) / 100) * $months, -2)
            : 0);
      $data = [
        'date' => $date,
        'borrower' => str_in($in, 'borrower', 120, true),
        'phone' => phone_ok(str_in($in, 'phone', 30), 'phone number'),
        'phone2' => phone_ok(str_in($in, 'phone2', 30), 'second phone number'),
        'id_no' => str_in($in, 'id_no', 30),
        'vehicle' => str_in($in, 'vehicle', 80),
        'plate' => plate_in($in),
        'amount' => $amount,
        'months' => $months,
        'rate' => $rate,
        'interest' => $interest,
        'due_date' =>
          date_in($in, 'due_date', false) ?? ($months ? add_months($date, $months) : null),
        'logbook_held' => !empty($in['logbook_held']) ? 1 : 0,
        'notes' => str_in($in, 'notes', 1000),
        'security' => ($in['security'] ?? '') === 'vehicle' ? 'vehicle' : 'logbook',
        'repay' => ($in['repay'] ?? '') === 'monthly' ? 'monthly' : 'once',
      ];
      if ($data['repay'] === 'monthly' && !$months) {
        fail('Enter the number of months for monthly repayments.');
      }
      if ($id) {
        $l = row('SELECT * FROM loans WHERE id = ?', [$id]);
        if (!$l) {
          fail('Loan not found.', 404);
        }
        tx(function () use ($id, $data, $in, $l, $u) {
          update('loans', $data, 'id = ?', [$id]);
          if ($l['legacy'] && isset($in['balance']) && $in['balance'] !== '') {
            $bal = money_in($in, 'balance');
            q(
              'UPDATE payments SET voided_at = NOW(), void_reason = "Balance corrected" WHERE loan_id = ? AND method = "before" AND voided_at IS NULL',
              [$id],
            );
            $other = (float) val(
              'SELECT COALESCE(SUM(amount),0) FROM payments WHERE loan_id = ? AND voided_at IS NULL',
              [$id],
            );
            $ch = (float) val(
              'SELECT COALESCE(SUM(amount),0) FROM loan_charges WHERE loan_id = ? AND voided_at IS NULL AND approval = "approved"',
              [$id],
            );
            $before = round($data['amount'] + $data['interest'] + $ch - $bal - $other, 2);
            if ($before < 0) {
              fail('That balance is more than the amount owed.');
            }
            if ($before > 0) {
              insert('payments', [
                'loan_id' => $id,
                'date' => $data['date'],
                'amount' => $before,
                'method' => 'before',
                'note' => 'Paid before the system',
                'created_by' => $u['id'],
              ]);
            }
            update(
              'loans',
              ['balance_known' => 1, 'status' => $bal <= 0 ? 'cleared' : 'active'],
              'id = ?',
              [$id],
            );
          }
        });
        audit('loan_edit', 'loan', $id);
      } else {
        $id = insert('loans', $data + ['created_by' => $u['id']] + approval_for($u));
        audit('loan_add', 'loan', $id, ['amount' => $amount, 'borrower' => $data['borrower']]);
      }
      return ['ok' => true, 'id' => $id];
    },
  ],
  'loans.pay' => [
    'POST',
    function ($in) {
      $u = require_user('manager');
      $l = row('SELECT * FROM loans WHERE id = ?', [int_in($in, 'loan_id')]);
      if (!$l) {
        fail('Loan not found.', 404);
      }
      if ($l['status'] !== 'active') {
        fail('This loan is closed.');
      }
      if (($l['approval'] ?? 'approved') !== 'approved') {
        fail('This loan is waiting for the owner\'s approval.');
      }
      $amt = money_in($in, 'amount', true, false);
      $date = date_in($in, 'date', false) ?? today();
      if ($date > today()) {
        fail('The date cannot be in the future.');
      }
      $pid = add_payment(
        [
          'loan_id' => $l['id'],
          'date' => $date,
          'amount' => $amt,
          'method' => method_in($in),
          'reference' => str_in($in, 'reference', 60),
          'note' => str_in($in, 'note', 200) ?? 'Repayment',
          'created_by' => $u['id'],
        ] + ($appr = approval_for($u)),
      );
      if ($appr['approval'] === 'approved') {
        after_payment(['sale_id' => null, 'loan_id' => $l['id']]);
      }
      audit('loan_payment', 'loan', (int) $l['id'], [
        'payment' => $pid,
        'amount' => $amt,
        'approval' => $appr['approval'],
      ]);
      return ['ok' => true, 'pending' => $appr['approval'] === 'pending'];
    },
  ],
  'loans.close' => [
    'POST',
    function ($in) {
      require_user('owner');
      $l = row('SELECT * FROM loans WHERE id = ?', [int_in($in, 'id')]);
      if (!$l) {
        fail('Loan not found.', 404);
      }
      $to = (string) ($in['to'] ?? '');
      if (!in_array($to, ['active', 'cleared', 'written_off'], true)) {
        fail('Invalid status.');
      }
      update(
        'loans',
        ['status' => $to, 'closed_at' => $to === 'active' ? null : date('Y-m-d H:i:s')],
        'id = ?',
        [$l['id']],
      );
      audit('loan_status', 'loan', (int) $l['id'], [
        'to' => $to,
        'reason' => str_in($in, 'reason', 200),
      ]);
      return ['ok' => true];
    },
  ],

  /* ---------- approvals (owner) ---------- */
  'approvals.list' => [
    'GET',
    function () {
      require_user('owner');
      return approvals_list();
    },
  ],
  'approvals.decide' => [
    'POST',
    function ($in) {
      $u = require_user('owner');
      $type = (string) ($in['type'] ?? '');
      $id = int_in($in, 'id');
      $ok = !empty($in['approve']);
      $why = $ok ? null : str_in($in, 'reason', 200, true);
      $stamp = [
        'approval' => $ok ? 'approved' : 'rejected',
        'approved_by' => $u['id'],
        'approved_at' => date('Y-m-d H:i:s'),
        'reject_reason' => $why,
      ];
      tx(function () use ($type, $id, $ok, $why, $stamp, $u) {
        switch ($type) {
          case 'sale':
            $s = row(
              'SELECT * FROM sales WHERE id = ? AND voided_at IS NULL AND approval = "pending"',
              [$id],
            );
            if (!$s) {
              fail('Already decided.', 409);
            }
            update('sales', $stamp, 'id = ?', [$id]);
            $pp = rows(
              'SELECT * FROM payments WHERE sale_id = ? AND voided_at IS NULL AND approval = "pending"',
              [$id],
            );
            if ($ok) {
              foreach ($pp as $p) {
                update('payments', array_diff_key($stamp, ['reject_reason' => 1]), 'id = ?', [
                  $p['id'],
                ]);
              }
              after_payment(['sale_id' => $id, 'loan_id' => null]);
            } else {
              update(
                'sales',
                ['voided_at' => date('Y-m-d H:i:s'), 'void_reason' => 'Not approved: ' . $why],
                'id = ?',
                [$id],
              );
              q(
                'UPDATE payments SET voided_at = NOW(), void_reason = ?, approval = "rejected" WHERE sale_id = ? AND voided_at IS NULL',
                ['Sale not approved: ' . $why, $id],
              );
              update('cars', ['status' => 'available', 'sold_date' => null], 'id = ?', [
                $s['car_id'],
              ]);
              if ($s['trade_in_car']) {
                update(
                  'cars',
                  [
                    'deleted_at' => date('Y-m-d H:i:s'),
                    'notes' => 'Trade-in removed: the sale was not approved.',
                  ],
                  'id = ?',
                  [$s['trade_in_car']],
                );
              }
            }
            break;
          case 'payment':
            $p = row(
              'SELECT * FROM payments WHERE id = ? AND voided_at IS NULL AND approval = "pending"',
              [$id],
            );
            if (!$p) {
              fail('Already decided.', 409);
            }
            update(
              'payments',
              $ok
                ? array_diff_key($stamp, ['reject_reason' => 1])
                : [
                  'approval' => 'rejected',
                  'approved_by' => $u['id'],
                  'approved_at' => $stamp['approved_at'],
                  'voided_at' => $stamp['approved_at'],
                  'void_reason' => 'Not approved: ' . $why,
                ],
              'id = ?',
              [$id],
            );
            if ($ok) {
              after_payment($p);
            }
            break;
          case 'loan':
            if (!row('SELECT id FROM loans WHERE id = ? AND approval = "pending"', [$id])) {
              fail('Already decided.', 409);
            }
            update(
              'loans',
              $stamp +
                ($ok ? [] : ['status' => 'written_off', 'closed_at' => $stamp['approved_at']]),
              'id = ?',
              [$id],
            );
            break;
          case 'expense':
            if (!row('SELECT id FROM expenses WHERE id = ? AND approval = "pending"', [$id])) {
              fail('Already decided.', 409);
            }
            update(
              'expenses',
              $stamp + ($ok ? [] : ['deleted_at' => $stamp['approved_at']]),
              'id = ?',
              [$id],
            );
            break;
          case 'payout':
            if (
              !row(
                'SELECT id FROM car_payouts WHERE id = ? AND approval = "pending" AND voided_at IS NULL',
                [$id],
              )
            ) {
              fail('Already decided.', 409);
            }
            update(
              'car_payouts',
              $stamp + ($ok ? [] : ['voided_at' => $stamp['approved_at']]),
              'id = ?',
              [$id],
            );
            break;
          case 'charge':
            if (
              !row(
                'SELECT id FROM loan_charges WHERE id = ? AND approval = "pending" AND voided_at IS NULL',
                [$id],
              )
            ) {
              fail('Already decided.', 409);
            }
            update(
              'loan_charges',
              $stamp + ($ok ? [] : ['voided_at' => $stamp['approved_at']]),
              'id = ?',
              [$id],
            );
            break;
          case 'commission':
            if (
              !row('SELECT id FROM sales WHERE id = ? AND commission_approval = "pending"', [$id])
            ) {
              fail('Already decided.', 409);
            }
            update(
              'sales',
              $ok
                ? ['commission_approval' => 'approved']
                : [
                  'commission_approval' => null,
                  'commission_paid' => null,
                  'commission_paid_date' => null,
                  'commission_method' => null,
                  'commission_ref' => null,
                  'commission_by' => null,
                ],
              'id = ?',
              [$id],
            );
            break;
          case 'sourcing':
            $r = row(
              'SELECT * FROM sourcings WHERE id = ? AND deleted_at IS NULL AND status = "pending"',
              [$id],
            );
            if (!$r) {
              fail('Already decided.', 409);
            }
            update(
              'sourcings',
              [
                'status' => $ok ? 'approved' : 'rejected',
                'approved_by' => $u['id'],
                'approved_at' => $stamp['approved_at'],
                'reject_reason' => $why,
              ],
              'id = ?',
              [$id],
            );
            if ($ok) {
              sourcing_to_inventory($r);
            }
            break;
          default:
            fail('Unknown item.');
        }
        audit($ok ? 'approved' : 'rejected', $type, $id, $why ? ['reason' => $why] : []);
      });
      return ['ok' => true];
    },
  ],

  /* ---------- commissions ---------- */
  'commissions.set' => [
    'POST',
    function ($in) {
      require_user('manager');
      $s = load_sale(int_in($in, 'sale_id'));
      if ($s['commission_paid'] !== null) {
        fail('This commission has already been paid.');
      }
      $amt = isset($in['amount']) && $in['amount'] !== '' ? money_in($in, 'amount') : null;
      $agent = int_in($in, 'agent_id', false) ?: $s['agent_id'];
      if ($agent && !row('SELECT id FROM users WHERE id = ?', [$agent])) {
        fail('Choose the agent.');
      }
      update('sales', ['commission_amount' => $amt ?: null, 'agent_id' => $agent], 'id = ?', [
        $s['id'],
      ]);
      audit('commission_set', 'sale', (int) $s['id'], ['amount' => $amt, 'agent' => $agent]);
      return ['ok' => true];
    },
  ],
  'commissions.pay' => [
    'POST',
    function ($in) {
      $u = require_user('manager');
      $s = load_sale(int_in($in, 'sale_id'));
      if ($s['commission_status'] !== 'payable') {
        fail(
          $s['commission_status'] === 'agreed'
            ? 'The commission becomes payable when the sale is approved and fully paid.'
            : 'There is no commission to pay on this sale.',
        );
      }
      $amt = money_in($in, 'amount', true, false);
      $method = method_in($in);
      if ($method === 'mpesa' && $amt > MPESA_MAX) {
        fail('M-Pesa allows up to KES ' . number_format(MPESA_MAX) . ' in one transaction.');
      }
      $date = date_in($in, 'date', false) ?? today();
      if ($date > today()) {
        fail('The date cannot be in the future.');
      }
      update(
        'sales',
        [
          'commission_paid' => $amt,
          'commission_paid_date' => $date,
          'commission_method' => $method,
          'commission_ref' => str_in($in, 'reference', 60),
          'commission_by' => $u['id'],
          'commission_approval' => approval_for($u)['approval'],
        ],
        'id = ?',
        [$s['id']],
      );
      audit('commission_paid', 'sale', (int) $s['id'], ['amount' => $amt]);
      return ['ok' => true, 'pending' => $u['role'] !== 'owner'];
    },
  ],

  /* ---------- consignment / sourced cars: seller agreement and payments to the seller ---------- */
  /* Asking and lowest price from Inventory › Vehicle Details (15 Dec 2026): the asking price
     fills New Sale. Cars that come in from Vehicle Sourcing have none until it is set here. */
  'cars.price' => [
    'POST',
    function ($in) {
      require_user('manager');
      $c = car_or_fail(int_in($in, 'id'));
      if ($c['status'] === 'sold') {
        fail('This car has been sold. Its price can no longer be changed here.');
      }
      $ask = isset($in['ask']) && $in['ask'] !== '' ? money_in($in, 'ask') : null;
      $floor = isset($in['floor']) && $in['floor'] !== '' ? money_in($in, 'floor') : null;
      if ($ask === null || $ask <= 0) {
        fail('Enter the asking price.');
      }
      if ($floor !== null && $floor > $ask) {
        fail('The lowest price cannot be above the asking price.');
      }
      update('cars', ['ask_price' => $ask, 'floor_price' => $floor, 'updated_at' => date('Y-m-d H:i:s')], 'id = ?', [$c['id']]);
      audit('car_update', 'car', (int) $c['id'], [
        'ask_price' => [$c['ask_price'], $ask],
        'floor_price' => [$c['floor_price'], $floor],
      ]);
      return ['ok' => true];
    },
  ],
  'cars.agreement' => [
    'POST',
    function ($in) {
      require_user('manager');
      $c = car_or_fail(int_in($in, 'car_id'));
      $f = $_FILES['file'] ?? null;
      if (!$f || $f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) {
        fail('Choose the agreement scan or photo.');
      }
      if ($f['size'] > 5 * 1024 * 1024) {
        fail('The file is over 5 MB.');
      }
      $bin = file_get_contents($f['tmp_name']);
      $dir = APP_DIR . '/storage/agreements';
      if (!is_dir($dir) && !mkdir($dir, 0750, true) && !is_dir($dir)) {
        fail('Could not create the agreements folder on the server.');
      }
      $name = 'ag' . $c['id'] . '-' . bin2hex(random_bytes(8));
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
      if ($c['agreement_file'] && is_file("$dir/" . basename($c['agreement_file']))) {
        @unlink("$dir/" . basename($c['agreement_file']));
      }
      update('cars', ['agreement_file' => $name], 'id = ?', [$c['id']]);
      audit('agreement_scan', 'car', (int) $c['id']);
      return ['ok' => true];
    },
  ],
  'cars.agreement_file' => [
    'GET',
    function ($in) {
      require_user('manager');
      $c = car_or_fail(int_in($in, 'car_id'));
      $p = APP_DIR . '/storage/agreements/' . basename((string) $c['agreement_file']);
      if (!$c['agreement_file'] || !is_file($p)) {
        fail('No agreement on file for this car.', 404);
      }
      header('Content-Type: ' . (str_ends_with($p, '.pdf') ? 'application/pdf' : 'image/jpeg'));
      header(
        'Content-Disposition: inline; filename="agreement-' .
          preg_replace('/[^A-Za-z0-9]/', '', (string) $c['plate']) .
          (str_ends_with($p, '.pdf') ? '.pdf' : '.jpg') .
          '"',
      );
      header('Content-Length: ' . filesize($p));
      header('Cache-Control: private, no-store');
      readfile($p);
      exit();
    },
  ],
  'payouts.add' => [
    'POST',
    function ($in) {
      $u = require_user('manager');
      $c = car_or_fail(int_in($in, 'car_id'));
      if (($c['ownership'] ?? 'yard') === 'yard' && empty($c['sourcing_id'])) {
        fail('Payments to a seller are for third-party or sourced cars.');
      }
      $amt = money_in($in, 'amount', true, false);
      $method = method_in($in);
      if ($method === 'mpesa' && $amt > MPESA_MAX) {
        fail('M-Pesa allows up to KES ' . number_format(MPESA_MAX) . ' in one transaction.');
      }
      $date = date_in($in, 'date', false) ?? today();
      if ($date > today()) {
        fail('The date cannot be in the future.');
      }
      $id = insert(
        'car_payouts',
        [
          'car_id' => $c['id'],
          'date' => $date,
          'amount' => $amt,
          'method' => $method,
          'reference' => str_in($in, 'reference', 60),
          'note' => str_in($in, 'note', 200),
          'created_by' => $u['id'],
        ] + approval_for($u),
      );
      audit('payout_add', 'car', (int) $c['id'], ['payout' => $id, 'amount' => $amt]);
      return ['ok' => true, 'pending' => $u['role'] !== 'owner'];
    },
  ],

  /* ---------- stock-take: which cars are physically in the yard ---------- */
  'stocktake.save' => [
    'POST',
    function ($in) {
      $u = require_user('manager');
      $present = array_map('intval', (array) ($in['present'] ?? []));
      $expected = rows(
        'SELECT id, plate, stock_no, make, model FROM cars WHERE deleted_at IS NULL AND status <> "sold" AND ownership <> "sourced"',
      );
      $missing = array_values(
        array_map(
          fn($c) => [
            'id' => (int) $c['id'],
            'stock_no' => $c['stock_no'],
            'plate' => $c['plate'],
            'car' => trim(($c['make'] ?? '') . ' ' . $c['model']),
          ],
          array_filter($expected, fn($c) => !in_array((int) $c['id'], $present, true)),
        ),
      );
      $id = insert('stocktakes', [
        'date' => today(),
        'user_id' => $u['id'],
        'expected' => count($expected),
        'present' => count($expected) - count($missing),
        'missing' => json_encode($missing),
        'notes' => str_in($in, 'notes', 500),
      ]);
      audit('stocktake', 'stocktake', $id, [
        'expected' => count($expected),
        'missing' => count($missing),
      ]);
      return ['ok' => true, 'id' => $id, 'missing' => $missing];
    },
  ],
  'stocktake.list' => [
    'GET',
    function () {
      require_user('manager');
      return array_map(function ($r) {
        $r['missing'] = json_decode((string) $r['missing'], true) ?: [];
        return $r;
      }, rows(
        'SELECT s.id, s.date, s.expected, s.present, s.missing, s.notes, s.created_at, u.name FROM stocktakes s LEFT JOIN users u ON u.id = s.user_id ORDER BY s.id DESC LIMIT 20',
      ));
    },
  ],

  /* ---------- enquiries (BP-003) ---------- */
  'enquiries.save' => [
    'POST',
    function ($in) {
      $u = require_user();
      $id = int_in($in, 'id', false);
      $src = (string) ($in['source'] ?? '');
      if (!isset(ENQ_SOURCES[$src])) {
        fail('Choose where the enquiry came from.');
      }
      $st = (string) ($in['status'] ?? 'new');
      if (!isset(ENQ_STATUS[$st])) {
        fail('Choose the status.');
      }
      $car = int_in($in, 'car_id', false);
      if ($car && !row('SELECT id FROM cars WHERE id = ? AND deleted_at IS NULL', [$car])) {
        $car = null;
      }
      $agent = int_in($in, 'agent_id', false) ?: null;
      if ($u['role'] === 'sales' && $agent && $agent !== $u['id']) {
        $agent = $u['id'];
      }
      $data = [
        'date' => date_in($in, 'date', false) ?? today(),
        'name' => str_in($in, 'name', 120, true),
        'phone' => phone_ok(str_in($in, 'phone', 30), "customer's phone number"),
        'car_id' => $car,
        'interest' => str_in($in, 'interest', 200),
        'source' => $src,
        'agent_id' => $agent,
        'status' => $st,
        'follow_up' => date_in($in, 'follow_up', false),
        'budget' => isset($in['budget']) && $in['budget'] !== '' ? money_in($in, 'budget') : null,
        'notes' => str_in($in, 'notes', 2000),
        'lost_reason' => $st === 'lost' ? str_in($in, 'lost_reason', 200, true) : null,
      ];
      if ($id) {
        $e = row('SELECT * FROM enquiries WHERE id = ? AND deleted_at IS NULL', [$id]);
        if (!$e) {
          fail('Enquiry not found.', 404);
        }
        if ($u['role'] === 'sales' && $e['agent_id'] && (int) $e['agent_id'] !== $u['id']) {
          fail('This enquiry belongs to another agent.', 403);
        }
        update('enquiries', $data + ['updated_at' => date('Y-m-d H:i:s')], 'id = ?', [$id]);
        if ($e['status'] !== $st) {
          audit('enquiry_status', 'enquiry', $id, ['to' => $st]);
        }
      } else {
        $id = insert(
          'enquiries',
          $data + [
            'created_by' => $u['id'],
            'agent_id' => $agent ?? ($u['role'] === 'sales' ? $u['id'] : null),
          ],
        );
        audit('enquiry_add', 'enquiry', $id, ['source' => $src]);
      }
      return ['ok' => true, 'id' => $id];
    },
  ],
  'enquiries.delete' => [
    'POST',
    function ($in) {
      require_user('manager');
      $id = int_in($in, 'id');
      update('enquiries', ['deleted_at' => date('Y-m-d H:i:s')], 'id = ?', [$id]);
      audit('enquiry_delete', 'enquiry', $id);
      return ['ok' => true];
    },
  ],

  /* ---------- financiers (CF-05) ---------- */
  'finance.receive' => [
    'POST',
    function ($in) {
      $u = require_user('manager');
      $s = load_sale(int_in($in, 'sale_id'));
      if ($s['type'] !== 'bank') {
        fail('This is not a bank-financed sale.');
      }
      $amt = money_in($in, 'amount', true, false);
      $date = date_in($in, 'date', false) ?? today();
      if ($date > today()) {
        fail('The date cannot be in the future.');
      }
      $pid = add_payment(
        [
          'sale_id' => $s['id'],
          'date' => $date,
          'amount' => $amt,
          'method' => 'financier',
          'reference' => str_in($in, 'reference', 60),
          'note' => 'From ' . ($s['bank'] ?: 'the financier'),
          'created_by' => $u['id'],
        ] + ($appr = approval_for($u)),
      );
      if ($appr['approval'] === 'approved') {
        after_payment(['sale_id' => $s['id'], 'loan_id' => null]);
      }
      audit('finance_received', 'sale', (int) $s['id'], [
        'payment' => $pid,
        'amount' => $amt,
        'approval' => $appr['approval'],
      ]);
      return ['ok' => true, 'pending' => $appr['approval'] === 'pending'];
    },
  ],
  'finance.edit' => [
    'POST',
    function ($in) {
      require_user('manager');
      $s = load_sale(int_in($in, 'sale_id'));
      if ($s['type'] !== 'bank') {
        fail('This is not a bank-financed sale.');
      }
      update(
        'sales',
        [
          'bank' => str_in($in, 'bank', 60, true),
          'finance_ref' => str_in($in, 'finance_ref', 60),
          'finance_amount' =>
            isset($in['finance_amount']) && $in['finance_amount'] !== ''
              ? money_in($in, 'finance_amount')
              : null,
        ],
        'id = ?',
        [$s['id']],
      );
      audit('finance_edit', 'sale', (int) $s['id']);
      return ['ok' => true];
    },
  ],

  /* ---------- loan charges and logbook release (A-05, BP-006) ---------- */
  'loans.charge' => [
    'POST',
    function ($in) {
      $u = require_user('manager');
      $l = row('SELECT * FROM loans WHERE id = ?', [int_in($in, 'loan_id')]);
      if (!$l) {
        fail('Loan not found.', 404);
      }
      if ($l['status'] !== 'active') {
        fail('This loan is closed.');
      }
      $kind = ($in['kind'] ?? 'penalty') === 'fee' ? 'fee' : 'penalty';
      $amt = money_in($in, 'amount', true, false);
      $id = insert(
        'loan_charges',
        [
          'loan_id' => $l['id'],
          'date' => date_in($in, 'date', false) ?? today(),
          'kind' => $kind,
          'amount' => $amt,
          'note' => str_in($in, 'note', 200),
          'created_by' => $u['id'],
        ] + ($appr = approval_for($u)),
      );
      audit('loan_charge', 'loan', (int) $l['id'], [
        'charge' => $id,
        'amount' => $amt,
        'kind' => $kind,
      ]);
      return ['ok' => true, 'pending' => $appr['approval'] === 'pending'];
    },
  ],
  'loans.release' => [
    'POST',
    function ($in) {
      $u = require_user('manager');
      $l = row('SELECT * FROM loans WHERE id = ?', [int_in($in, 'id')]);
      if (!$l) {
        fail('Loan not found.', 404);
      }
      if ($l['status'] !== 'cleared') {
        fail('Release the logbook or vehicle after the loan is fully paid (cleared).');
      }
      if ($l['released_at']) {
        fail('Already released.');
      }
      update(
        'loans',
        [
          'released_at' => date('Y-m-d H:i:s'),
          'released_to' => str_in($in, 'released_to', 120, true),
          'released_by' => $u['id'],
          'logbook_held' => 0,
        ],
        'id = ?',
        [$l['id']],
      );
      audit('loan_release', 'loan', (int) $l['id'], ['to' => $in['released_to'] ?? '']);
      return ['ok' => true];
    },
  ],

  /* ---------- yard expenses ---------- */
  'expenses.add' => [
    'POST',
    function ($in) {
      $u = require_user('manager');
      $cat = (string) ($in['category'] ?? '');
      if (!in_array($cat, EXPENSE_TYPES, true)) {
        fail('Choose the type of expense.');
      }
      $id = insert(
        'expenses',
        [
          'date' => date_in($in, 'date', false) ?? today(),
          'category' => $cat,
          'description' => str_in($in, 'description', 200),
          'amount' => money_in($in, 'amount', true, false),
          'created_by' => $u['id'],
        ] + ($appr = approval_for($u)),
      );
      audit('expense_add', 'expense', $id, [
        'amount' => $in['amount'],
        'approval' => $appr['approval'],
      ]);
      return ['ok' => true, 'pending' => $appr['approval'] === 'pending'];
    },
  ],
  'expenses.delete' => [
    'POST',
    function ($in) {
      require_user('manager');
      $id = int_in($in, 'id');
      update('expenses', ['deleted_at' => date('Y-m-d H:i:s')], 'id = ?', [$id]);
      audit('expense_delete', 'expense', $id);
      return ['ok' => true];
    },
  ],

  /* ---------- staff, settings, activity ---------- */
  'users.list' => [
    'GET',
    function () {
      require_user('owner');
      return rows(
        "SELECT u.id, u.name, u.email, u.phone, u.role, u.active, u.last_login, u.created_at, (u.password_hash = '') AS pending,
           (SELECT MAX(r.created_at) FROM password_resets r WHERE r.user_id = u.id AND r.purpose = 'invite') AS invited_at
         FROM users u ORDER BY u.id",
      );
    },
  ],
  /* E-mail a user a one-time link to set their password: a new invitation for someone who has
     not set one yet, otherwise a reset link (their current password works until they use it). */
  /* Who must confirm a password change with an e-mailed code: off, managers (owner and yard
     manager) or all users. */
  'settings.pw_code' => [
    'POST',
    function ($in) {
      require_user('owner');
      $v = (string) ($in['mode'] ?? '');
      if (!in_array($v, ['off', 'managers', 'all'], true)) {
        fail('Choose who needs a code.');
      }
      set_setting('pw_code', $v);
      audit('settings_pw_code', null, null, ['mode' => $v]);
      return ['ok' => true];
    },
  ],
  'users.send_link' => [
    'POST',
    function ($in) {
      $me = require_user('owner');
      $u = row('SELECT id, password_hash FROM users WHERE id = ?', [int_in($in, 'id')]);
      if (!$u) {
        fail('User not found.', 404);
      }
      $purpose = $u['password_hash'] === '' ? 'invite' : 'reset';
      password_link_mail((int) $u['id'], $purpose, (string) $me['name']);
      return ['ok' => true, 'purpose' => $purpose];
    },
  ],
  'users.save' => [
    'POST',
    function ($in) {
      $me = require_user('owner');
      $id = int_in($in, 'id', false);
      $role = (string) ($in['role'] ?? 'sales');
      if (!isset(ROLES[$role])) {
        fail('Choose a role.');
      }
      $email = strtolower((string) str_in($in, 'email', 190, true));
      if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        fail('Enter a valid email address.');
      }
      if (val('SELECT id FROM users WHERE email = ? AND id <> ?', [$email, (int) $id])) {
        fail('Another account already uses that email.');
      }
      $data = [
        'name' => str_in($in, 'name', 120, true),
        'email' => $email,
        'phone' => phone_ok(str_in($in, 'phone', 30), 'phone number'),
        'role' => $role,
        'active' => !empty($in['active']) || !$id ? 1 : 0,
      ];
      if ($id && $id === $me['id'] && ($role !== 'owner' || !$data['active'])) {
        fail('You cannot change your own role or switch off your own account.');
      }
      $pass = (string) ($in['password'] ?? '');
      $byLink = !$id && ($in['pw_mode'] ?? '') === 'link';
      if ($byLink && !mail_ready()) {
        fail('E-mail is not set up on the server. Set a first password instead.', 503);
      }
      if ($pass === '' && !$id && !$byLink) {
        fail('Set a first password for the new account.');
      }
      if ($byLink) {
        $pass = '';
      }
      if ($pass !== '') {
        check_password_strength($pass);
      }
      $isNew = !$id;
      if ($byLink) {
        // the account and its invitation e-mail go together: no e-mail, no account
        $id = tx(function () use ($data, $me) {
          $nid = insert('users', $data + ['password_hash' => '']);
          password_link_mail($nid, 'invite', (string) $me['name']);
          return $nid;
        });
      } elseif ($id) {
        update('users', $data, 'id = ?', [$id]);
      } else {
        $id = insert('users', $data + ['password_hash' => '']);
      }
      if ($pass !== '') {
        // a password set by the owner for someone else must be changed at their next login
        $other = $id !== $me['id'];
        set_password($id, $pass, $other);
        if (!$isNew) {
          password_changed_mail($id, $other ? 'owner' : 'self', (string) $me['name']);
        }
      }
      audit($id ? 'user_save' : 'user_add', 'user', $id, [
        'role' => $role,
        'active' => $data['active'],
      ]);
      return ['ok' => true, 'id' => $id, 'invited' => $byLink];
    },
  ],
  'settings.save' => [
    'POST',
    function ($in) {
      require_user('owner');
      set_setting('business_name', str_in($in, 'business_name', 120, true));
      foreach (['location' => 120, 'phone' => 60, 'pay_details' => 300] as $k => $max) {
        set_setting($k, str_in($in, $k, $max));
      }
      $rate = (float) ($in['credit_rate'] ?? 0);
      if ($rate < 0 || $rate > 20) {
        fail('Check the default interest rate.');
      }
      $dep = (float) ($in['min_deposit'] ?? 0);
      if ($dep < 0 || $dep > 100) {
        fail('Check the minimum deposit.');
      }
      $hold = (int) ($in['hold_days'] ?? 7);
      if ($hold < 1 || $hold > 60) {
        fail('Check the number of days a reservation is held.');
      }
      set_setting('credit_rate', (string) $rate);
      set_setting('min_deposit', (string) $dep);
      set_setting('hold_days', (string) $hold);
      $pen = (float) ($in['loan_penalty_rate'] ?? 0);
      if ($pen < 0 || $pen > 30) {
        fail('Check the late penalty rate.');
      }
      $gr = (int) ($in['loan_grace_days'] ?? 0);
      if ($gr < 0 || $gr > 90) {
        fail('Check the grace days.');
      }
      set_setting('loan_penalty_rate', (string) $pen);
      set_setting('loan_grace_days', (string) $gr);
      audit('settings_update');
      return ['ok' => true];
    },
  ],
  'audit.list' => [
    'GET',
    function ($in) {
      require_user('owner');
      return [
        'items' => rows(
          'SELECT a.created_at, a.action, a.entity, a.entity_id, a.details, u.name FROM audit_log a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 300',
        ),
        'seed_issues' => json_decode((string) setting('seed_issues', '[]'), true) ?: [],
      ];
    },
  ],
];
