<?php
declare(strict_types=1);

/* Customers and the documents kept with sales and payments (Figma, Dec 2026). */

return [
  /* Add or change a customer (Customers → Add Customer, or "+ New customer" on New Sale). */
  'customers.save' => [
    'POST',
    function ($in) {
      $u = require_user();
      $id = int_in($in, 'id', false);
      $d = customer_input($in);
      if ($m = customer_clash($d, $id)) {
        fail($m);
      }
      if ($id) {
        if (!row('SELECT id FROM customers WHERE id = ? AND deleted_at IS NULL', [$id])) {
          fail('Customer not found.', 404);
        }
        update('customers', $d + ['updated_at' => date('Y-m-d H:i:s')], 'id = ?', [$id]);
        // the name and phone on the customer's sales follow the profile
        q('UPDATE sales SET buyer_name = ?, buyer_phone = ?, buyer_id_no = COALESCE(?, buyer_id_no), buyer_kra = COALESCE(?, buyer_kra) WHERE customer_id = ?', [
          $d['name'], $d['phone'], $d['id_no'], $d['kra'], $id,
        ]);
        audit('customer_edit', 'customer', $id);
      } else {
        $id = insert('customers', $d + ['created_by' => $u['id'], 'salesperson_id' => $d['salesperson_id'] ?: $u['id']]);
        audit('customer_add', 'customer', $id, ['name' => $d['name']]);
      }
      return ['ok' => true, 'id' => $id, 'ref' => customer_ref($id)];
    },
  ],
  /* Copy of ID (front / back) or KRA PIN certificate. */
  'customers.doc' => [
    'POST',
    function ($in) {
      require_user();
      $c = row('SELECT * FROM customers WHERE id = ? AND deleted_at IS NULL', [int_in($in, 'id')]);
      if (!$c) {
        fail('Customer not found.', 404);
      }
      $kind = (string) ($in['kind'] ?? '');
      if (!in_array($kind, ['id_front', 'id_back', 'kra_file'], true)) {
        fail('Choose which document this is.');
      }
      [$file] = store_doc('file', 'cus' . $c['id'] . '-' . $kind, 5);
      drop_doc($c[$kind]);
      update('customers', [$kind => $file, 'updated_at' => date('Y-m-d H:i:s')], 'id = ?', [$c['id']]);
      audit('customer_doc', 'customer', (int) $c['id'], ['kind' => $kind]);
      return ['ok' => true];
    },
  ],
  'customers.file' => [
    'GET',
    function ($in) {
      require_user();
      $c = row('SELECT * FROM customers WHERE id = ? AND deleted_at IS NULL', [int_in($in, 'id')]);
      $kind = (string) ($in['kind'] ?? '');
      if (!$c || !in_array($kind, ['id_front', 'id_back', 'kra_file'], true)) {
        fail('Not found.', 404);
      }
      send_doc($c[$kind], customer_ref((int) $c['id']) . '_' . $kind, !empty($in['download']));
    },
  ],
  /* The signed sale agreement (and the financer's offer letter, in one file). */
  'sales.agreement' => [
    'POST',
    function ($in) {
      require_user();
      $s = row('SELECT * FROM sales WHERE id = ? AND voided_at IS NULL', [int_in($in, 'id')]);
      if (!$s) {
        fail('Sale not found.', 404);
      }
      [$file, $name, $size] = store_doc('file', 'sal' . $s['id']);
      drop_doc($s['agreement_file']);
      update('sales', ['agreement_file' => $file, 'agreement_name' => $name, 'agreement_size' => $size], 'id = ?', [$s['id']]);
      audit('sale_agreement', 'sale', (int) $s['id']);
      return ['ok' => true];
    },
  ],
  /* The agreement generated from New Sale (Figma, 15 Dec 2026): kept so it can be printed again. */
  'sales.agreement_gen' => [
    'POST',
    function ($in) {
      require_user();
      $s = row('SELECT id FROM sales WHERE id = ? AND voided_at IS NULL', [int_in($in, 'id')]);
      if (!$s) {
        fail('Sale not found.', 404);
      }
      update('sales', ['agreement_gen' => agreement_gen_in($in)], 'id = ?', [$s['id']]);
      audit('sale_agreement_gen', 'sale', (int) $s['id']);
      return ['ok' => true];
    },
  ],
  'sales.file' => [
    'GET',
    function ($in) {
      require_user();
      $s = row('SELECT * FROM sales WHERE id = ?', [int_in($in, 'id')]);
      if (!$s) {
        fail('Sale not found.', 404);
      }
      send_doc($s['agreement_file'], 'Sale_Agreement_' . str_replace('-', '', sale_ref((int) $s['id'], $s['date'])), !empty($in['download']));
    },
  ],
  /* Proof of payment: the M-Pesa message or bank slip. */
  'payments.proof' => [
    'POST',
    function ($in) {
      require_user();
      $p = row('SELECT * FROM payments WHERE id = ? AND voided_at IS NULL', [int_in($in, 'id')]);
      if (!$p) {
        fail('Payment not found.', 404);
      }
      [$file, $name] = store_doc('file', 'pay' . $p['id'], 5);
      drop_doc($p['proof_file']);
      update('payments', ['proof_file' => $file, 'proof_name' => $name], 'id = ?', [$p['id']]);
      return ['ok' => true];
    },
  ],
  'payments.file' => [
    'GET',
    function ($in) {
      require_user();
      $p = row('SELECT * FROM payments WHERE id = ?', [int_in($in, 'id')]);
      if (!$p) {
        fail('Payment not found.', 404);
      }
      send_doc($p['proof_file'], 'Proof_' . receipt_ref((int) $p['id']), !empty($in['download']));
    },
  ],
  /* Settings pages (Figma 15): each page saves one group as JSON, plus the scalar settings the
     rest of the app already reads. */
  'settings.put' => [
    'POST',
    function ($in) {
      $u = require_user('owner');
      $key = (string) ($in['key'] ?? '');
      if (!in_array($key, SETTINGS_GROUPS, true)) {
        fail('Unknown settings group.');
      }
      $val = $in['value'] ?? null;
      if (!is_array($val)) {
        fail('Nothing to save.');
      }
      $json = json_encode($val, JSON_UNESCAPED_UNICODE);
      if (strlen($json) > 60000) {
        fail('That is too much to save at once.');
      }
      set_setting('cfg_' . $key, $json);
      // scalar settings other parts of the app use
      $num = fn($k, $min, $max, $label) => isset($val[$k]) && $val[$k] !== '' ? (is_numeric($val[$k]) && $val[$k] >= $min && $val[$k] <= $max ? (string) (float) $val[$k] : fail("Check the $label.")) : null;
      if ($key === 'profile') {
        if (!trim((string) ($val['business_name'] ?? ''))) {
          fail('Enter the business name.');
        }
        set_setting('business_name', mb_substr(trim((string) $val['business_name']), 0, 120));
        set_setting('location', mb_substr(trim((string) ($val['town'] ?? '')), 0, 120));
        set_setting('phone', mb_substr(trim((string) ($val['phone'] ?? '')), 0, 60));
        $pay = [];
        if (!empty($val['mpesa_on']) && !empty($val['paybill'])) {
          $pay[] = 'M-Pesa Paybill ' . $val['paybill'];
        }
        if (!empty($val['bank_on']) && !empty($val['bank'])) {
          $pay[] = $val['bank'] . ' A/C ' . ($val['bank_acc'] ?? '');
        }
        set_setting('pay_details', mb_substr(implode(', ', $pay), 0, 300));
      }
      if ($key === 'sales_rules') {
        foreach ([['min_deposit', 'min_deposit', 0, 100, 'minimum deposit'], ['credit_rate', 'credit_rate', 0, 20, 'interest rate'], ['late_pct', 'loan_penalty_rate', 0, 30, 'late fee rate'], ['grace_days', 'loan_grace_days', 0, 90, 'grace period'], ['sales_target', 'sales_target', 0, 1e11, 'monthly sales target']] as [$k, $s, $min, $max, $l]) {
          if (($v = $num($k, $min, $max, $l)) !== null) {
            set_setting($s, $v);
          }
        }
      }
      audit('settings_' . $key, 'settings', null);
      return ['ok' => true, 'updated_at' => date('Y-m-d H:i:s'), 'by' => $u['name']];
    },
  ],
];
