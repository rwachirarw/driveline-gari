<?php
declare(strict_types=1);

/* Inventory routes (Figma "Inventory", Nov 2026): inspections, vehicle photos by angle and status
   changes. Same shape as routes.php: 'name' => [HTTP method, handler].

   Car statuses: prep (shown as Pending Inspection), available, reserved, sold, unavailable,
   withdrawn. Sold is set by the Sales module only. A car becomes Available only after an
   inspection that passed. */

const INSPECTION_CONDITIONS = ['excellent' => 'Excellent', 'good' => 'Good', 'fair' => 'Fair', 'poor' => 'Poor'];
const INSPECTION_ITEMS = [
  'wheel' => ['Wheel Check', ['available', 'not_available']],
  'spanner' => ['Wheel Spanner', ['available', 'not_available']],
  'spare' => ['Spare Wheel', ['available', 'not_available']],
  'battery' => ['Battery', ['good', 'fair', 'faulty']],
  'radio' => ['Radio', ['normal', 'screen', 'screen_normal', 'double_screen', 'system']],
  'logbook' => ['Logbook', ['with_us', 'not_received']],
];
const PHOTO_ANGLES = ['front', 'back', 'left', 'right', 'interior', 'engine'];
const CAR_STATUS_SET = ['available', 'reserved', 'unavailable', 'withdrawn'];

function inspection_ref(int $id): string
{
  return 'INS-' . str_pad((string) $id, 5, '0', STR_PAD_LEFT);
}
/** Passed when the overall condition is Good or better and nothing on the checklist is missing
    or faulty; otherwise it needs attention. */
function inspection_result(string $condition, array $check): string
{
  if (!in_array($condition, ['excellent', 'good'], true)) {
    return 'attention';
  }
  foreach (['wheel', 'spanner', 'spare'] as $k) {
    if (($check[$k] ?? '') === 'not_available') {
      return 'attention';
    }
  }
  return ($check['battery'] ?? '') === 'faulty' ? 'attention' : 'passed';
}
function latest_inspection(int $carId): ?array
{
  return row(
    'SELECT * FROM inspections WHERE car_id = ? AND deleted_at IS NULL ORDER BY date DESC, id DESC LIMIT 1',
    [$carId],
  );
}
function log_car_status(int $carId, ?string $from, string $to, string $date, ?string $remarks, int $by): void
{
  insert('car_status_log', [
    'car_id' => $carId,
    'from_status' => $from,
    'to_status' => $to,
    'date' => $date,
    'remarks' => $remarks,
    'created_by' => $by,
  ]);
}

