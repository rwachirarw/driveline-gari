<?php
declare(strict_types=1);

/* Car yard rules: what a sale or loan is owed, what has been paid, and instalments that are behind. */

const BODIES = ['hatch', 'sedan', 'wagon', 'suv', 'pickup', 'van'];
const PAY_METHODS = [
  'mpesa' => 'M-Pesa',
  'bank' => 'Bank transfer',
  'cash' => 'Cash',
  'cheque' => 'Cheque',
  'financier' => 'Paid by financier',
  'tradein' => 'Trade-in',
  'before' => 'Paid before the system',
];
const COST_TYPES = [
  'Buying commission',
  'Service & oil',
  'Tyres',
  'Body work & paint',
  'Detailing',
  'Mechanical repair',
  'Battery',
  'NTSA transfer & inspection',
  'Advertising',
  'Other',
];
const EXPENSE_TYPES = [
  'Yard rent',
  'Salaries',
  'Advertising',
  'Electricity & water',
  'Security',
  'Transport',
  'Licences & permits',
  'Other',
];
const MPESA_MAX = 250000;
const LOGBOOK_STATUS = [
  'with_us' => 'With us',
  'not_received' => 'Not yet received',
  'in_process' => 'In process',
  'released' => 'Released to buyer',
];
const OWNERSHIP = [
  'yard' => 'Yard-owned',
  'consignment' => 'Third-party owned',
];
const ENQ_SOURCES = [
  'tiktok' => 'TikTok',
  'whatsapp' => 'WhatsApp',
  'facebook' => 'Facebook',
  'instagram' => 'Instagram',
  'jiji' => 'Jiji',
  'walkin' => 'Walk-in',
  'call' => 'Phone call',
  'referral' => 'Referral',
  'website' => 'Website',
  'other' => 'Other',
];
const ENQ_STATUS = [
  'new' => 'New',
  'contacted' => 'Contacted',
  'test_drive' => 'Test drive',
  'negotiating' => 'Negotiating',
  'won' => 'Bought',
  'lost' => 'Lost',
];
const INSPECTION_KEYS = [
  'wheel_check',
  'wheel_spanner',
  'spare_wheel',
  'additional_spare',
  'battery',
  'radio',
];

function add_months(string $date, int $n): string
{
  $d = new DateTime($date);
  $day = (int) $d->format('j');
  $d->modify('first day of this month')->modify("+$n months");
  $last = (int) $d->format('t');
  $d->setDate((int) $d->format('Y'), (int) $d->format('n'), min($day, $last));
  return $d->format('Y-m-d');
}

/** Credit terms: flat monthly rate on the amount financed. */
function credit_terms(float $amount, int $months, float $rate): array
{
  $interest = round((($amount * $rate) / 100) * $months, -2);
  $monthly = $months > 0 ? round(($amount + $interest) / $months, -2) : 0;
  return ['interest' => $interest, 'monthly' => $monthly];
}

/** Adds paid, payable, balance and the instalment schedule to a sale row (with its payments). */
/** Approval stamp for something a user records: the owner's own entries are approved at once. */
function approval_for(array $u): array
{
  return $u['role'] === 'owner'
    ? ['approval' => 'approved', 'approved_by' => $u['id'], 'approved_at' => date('Y-m-d H:i:s')]
    : ['approval' => 'pending'];
}
function sale_figures(array $s): array
{
  $paid = 0.0;
  $pending = 0.0;
  foreach ($s['payments'] as $p) {
    if (($p['approval'] ?? 'approved') === 'approved') {
      $paid += (float) $p['amount'];
    } else {
      $pending += (float) $p['amount'];
    }
  }
  $s['pending'] = round($pending, 2);
  $interest = (float) ($s['credit_interest'] ?? 0);
  $payable =
    $s['price'] !== null
      ? (float) $s['price'] + ($s['type'] === 'credit' ? $interest : 0)
      : ($s['type'] === 'credit' && $s['credit_amount'] !== null
        ? (float) $s['credit_amount'] + $interest
        : null);
  $s['paid'] = round($paid, 2);
  $s['payable'] = $payable;
  $s['balance'] = $payable === null ? null : round(max(0, $payable - $paid), 2);
  $s['sched'] = null;
  if ($s['type'] === 'credit' && !$s['reserved'] && $s['credit_amount'] !== null) {
    $credit = (float) $s['credit_amount'] + $interest;
    $upfront = $s['price'] !== null ? (float) $s['price'] - (float) $s['credit_amount'] : 0;
    $creditPaid = max(0, $paid - $upfront);
    $months = (int) $s['credit_months'];
    $monthly = (float) $s['credit_monthly'];
    $sched = [
      'credit' => $credit,
      'credit_paid' => round(min($creditPaid, $credit), 2),
      'due_count' => 0,
      'arrears' => 0,
      'next' => null,
      'overdue_days' => 0,
      'done' => $creditPaid + 0.5 >= $credit,
      'dues' => [],
    ];
    if ($s['credit_start'] && $months > 0 && $monthly > 0) {
      $today = today();
      for ($i = 1; $i <= $months; $i++) {
        $sched['dues'][] = add_months($s['credit_start'], $i);
      }
      $sched['due_count'] = count(array_filter($sched['dues'], fn($d) => $d <= $today));
      $expected = min($credit, $sched['due_count'] * $monthly);
      $sched['arrears'] = round(max(0, $expected - $creditPaid), 2);
      $paidN = (int) floor(($creditPaid + 0.5) / $monthly);
      $sched['next'] = $sched['done'] ? null : $sched['dues'][$paidN] ?? end($sched['dues']);
      if ($sched['arrears'] > 0 && isset($sched['dues'][$paidN])) {
        $sched['overdue_days'] = max(
          0,
          (int) ((strtotime($today) - strtotime($sched['dues'][$paidN])) / 86400),
        );
      }
    }
    if (!$s['balance_known']) {
      $sched['arrears'] = 0;
      $sched['overdue_days'] = 0;
    } // balance from the old sheet not confirmed yet
    $s['sched'] = $sched;
  }
  // commission: agreed per sale; payable once the sale is approved and fully paid
  $s['commission_amount'] =
    isset($s['commission_amount']) && $s['commission_amount'] !== null
      ? (float) $s['commission_amount']
      : null;
  $s['commission_paid'] =
    isset($s['commission_paid']) && $s['commission_paid'] !== null
      ? (float) $s['commission_paid']
      : null;
  $st = 'none';
  if ($s['commission_amount']) {
    if ($s['commission_paid'] !== null) {
      $st = ($s['commission_approval'] ?? 'approved') === 'pending' ? 'paid_pending' : 'paid';
    } elseif (
      ($s['approval'] ?? 'approved') === 'approved' &&
      !$s['reserved'] &&
      $s['balance'] !== null &&
      $s['balance'] <= 0
    ) {
      $st = 'payable';
    } else {
      $st = 'agreed';
    }
  }
  $s['commission_status'] = $st;
  if ($s['type'] === 'bank' && !$s['reserved']) {
    $fin = 0.0;
    foreach ($s['payments'] as $p) {
      if ($p['method'] === 'financier' && ($p['approval'] ?? 'approved') === 'approved') {
        $fin += (float) $p['amount'];
      }
    }
    $exp =
      isset($s['finance_amount']) && $s['finance_amount'] !== null
        ? (float) $s['finance_amount']
        : null;
    $s['finance_received'] = round($fin, 2);
    $s['finance_due'] =
      $exp === null ? null : round(max(0, min($exp - $fin, $s['balance'] ?? 0)), 2);
  }
  // Figma Sales Records: one status and the date the next money is due
  $s['ref'] = sale_ref((int) $s['id'], $s['date'] ?? null);
  $due = null;
  if ($s['type'] === 'credit' && $s['sched']) {
    $due = $s['sched']['next'];
  } elseif ($s['type'] === 'cash') {
    $due = $s['balance_due'] ?? null;
  }
  $s['next_due'] = ($s['balance'] ?? 0) > 0 ? $due : null;
  $late = ($s['balance'] ?? 0) > 0 && (
    ($s['type'] === 'credit' && $s['sched'] && $s['sched']['arrears'] > 0) ||
    ($s['type'] === 'cash' && !empty($s['balance_due']) && $s['balance_due'] < today())
  );
  $s['pay_status'] = $s['reserved'] ? 'reserved' : ($s['balance'] === null ? 'unknown' : ($s['balance'] <= 0 ? 'paid' : ($late ? 'overdue' : 'partial')));
  $s['agreement_file'] = !empty($s['agreement_file']);
  $s['agreement_gen'] = agreement_gen_out($s['agreement_gen'] ?? null);
  return $s;
}
function loan_figures(array $l): array
{
  $paid = 0.0;
  $pending = 0.0;
  foreach ($l['payments'] as $p) {
    if (($p['approval'] ?? 'approved') === 'approved') {
      $paid += (float) $p['amount'];
    } else {
      $pending += (float) $p['amount'];
    }
  }
  $charges = 0.0;
  $penalties = 0.0;
  foreach ($l['charges'] ?? [] as $c) {
    if (($c['approval'] ?? 'approved') === 'approved') {
      $charges += (float) $c['amount'];
      if ($c['kind'] === 'penalty') {
        $penalties += (float) $c['amount'];
      }
    }
  }
  $l['paid'] = round($paid, 2);
  $l['pending'] = round($pending, 2);
  $l['charged'] = round($charges, 2);
  $l['payable'] = round((float) $l['amount'] + (float) $l['interest'] + $charges, 2);
  $l['balance'] = round(max(0, $l['payable'] - $paid), 2);
  $today = today();
  $active = $l['status'] === 'active' && $l['balance'] > 0;
  // monthly schedule (optional): equal monthly amounts from the loan date
  $l['sched'] = null;
  $lateFrom = null;
  $lateAmount = 0.0;
  $months = (int) ($l['months'] ?? 0);
  $base = (float) $l['amount'] + (float) $l['interest'];
  if (($l['repay'] ?? 'once') === 'monthly' && $months > 0 && $l['date']) {
    $monthly = round($base / $months, -2);
    $dues = [];
    for ($i = 1; $i <= $months; $i++) {
      $dues[] = add_months($l['date'], $i);
    }
    $dueN = count(array_filter($dues, fn($d) => $d <= $today));
    $arrears = round(max(0, min($base, $dueN * $monthly) - $paid), 2);
    $paidN = (int) floor(($paid + 0.5) / max(1, $monthly));
    $l['sched'] = [
      'monthly' => $monthly,
      'dues' => $dues,
      'due_count' => $dueN,
      'arrears' => $active ? $arrears : 0,
      'next' => $active ? $dues[$paidN] ?? end($dues) : null,
    ];
    if ($active && $arrears > 0 && isset($dues[$paidN])) {
      $lateFrom = $dues[$paidN];
      $lateAmount = $arrears;
    }
  } elseif ($active && $l['due_date'] && $l['due_date'] < $today) {
    $lateFrom = $l['due_date'];
    $lateAmount = $l['balance'];
  }
  if (!$l['balance_known']) {
    $lateFrom = null;
  }
  $l['overdue'] = $lateFrom !== null;
  $l['overdue_days'] = $lateFrom ? (int) ((strtotime($today) - strtotime($lateFrom)) / 86400) : 0;
  // suggested penalty: rate % a month on the late amount, for each started month after the grace days, less penalties already charged
  $rate = (float) setting('loan_penalty_rate', '0');
  $grace = (int) setting('loan_grace_days', '0');
  $late = $l['overdue_days'] - $grace;
  $l['penalty_suggested'] =
    $rate > 0 && $late > 0
      ? max(0, round((($lateAmount * $rate) / 100) * (int) ceil($late / 30), -2) - $penalties)
      : 0;
  return $l;
}