return [
  /* Save an inspection. The car's odometer, condition and logbook status follow it. */
  'inspections.save' => [
    'POST',
    function ($in) {
      $u = require_user('manager');
      $c = car_or_fail(int_in($in, 'car_id'));
      if ($c['status'] === 'sold') {
        fail('This vehicle has been sold. Sold vehicles are not inspected.');
      }
      $date = date_in($in, 'date');
      if ($date > today()) {
        fail('The inspection date cannot be in the future.');
      }
      $inspector = int_in($in, 'inspector_id');
      if (!row('SELECT id FROM users WHERE id = ? AND active = 1', [$inspector])) {
        fail('Choose the inspector.');
      }
      $odo = preg_replace('/[^\d]/', '', (string) ($in['odometer'] ?? ''));
      if ($odo === '') {
        fail('Enter the odometer reading.');
      }
      $odo = (int) $odo;
      if ($odo > 2000000) {
        fail('Check the odometer reading.');
      }
      $cond = (string) ($in['condition'] ?? '');
      if (!isset(INSPECTION_CONDITIONS[$cond])) {
        fail('Choose the overall vehicle condition.');
      }
      $raw = is_array($in['checklist'] ?? null) ? $in['checklist'] : [];
      $check = [];
      foreach (INSPECTION_ITEMS as $k => [$label, $opts]) {
        $v = (string) ($raw[$k] ?? '');
        if (!in_array($v, $opts, true)) {
          fail("Choose the condition of: $label.");
        }
        $check[$k] = $v;
      }
      if ($check['logbook'] === 'with_us' && empty($c['logbook_file'])) {
        fail('Attach a copy of the logbook. It is required when the logbook is marked "With Us".');
      }
      $notes = str_in($in, 'notes', 1000);
      $result = inspection_result($cond, $check);
      return tx(function () use ($u, $c, $date, $inspector, $odo, $cond, $check, $notes, $result) {
        $id = insert('inspections', [
          'car_id' => $c['id'],
          'date' => $date,
          'inspector_id' => $inspector,
          'odometer' => $odo,
          'condition_grade' => $cond,
          'notes' => $notes,
          'checklist' => json_encode($check),
          'result' => $result,
          'created_by' => $u['id'],
        ]);
        update(
          'cars',
          [
            'mileage' => $odo,
            'condition_grade' => $cond,
            'logbook_status' => $check['logbook'],
            'inspection' => json_encode($check),
            'updated_at' => date('Y-m-d H:i:s'),
          ],
          'id = ?',
          [$c['id']],
        );
        audit('inspection', 'car', (int) $c['id'], ['ref' => inspection_ref($id), 'result' => $result]);
        return ['ok' => true, 'id' => $id, 'ref' => inspection_ref($id), 'result' => $result];
      });
    },
  ],

  /* A photo for one angle (front, back, left, right, interior, engine); replaces that angle's photo. */
  'inspections.photo' => [
    'POST',
    function ($in) {
      require_user('manager');
      $c = car_or_fail(int_in($in, 'car_id'));
      $angle = (string) ($in['angle'] ?? '');
      if (!in_array($angle, PHOTO_ANGLES, true)) {
        fail('Unknown photo angle.');
      }
      $f = $_FILES['file'] ?? null;
      if (!$f || $f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) {
        fail('The photo did not upload. Please try again.');
      }
      if ($f['size'] > 5 * 1024 * 1024) {
        fail('Each photo can be up to 5 MB.');
      }
      $old = rows('SELECT * FROM car_photos WHERE car_id = ? AND angle = ?', [$c['id'], $angle]);
      $id = save_car_photo((int) $c['id'], $f['tmp_name']);
      update('car_photos', ['angle' => $angle, 'sort' => array_search($angle, PHOTO_ANGLES, true)], 'id = ?', [$id]);
      foreach ($old as $p) {
        q('DELETE FROM car_photos WHERE id = ?', [$p['id']]);
        delete_photo_files($p);
      }
      audit('photo_angle', 'car', (int) $c['id'], ['angle' => $angle]);
      return ['ok' => true, 'id' => $id];
    },
  ],

  /* Change a car's status (Update Vehicle Status). */
  'cars.set_status' => [
    'POST',
    function ($in) {
      $u = require_user('manager');
      $c = car_or_fail(int_in($in, 'car_id'));
      $to = (string) ($in['status'] ?? '');
      if ($c['status'] === 'sold') {
        fail('Sold vehicles cannot be updated.');
      }
      if ($to === 'sold') {
        fail('A vehicle is marked Sold from the Sales module.');
      }
      if (!in_array($to, CAR_STATUS_SET, true)) {
        fail('Choose the new status.');
      }
      if ($to === $c['status']) {
        fail('The vehicle already has this status.');
      }
      $date = date_in($in, 'date');
      if ($date > today()) {
        fail('The status date cannot be in the future.');
      }
      $remarks = str_in($in, 'remarks', 500);
      if ($to === 'available') {
        $last = latest_inspection((int) $c['id']);
        if (!$last) {
          fail('Inspect the vehicle first. A vehicle becomes Available after it passes inspection.');
        }
        if ($last['result'] !== 'passed') {
          fail('The last inspection found problems (' . inspection_ref((int) $last['id']) . '). Fix them and inspect again first.');
        }
      }
      if ($to === 'withdrawn' && ($c['ownership'] ?? 'yard') === 'yard') {
        fail('Only a third-party owner can withdraw a vehicle. This one is yard-owned.');
      }
      if ($to === 'reserved' && !$remarks) {
        fail('Add a remark saying who the vehicle is reserved for.');
      }
      tx(function () use ($u, $c, $to, $date, $remarks) {
        update(
          'cars',
          ['status' => $to, 'status_date' => $date, 'status_note' => $remarks, 'updated_at' => date('Y-m-d H:i:s')],
          'id = ?',
          [$c['id']],
        );
        log_car_status((int) $c['id'], $c['status'], $to, $date, $remarks, (int) $u['id']);
        audit('car_status', 'car', (int) $c['id'], ['from' => $c['status'], 'to' => $to]);
      });
      return ['ok' => true];
    },
  ],
];