function car_name(array $c): string
{
  return trim(
    ($c['year'] ? $c['year'] . ' ' : '') . ($c['make'] ? $c['make'] . ' ' : '') . $c['model'],
  );
}

function payments_for(string $col, array $ids): array
{
  $by = [];
  if (!$ids) {
    return $by;
  }
  $in = implode(',', array_map('intval', $ids));
  foreach (
    rows(
      "SELECT id, sale_id, loan_id, date, amount, method, reference, note, created_by, created_at, approval, late_fee, received_by, proof_name, (proof_file IS NOT NULL) AS has_proof FROM payments WHERE voided_at IS NULL AND $col IN ($in) ORDER BY date, id",
    )
    as $p
  ) {
    $p['amount'] = (float) $p['amount'];
    $p['late_fee'] = $p['late_fee'] === null ? null : (float) $p['late_fee'];
    $p['has_proof'] = (bool) $p['has_proof'];
    $p['ref'] = receipt_ref((int) $p['id']);
    $by[(int) $p[$col]][] = $p;
  }
  return $by;
}
function load_sale(int $id): array
{
  $s = row('SELECT * FROM sales WHERE id = ? AND voided_at IS NULL', [$id]);
  if (!$s) {
    fail('Sale not found.', 404);
  }
  $s['payments'] = payments_for('sale_id', [$id])[$id] ?? [];
  return sale_figures(cast_sale($s));
}
function cast_sale(array $s): array
{
  foreach (
    [
      'price',
      'credit_amount',
      'credit_rate',
      'credit_interest',
      'credit_monthly',
      'trade_in_value',
      'finance_amount',
    ]
    as $k
  ) {
    $s[$k] = $s[$k] === null ? null : (float) $s[$k];
  }
  foreach (['id', 'car_id', 'agent_id', 'trade_in_car', 'credit_months'] as $k) {
    $s[$k] = $s[$k] === null ? null : (int) $s[$k];
  }
  $s['reserved'] = (bool) $s['reserved'];
  $s['legacy'] = (bool) $s['legacy'];
  $s['balance_known'] = (bool) $s['balance_known'];
  return $s;
}

/** Everything the app shows, in one go. A yard has a few hundred cars at most. */
/** Reservations end on their Reserved Until date: an unsold car still Reserved after that day goes
    back to Available, with a line in its status history. Runs whenever the app loads its data. */
function expire_reservations(): void
{
  $due = rows(
    "SELECT id, reserved_for, reserved_until FROM cars WHERE status = 'reserved' AND reserved_until IS NOT NULL
     AND reserved_until < ? AND deleted_at IS NULL",
    [today()],
  );
  foreach ($due as $c) {
    tx(function () use ($c) {
      update(
        'cars',
        ['status' => 'available', 'status_date' => today(), 'status_note' => null, 'reserved_for' => null, 'reserved_until' => null],
        'id = ? AND status = ?',
        [$c['id'], 'reserved'],
      );
      insert('car_status_log', [
        'car_id' => $c['id'],
        'from_status' => 'reserved',
        'to_status' => 'available',
        'date' => today(),
        'remarks' => 'Reservation for ' . $c['reserved_for'] . ' ended on ' . date('j M Y', strtotime($c['reserved_until'])),
        'created_by' => null,
      ]);
    });
  }
}

function app_state(array $u): array
{
  expire_reservations();
  $mgr = sees_costs($u);
  $cars = rows(
    'SELECT c.*, lu.name AS logbook_by_name FROM cars c LEFT JOIN users lu ON lu.id = c.logbook_uploaded_by
     WHERE c.deleted_at IS NULL ORDER BY COALESCE(c.in_date, DATE(c.created_at)) DESC, c.id DESC',
  );
  $photos = [];
  foreach (rows('SELECT id, car_id, file, thumb, angle FROM car_photos ORDER BY car_id, sort, id') as $p) {
    $photos[(int) $p['car_id']][] = [
      'id' => (int) $p['id'],
      'url' => 'uploads/' . $p['file'],
      'thumb' => 'uploads/' . $p['thumb'],
      'angle' => $p['angle'] ?? null,
    ];
  }
  $costs = [];
  if ($mgr) {
    foreach (
      rows(
        'SELECT id, car_id, date, category, description, amount FROM car_costs WHERE deleted_at IS NULL ORDER BY date, id',
      )
      as $c
    ) {
      $c['amount'] = (float) $c['amount'];
      $costs[(int) $c['car_id']][] = $c;
    }
  }
  $payouts = [];
  if ($mgr) {
    foreach (
      rows(
        'SELECT x.id, x.car_id, x.date, x.amount, x.method, x.reference, x.note, x.approval, u.name AS by_name FROM car_payouts x LEFT JOIN users u ON u.id = x.created_by WHERE x.voided_at IS NULL ORDER BY x.date, x.id',
      )
      as $x
    ) {
      $x['amount'] = (float) $x['amount'];
      $x['id'] = (int) $x['id'];
      $payouts[(int) $x['car_id']][] = $x;
    }
  }
  $outCars = [];
  foreach ($cars as $c) {
    $id = (int) $c['id'];
    $o = [
      'id' => $id,
      'plate' => $c['plate'],
      'make' => $c['make'],
      'model' => $c['model'],
      'body' => $c['body'],
      'year' => $c['year'] === null ? null : (int) $c['year'],
      'mileage' => $c['mileage'] === null ? null : (int) $c['mileage'],
      'cc' => $c['cc'] === null ? null : (int) $c['cc'],
      'fuel' => $c['fuel'],
      'gearbox' => $c['gearbox'],
      'color' => $c['color'],
      'chassis' => $c['chassis'],
      'source' => $c['source'],
      'ask' => $c['ask_price'] === null ? null : (float) $c['ask_price'],
      'floor' => $c['floor_price'] === null ? null : (float) $c['floor_price'],
      'status' => $c['status'],
      'in_date' => $c['in_date'],
      'sold_date' => $c['sold_date'],
      'featured' => (bool) $c['featured'],
      'inspection' => json_decode((string) $c['inspection'], true) ?: new stdClass(),
      'logbook' => $c['logbook'],
      'notes' => $c['notes'],
      'logbook_status' => $c['logbook_status'] ?? null,
      'created_at' => $c['created_at'],
      'stock_no' => $c['stock_no'] ?? null,
      'ownership' => $c['ownership'] ?? 'yard',
      'location' => $c['location'] ?? 'yard',
      'photos' => $photos[$id] ?? [],
      'status_note' => $c['status_note'] ?? null,
      'status_date' => $c['status_date'] ?? null,
      'condition' => $c['condition_grade'] ?? null,
      'reserved_for' => $c['reserved_for'] ?? null,
      'reserved_until' => $c['reserved_until'] ?? null,
      'updated_at' => $c['updated_at'] ?? null,
      // printed on the Sales Agreement, which sales staff generate on New Sale
      'logbook_no' => $c['logbook_no'] ?? null,
      'engine_no' => $c['engine_no'] ?? null,
    ];
    if ($mgr) {
      $o['buy'] = $c['buy_price'] === null ? null : (float) $c['buy_price'];
      $o['costs'] = $costs[$id] ?? [];
      $o['logbook_no'] = $c['logbook_no'] ?? null;
      $o['engine_no'] = $c['engine_no'] ?? null;
      $o['sourcing_id'] = isset($c['sourcing_id']) ? (int) $c['sourcing_id'] : null;
      $o['owner_id_no'] = $c['owner_id_no'] ?? null;
      $o['owner_name'] = $c['owner_name'] ?? null;
      $o['logbook_date'] = $c['logbook_date'] ?? null;
      $o['logbook_office'] = $c['logbook_office'] ?? null;
      $o['logbook_remarks'] = $c['logbook_remarks'] ?? null;
      foreach (['logbook_from', 'logbook_owner', 'logbook_storage', 'logbook_follow'] as $k) {
        $o[$k] = $c[$k] ?? null;
      }
      $o['logbook_by'] = isset($c['logbook_by']) ? (int) $c['logbook_by'] : null;
      $o['logbook_file'] = !empty($c['logbook_file']);
      $o['logbook_doc'] = empty($c['logbook_file'])
        ? null
        : [
          'name' => $c['logbook_file_name'] ?? null,
          'size' => isset($c['logbook_file_size']) ? (int) $c['logbook_file_size'] : null,
          'at' => $c['logbook_uploaded_at'] ?? null,
          'by' => $c['logbook_by_name'] ?? null,
          'pdf' => str_ends_with((string) $c['logbook_file'], '.pdf'),
        ];
      $o['seller_name'] = $c['seller_name'] ?? null;
      $o['seller_phone'] = $c['seller_phone'] ?? null;
      $o['agreement_file'] = !empty($c['agreement_file']);
      $o['seller_amount'] =
        isset($c['seller_amount']) && $c['seller_amount'] !== null
          ? (float) $c['seller_amount']
          : null;
      $o['payouts'] = $payouts[$id] ?? [];
    }
    $outCars[] = $o;
  }
  $sales = array_map(
    'cast_sale',
    rows(
      'SELECT * FROM sales WHERE voided_at IS NULL ORDER BY COALESCE(date, DATE(created_at)) DESC, id DESC',
    ),
  );
  $pay = payments_for('sale_id', array_column($sales, 'id'));
  foreach ($sales as &$s) {
    $s['payments'] = $pay[$s['id']] ?? [];
    $s = sale_figures($s);
    if (!$mgr && $s['agent_id'] !== $u['id']) {
      foreach (
        [
          'commission_amount',
          'commission_paid',
          'commission_paid_date',
          'commission_method',
          'commission_ref',
        ]
        as $k
      ) {
        $s[$k] = null;
      }
      $s['commission_status'] = 'hidden';
    }
  }
  unset($s);
  $out = [
    'customers' => customer_list(),
    'cfg' => settings_groups(),
    'heard_from' => HEARD_FROM,
    'kin_relations' => KIN_RELATIONS,
    'me' => $u,
    'today' => today(),
    'cars' => $outCars,
    'sales' => $sales,
    'users' => array_map(
      fn($x) => [
        'id' => (int) $x['id'],
        'name' => $x['name'],
        'role' => $x['role'],
        'active' => (bool) $x['active'],
      ],
      rows('SELECT id, name, role, active FROM users ORDER BY name'),
    ),
    'settings' => public_settings(),
    'logbook_status' => LOGBOOK_STATUS,
    'ownership' => OWNERSHIP,
    'locations' => VEHICLE_LOCATION,
    'approvals' => $u['role'] === 'owner' ? approvals_count() : 0,
    'cost_types' => COST_TYPES,
    'expense_types' => EXPENSE_TYPES,
    'pay_methods' => PAY_METHODS,
    'sees_costs' => $mgr,
  ];
  // logbook history (Logbook Tracking)
  $out['logbook_log'] = $mgr
    ? array_map(
      fn($x) => ['car_id' => (int) $x['car_id'], 'date' => $x['date'], 'status' => $x['status'], 'remarks' => $x['remarks'], 'by' => $x['name'], 'at' => $x['created_at']],
      rows('SELECT l.car_id, l.date, l.status, l.remarks, l.created_at, u.name FROM car_logbook_log l LEFT JOIN users u ON u.id = l.user_id ORDER BY l.id DESC LIMIT 3000'),
    )
    : [];
  // inventory: inspections and status changes (newest first)
  $out['inspections'] = array_map(
    fn($x) => [
      'id' => (int) $x['id'],
      'ref' => 'INS-' . str_pad((string) $x['id'], 5, '0', STR_PAD_LEFT),
      'car_id' => (int) $x['car_id'],
      'date' => $x['date'],
      'inspector_id' => $x['inspector_id'] === null ? null : (int) $x['inspector_id'],
      'inspector' => $x['inspector'],
      'odometer' => $x['odometer'] === null ? null : (int) $x['odometer'],
      'condition' => $x['condition_grade'],
      'notes' => $x['notes'],
      'checklist' => json_decode((string) $x['checklist'], true) ?: new stdClass(),
      'result' => $x['result'],
      'fuel_level' => $x['fuel_level'] ?? null,
      'created_at' => $x['created_at'],
      'created_by' => $x['created_name'] ?? null,
      'updated_at' => $x['updated_at'] ?? null,
      'updated_by' => $x['updated_name'] ?? null,
    ],
    rows(
      'SELECT i.*, u.name AS inspector, cu.name AS created_name, uu.name AS updated_name FROM inspections i
       LEFT JOIN users u ON u.id = i.inspector_id LEFT JOIN users cu ON cu.id = i.created_by LEFT JOIN users uu ON uu.id = i.updated_by
       WHERE i.deleted_at IS NULL ORDER BY i.date DESC, i.id DESC LIMIT 2000',
    ),
  );
  $out['status_log'] = array_map(
    fn($x) => [
      'car_id' => (int) $x['car_id'],
      'from' => $x['from_status'],
      'to' => $x['to_status'],
      'date' => $x['date'],
      'remarks' => $x['remarks'],
      'by' => $x['by_name'],
      'at' => $x['created_at'],
    ],
    rows(
      'SELECT l.*, u.name AS by_name FROM car_status_log l LEFT JOIN users u ON u.id = l.created_by
       ORDER BY l.id DESC LIMIT 300',
    ),
  );
  if ($mgr) {
    $loans = rows(
      'SELECT * FROM loans WHERE approval <> "rejected" ORDER BY status = "active" DESC, COALESCE(date, DATE(created_at)) DESC, id DESC',
    );
    $lp = payments_for('loan_id', array_column($loans, 'id'));
    $lc = [];
    foreach (
      rows(
        'SELECT id, loan_id, date, kind, amount, note, approval FROM loan_charges WHERE voided_at IS NULL ORDER BY date, id',
      )
      as $c
    ) {
      $c['amount'] = (float) $c['amount'];
      $c['id'] = (int) $c['id'];
      $lc[(int) $c['loan_id']][] = $c;
    }
    $out['loans'] = array_map(function ($l) use ($lp, $lc) {
      foreach (['amount', 'rate', 'interest'] as $k) {
        $l[$k] = $l[$k] === null ? null : (float) $l[$k];
      }
      $l['id'] = (int) $l['id'];
      $l['months'] = $l['months'] === null ? null : (int) $l['months'];
      $l['balance_known'] = (bool) $l['balance_known'];
      $l['legacy'] = (bool) $l['legacy'];
      $l['logbook_held'] = (bool) $l['logbook_held'];
      $l['payments'] = $lp[$l['id']] ?? [];
      $l['charges'] = $lc[$l['id']] ?? [];
      return loan_figures($l);
    }, $loans);
    $out['expenses'] = array_map(
      fn($e) => [
        'id' => (int) $e['id'],
        'date' => $e['date'],
        'category' => $e['category'],
        'description' => $e['description'],
        'amount' => (float) $e['amount'],
        'approval' => $e['approval'] ?? 'approved',
      ],
      rows('SELECT * FROM expenses WHERE deleted_at IS NULL ORDER BY date DESC, id DESC'),
    );
  }
  if ($mgr) {
    $out['sourcings'] = sourcing_list();
    $out['sourcing_buyers'] = SOURCING_BUYER;
    $out['sourcing_transmissions'] = SOURCING_TRANSMISSIONS;
    $out['sourcing_void_reasons'] = SOURCING_VOID_REASONS;
    $out['sourcing_status'] = SOURCING_STATUS;
  }
  // enquiries: managers see all, sales people see their own and unassigned ones
  $eq = rows(
    'SELECT * FROM enquiries WHERE deleted_at IS NULL' .
      ($mgr ? '' : ' AND (agent_id IS NULL OR agent_id = ' . (int) $u['id'] . ')') .
      ' ORDER BY (status IN ("won","lost")), COALESCE(follow_up, date) , id DESC',
  );
  $out['enquiries'] = array_map(function ($e) {
    foreach (['id', 'car_id', 'agent_id', 'sale_id'] as $k) {
      $e[$k] = $e[$k] === null ? null : (int) $e[$k];
    }
    $e['budget'] = $e['budget'] === null ? null : (float) $e['budget'];
    return $e;
  }, $eq);
  $out['enq_sources'] = ENQ_SOURCES;
  $out['enq_status'] = ENQ_STATUS;
  return $out;
}
function public_settings(): array
{
  return [
    'business_name' => setting('business_name', 'Car yard'),
    'location' => setting('location', ''),
    'phone' => setting('phone', ''),
    'pay_details' => setting('pay_details', ''),
    'credit_rate' => (float) setting('credit_rate', '0'),
    'min_deposit' => (float) setting('min_deposit', '50'),
    'hold_days' => (int) setting('hold_days', '7'),
    'sales_target' => (float) setting('sales_target', '0'),
    'loan_penalty_rate' => (float) setting('loan_penalty_rate', '0'),
    'loan_grace_days' => (int) setting('loan_grace_days', '0'),
  ];
}

/* ---------- loading the client's spreadsheet at setup ---------- */
function load_seed(array $seed, string $seedDir, int $ownerId): array
{
  return tx(function () use ($seed, $seedDir, $ownerId) {
    $byPlate = [];
    $n = ['cars' => 0, 'stock' => 0, 'photos' => 0, 'sales' => 0, 'loans' => 0];
    foreach ($seed['cars'] as $c) {
      $insp = array_filter($c['check'] ?? [], fn($v) => $v !== null && $v !== '');
      $noModel = trim((string) $c['model']) === ''; // e.g. "Subaru" on the sheet: keep it as the name, not "Subaru Subaru"
      $id = insert('cars', [
        'plate' => $c['plate'] ?: null,
        'make' => $noModel ? null : ($c['make'] ?: null),
        'model' => $noModel ? ($c['sheet_name'] ?: $c['make'] ?: 'Car') : $c['model'],
        'body' => in_array($c['body'], BODIES, true) ? $c['body'] : 'sedan',
        'fuel' => $c['fuel'],
        'color' => $c['color'] ?? null,
        'ask_price' => $c['ask'],
        'floor_price' => null,
        'status' => $c['status'],
        'in_date' => $c['in_date'],
        'inspection' => $insp ? json_encode($insp) : null,
        'logbook' => $c['logbook'] ?? null,
        'logbook_status' =>
          ($c['logbook'] ?? null) === 'present'
            ? 'with_us'
            : ($c['status'] === 'sold'
              ? null
              : 'not_received'),
        'notes' =>
          'Loaded from the Car Details sheet' .
          ($c['sheet_name'] && $c['sheet_name'] !== $c['model']
            ? ' (written there as "' . $c['sheet_name'] . '")'
            : '') .
          '.',
        'created_by' => $ownerId,
      ]);
      if (($c['logbook'] ?? null) === 'present' || $c['status'] !== 'sold') {
        insert('car_logbook_log', [
          'car_id' => $id,
          'date' => $c['in_date'] ?? today(),
          'status' => ($c['logbook'] ?? null) === 'present' ? 'with_us' : 'not_received',
          'remarks' => 'From the Car Details sheet',
          'user_id' => $ownerId,
        ]);
      }
      update('cars', ['stock_no' => stock_no_for($id)], 'id = ?', [$id]);
      $byPlate[$c['plate']] = ['id' => $id, 'c' => $c];
      $n['cars']++;
      if ($c['status'] !== 'sold') {
        $n['stock']++;
      }
      foreach ($c['photos'] ?? [] as $rel) {
        $f = $seedDir . '/photos/' . $rel;
        if (is_file($f)) {
          save_car_photo($id, $f);
          $n['photos']++;
        }
      }
    }
    $credit = [];
    foreach ($seed['credit_sales'] as $s) {
      $credit[$s['plate']] = $s;
    }
    // a sale for every sold car: with the buyer and credit balance where the sheet has them
    foreach ($byPlate as $plate => ['id' => $carId, 'c' => $c]) {
      if ($c['status'] !== 'sold') {
        continue;
      }
      $s = $credit[$plate] ?? null;
      $isCredit = $s && $s['amount'] !== null;
      $sid = insert('sales', [
        'car_id' => $carId,
        'date' => $s['date'] ?? null,
        'buyer_name' => $s['name'] ?? null,
        'buyer_phone' => $s['phone'] ?? null,
        'buyer_phone2' => $s['phone2'] ?? null,
        'price' => null,
        'type' => $isCredit ? 'credit' : 'cash',
        'credit_amount' => $isCredit ? $s['amount'] : null,
        'credit_months' => $isCredit ? $s['months'] : null,
        'credit_rate' => $isCredit ? 0 : null,
        'credit_interest' => $isCredit ? 0 : null,
        'credit_monthly' =>
          $isCredit && $s['months'] ? round($s['amount'] / $s['months'], -2) : null,
        'credit_start' => $isCredit ? $s['date'] ?? null : null,
        'balance_known' => $isCredit ? ($s['balance_known'] ? 1 : 0) : 1,
        'logbook' => $c['transferred'] ?? false ? 'transferred' : ($isCredit ? 'held' : 'pending'),
        'legacy' => 1,
        'created_by' => $ownerId,
        'notes' => $s
          ? 'From the Loan Details sheet.'
          : 'Sold before the system; price and buyer were not on the sheet.',
      ]);
      if ($isCredit && $s['balance_known'] && $s['amount'] > $s['balance']) {
        insert('payments', [
          'sale_id' => $sid,
          'date' => $s['date'] ?? today(),
          'amount' => $s['amount'] - $s['balance'],
          'method' => 'before',
          'note' => 'Paid before the system (from the sheet)',
          'created_by' => $ownerId,
        ]);
      }
      if ($s) {
        update('cars', ['sold_date' => $s['date'] ?? null], 'id = ?', [$carId]);
      }
      $n['sales']++;
    }
    foreach ($seed['loans'] as $l) {
      $due = $l['date'] && $l['months'] ? add_months($l['date'], (int) $l['months']) : null;
      $lid = insert('loans', [
        'date' => $l['date'],
        'borrower' => $l['name'] ?: 'Unknown',
        'phone' => $l['phone'],
        'phone2' => $l['phone2'],
        'vehicle' => $l['vehicle'] ?: null,
        'plate' => $l['plate'] ?: null,
        'amount' => (float) $l['amount'],
        'months' => $l['months'],
        'rate' => 0,
        'interest' => 0,
        'due_date' => $due,
        'balance_known' => $l['balance_known'] ? 1 : 0,
        'status' => $l['balance_known'] && (float) $l['balance'] <= 0 ? 'cleared' : 'active',
        'notes' => trim('From the Loan Details sheet. ' . ($l['notes'] ?? '')),
        'legacy' => 1,
        'created_by' => $ownerId,
      ]);
      if ($l['balance_known'] && $l['amount'] > $l['balance']) {
        insert('payments', [
          'loan_id' => $lid,
          'date' => $l['date'] ?? today(),
          'amount' => $l['amount'] - $l['balance'],
          'method' => 'before',
          'note' => 'Paid before the system (from the sheet)',
          'created_by' => $ownerId,
        ]);
      }
      $n['loans']++;
    }
    set_setting('seed_issues', json_encode($seed['issues'] ?? []));
    audit('seed_loaded', null, null, $n);
    return $n;
  });
}

/** Everything waiting for the owner. Approving a sale also approves the payments recorded with it. */
function approvals_list(): array
{
  $items = [];
  foreach (
    rows(
      'SELECT s.*, c.plate, c.make, c.model, u.name AS by_name FROM sales s JOIN cars c ON c.id = s.car_id LEFT JOIN users u ON u.id = s.created_by WHERE s.voided_at IS NULL AND s.approval = "pending" ORDER BY s.id',
    )
    as $s
  ) {
    $paid = (float) val(
      'SELECT COALESCE(SUM(amount),0) FROM payments WHERE sale_id = ? AND voided_at IS NULL',
      [$s['id']],
    );
    $items[] = [
      'type' => 'sale',
      'id' => (int) $s['id'],
      'date' => $s['date'],
      'by' => $s['by_name'],
      'amount' => $s['price'] === null ? null : (float) $s['price'],
      'title' =>
        ($s['reserved'] ? 'Reservation' : 'Sale') .
        ': ' .
        trim(($s['make'] ? $s['make'] . ' ' : '') . $s['model']) .
        ' ' .
        $s['plate'],
      'detail' =>
        ($s['buyer_name'] ?: 'Buyer') .
        ' · ' .
        $s['type'] .
        ($paid ? ' · paid with it: KES ' . number_format($paid) : '') .
        ($s['commission_amount']
          ? ' · commission KES ' . number_format((float) $s['commission_amount'])
          : ''),
    ];
  }
  foreach (
    rows('SELECT p.*, u.name AS by_name, s.buyer_name, s.approval AS sale_appr, c.plate, l.borrower, l.approval AS loan_appr FROM payments p LEFT JOIN users u ON u.id = p.created_by
                   LEFT JOIN sales s ON s.id = p.sale_id LEFT JOIN cars c ON c.id = s.car_id LEFT JOIN loans l ON l.id = p.loan_id
                   WHERE p.voided_at IS NULL AND p.approval = "pending" ORDER BY p.id')
    as $p
  ) {
    if (($p['sale_appr'] ?? null) === 'pending' || ($p['loan_appr'] ?? null) === 'pending') {
      continue;
    } // decided with the sale / loan
    $items[] = [
      'type' => 'payment',
      'id' => (int) $p['id'],
      'date' => $p['date'],
      'by' => $p['by_name'],
      'amount' => (float) $p['amount'],
      'title' => $p['sale_id']
        ? 'Payment: ' . ($p['buyer_name'] ?: 'buyer') . ' · ' . $p['plate']
        : 'Loan repayment: ' . $p['borrower'],
      'detail' =>
        (PAY_METHODS[$p['method']] ?? $p['method']) .
        ($p['reference'] ? ' · ' . $p['reference'] : '') .
        ($p['note'] ? ' · ' . $p['note'] : ''),
    ];
  }
  foreach (
    rows(
      'SELECT l.*, u.name AS by_name FROM loans l LEFT JOIN users u ON u.id = l.created_by WHERE l.approval = "pending" ORDER BY l.id',
    )
    as $l
  ) {
    $items[] = [
      'type' => 'loan',
      'id' => (int) $l['id'],
      'date' => $l['date'],
      'by' => $l['by_name'],
      'amount' => (float) $l['amount'],
      'title' => 'Logbook loan: ' . $l['borrower'],
      'detail' =>
        trim(($l['vehicle'] ?? '') . ' ' . ($l['plate'] ?? '')) .
        ($l['interest'] ? ' · interest KES ' . number_format((float) $l['interest']) : ''),
    ];
  }
  foreach (
    rows(
      'SELECT c.*, l.borrower, u.name AS by_name FROM loan_charges c JOIN loans l ON l.id = c.loan_id LEFT JOIN users u ON u.id = c.created_by WHERE c.voided_at IS NULL AND c.approval = "pending" ORDER BY c.id',
    )
    as $c
  ) {
    $items[] = [
      'type' => 'charge',
      'id' => (int) $c['id'],
      'date' => $c['date'],
      'by' => $c['by_name'],
      'amount' => (float) $c['amount'],
      'title' =>
        ($c['kind'] === 'penalty' ? 'Late penalty' : 'Loan charge') . ': ' . $c['borrower'],
      'detail' => (string) $c['note'],
    ];
  }
  foreach (
    rows(
      'SELECT e.*, u.name AS by_name FROM expenses e LEFT JOIN users u ON u.id = e.created_by WHERE e.deleted_at IS NULL AND e.approval = "pending" ORDER BY e.id',
    )
    as $e
  ) {
    $items[] = [
      'type' => 'expense',
      'id' => (int) $e['id'],
      'date' => $e['date'],
      'by' => $e['by_name'],
      'amount' => (float) $e['amount'],
      'title' => 'Yard expense: ' . $e['category'],
      'detail' => (string) $e['description'],
    ];
  }
  foreach (
    rows(
      'SELECT x.*, c.plate, c.seller_name, u.name AS by_name FROM car_payouts x JOIN cars c ON c.id = x.car_id LEFT JOIN users u ON u.id = x.created_by WHERE x.voided_at IS NULL AND x.approval = "pending" ORDER BY x.id',
    )
    as $x
  ) {
    $items[] = [
      'type' => 'payout',
      'id' => (int) $x['id'],
      'date' => $x['date'],
      'by' => $x['by_name'],
      'amount' => (float) $x['amount'],
      'title' => 'Payment to seller: ' . ($x['seller_name'] ?: 'seller') . ' · ' . $x['plate'],
      'detail' =>
        (PAY_METHODS[$x['method']] ?? $x['method']) .
        ($x['reference'] ? ' · ' . $x['reference'] : ''),
    ];
  }
  foreach (
    rows('SELECT s.*, c.plate, a.name AS agent, u.name AS by_name FROM sales s JOIN cars c ON c.id = s.car_id LEFT JOIN users a ON a.id = s.agent_id LEFT JOIN users u ON u.id = s.commission_by
                   WHERE s.voided_at IS NULL AND s.commission_approval = "pending"')
    as $s
  ) {
    $items[] = [
      'type' => 'commission',
      'id' => (int) $s['id'],
      'date' => $s['commission_paid_date'],
      'by' => $s['by_name'],
      'amount' => (float) $s['commission_paid'],
      'title' => 'Commission paid: ' . ($s['agent'] ?: 'agent') . ' · ' . $s['plate'],
      'detail' =>
        (PAY_METHODS[$s['commission_method']] ?? $s['commission_method']) .
        ($s['commission_ref'] ? ' · ' . $s['commission_ref'] : ''),
    ];
  }
  foreach (
    rows(
      'SELECT s.*, u.name AS by_name FROM sourcings s LEFT JOIN users u ON u.id = s.created_by WHERE s.deleted_at IS NULL AND s.status = "pending" ORDER BY s.id',
    )
    as $s
  ) {
    $items[] = [
      'type' => 'sourcing',
      'id' => (int) $s['id'],
      'date' => $s['sourcing_date'],
      'by' => $s['by_name'],
      'amount' => $s['agreed_price'] === null ? null : (float) $s['agreed_price'],
      'title' =>
        'Sourced vehicle ' .
        sourcing_ref((int) $s['id']) .
        ': ' .
        trim(($s['make'] ? $s['make'] . ' ' : '') . $s['model']) .
        ' ' .
        $s['plate'],
      'detail' =>
        ($s['ownership'] === 'yard' ? 'Yard-owned' : 'Third-party owned') .
        ' · seller ' .
        $s['seller_name'] .
        ' · deposit KES ' .
        number_format((float) $s['deposit']),
    ];
  }
  return $items;
}
function approvals_count(): int
{
  return count(approvals_list());
}
/** After a payment counts: release a credit sale's logbook hold, or clear a paid-up loan. */
function after_payment(array $p): void
{
  if ($p['sale_id']) {
    $s = load_sale((int) $p['sale_id']);
    if (
      $s['type'] === 'credit' &&
      $s['balance'] !== null &&
      $s['balance'] <= 0 &&
      $s['logbook'] === 'held'
    ) {
      update('sales', ['logbook' => 'pending'], 'id = ?', [$s['id']]);
    }
  } elseif ($p['loan_id']) {
    $l = row('SELECT * FROM loans WHERE id = ?', [$p['loan_id']]);
    $paid = (float) val(
      'SELECT COALESCE(SUM(amount),0) FROM payments WHERE loan_id = ? AND voided_at IS NULL AND approval = "approved"',
      [$l['id']],
    );
    $ch = (float) val(
      'SELECT COALESCE(SUM(amount),0) FROM loan_charges WHERE loan_id = ? AND voided_at IS NULL AND approval = "approved"',
      [$l['id']],
    );
    if (
      $l['status'] === 'active' &&
      $paid + 0.5 >= (float) $l['amount'] + (float) $l['interest'] + $ch
    ) {
      update('loans', ['status' => 'cleared', 'closed_at' => date('Y-m-d H:i:s')], 'id = ?', [
        $l['id'],
      ]);
    }
  }
}
function stock_no_for(int $id): string
{
  return setting('stock_prefix', 'DM') . '-' . str_pad((string) $id, 4, '0', STR_PAD_LEFT);
}
