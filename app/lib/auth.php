<?php
declare(strict_types=1);

const ROLES = ['owner' => 'Owner', 'manager' => 'Manager', 'sales' => 'Sales'];

function is_https(): bool
{
  return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ||
    ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https' ||
    ($_SERVER['SERVER_PORT'] ?? '') == 443;
}

const REMEMBER_DAYS = 7;
/** Logged out after this many seconds without activity (unless "Remember me" was ticked). */
const SESSION_IDLE = 3600;
function start_session(): void
{
  // own folder, so the host's session clean-up does not sign people out early
  $dir = APP_DIR . '/storage/sessions';
  if (!is_dir($dir)) {
    @mkdir($dir, 0700, true);
  }
  if (is_dir($dir) && is_writable($dir)) {
    session_save_path($dir);
  }
  ini_set('session.gc_maxlifetime', (string) (REMEMBER_DAYS * 86400));
  session_name('GARI');
  session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => is_https(),
    'httponly' => true,
    'samesite' => 'Strict',
  ]);
  ini_set('session.use_strict_mode', '1');
  session_start();
  $idle = !empty($_SESSION['remember']) ? REMEMBER_DAYS * 86400 : SESSION_IDLE;
  if (!empty($_SESSION['uid']) && time() - ($_SESSION['last'] ?? 0) > $idle) {
    $GLOBALS['__expired'] = true;
    $_SESSION = [];
    session_regenerate_id(true);
  }
  $_SESSION['last'] = time();
  if (empty($_SESSION['csrf'])) {
    $_SESSION['csrf'] = bin2hex(random_bytes(20));
  }
  if (!empty($_SESSION['remember'])) {
    remember_cookie();
  }
}
/** Keeps the login cookie for REMEMBER_DAYS days (sliding) when "Remember me" was ticked. */
function remember_cookie(): void
{
  setcookie(session_name(), session_id(), [
    'expires' => time() + REMEMBER_DAYS * 86400,
    'path' => '/',
    'secure' => is_https(),
    'httponly' => true,
    'samesite' => 'Strict',
  ]);
}

$GLOBALS['__user'] = false;
function current_user(): ?array
{
  if ($GLOBALS['__user'] !== false) {
    return $GLOBALS['__user'];
  }
  $u = null;
  if (!empty($_SESSION['uid'])) {
    $u = row('SELECT id, name, email, phone, role, active, pw_version, must_change FROM users WHERE id = ?', [
      $_SESSION['uid'],
    ]);
    if ($u && $u['active'] && isset($_SESSION['pwv']) && (int) $_SESSION['pwv'] !== (int) $u['pw_version']) {
      // the password was changed on another device (or here): this session ends
      $GLOBALS['__pwchanged'] = true;
      $_SESSION = [];
      session_regenerate_id(true);
      $_SESSION['csrf'] = bin2hex(random_bytes(20));
      $u = null;
    } elseif ($u && !$u['active']) {
      // disabled while logged in: end the session; the next request explains why
      $GLOBALS['__disabled'] = $u['role'];
      $_SESSION = [];
      session_regenerate_id(true);
      $_SESSION['csrf'] = bin2hex(random_bytes(20));
      $u = null;
    } elseif (!$u) {
      $u = null;
    } else {
      $u['id'] = (int) $u['id'];
      $_SESSION['pwv'] ??= (int) $u['pw_version'];
      $u['must_change'] = (bool) $u['must_change'];
      // seconds without activity before logout; 0 when "Remember me" keeps the session
      $u['idle'] = !empty($_SESSION['remember']) ? 0 : SESSION_IDLE;
      unset($u['pw_version']);
    }
  }
  return $GLOBALS['__user'] = $u;
}
/** $level: null = any signed-in user, 'manager' = owner or manager, 'owner' = owner only. */
function require_user(?string $level = null): array
{
  $u = current_user();
  if (!$u) {
    if (!empty($GLOBALS['__disabled'])) {
      fail(disabled_message($GLOBALS['__disabled']), 401);
    }
    if (!empty($GLOBALS['__expired'])) {
      fail('You were logged out after ' . intdiv(SESSION_IDLE, 60) . ' minutes without activity. Please log in again.', 401);
    }
    if (!empty($GLOBALS['__pwchanged'])) {
      fail('Your password was changed. Please log in again with the new password.', 401);
    }
    fail('Please log in.', 401);
  }
  // a password the owner set must be changed before anything else
  if (!empty($u['must_change']) && !in_array((string) ($_GET['r'] ?? ''), ['state', 'auth.me', 'auth.password', 'auth.logout'], true)) {
    fail('Change your password before you continue.', 403);
  }
  if ($level === 'owner' && $u['role'] !== 'owner') {
    fail('Only the owner can do this.', 403);
  }
  if ($level === 'manager' && !in_array($u['role'], ['owner', 'manager'], true)) {
    fail('Only the owner or a manager can do this.', 403);
  }
  // Release the session lock: PHP holds it until the request ends, which makes a user's
  // requests wait for each other (e.g. several photo uploads). Only auth.* routes write to
  // the session after this point; everything else just reads it.
  if (!str_starts_with((string) ($_GET['r'] ?? ''), 'auth.') && session_status() === PHP_SESSION_ACTIVE) {
    session_write_close();
  }
  return $u;
}
/** What a disabled user is told: managers are turned back on by the owner, everyone else by a manager. */
function disabled_message(string $role): string
{
  return 'Your account is disabled. Contact the ' . ($role === 'manager' ? 'owner' : 'Yard Manager') . '.';
}
function sees_costs(?array $u): bool
{
  return $u && in_array($u['role'], ['owner', 'manager'], true);
}
function check_csrf(): void
{
  $h = (string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
  if ($h === '' || !hash_equals((string) ($_SESSION['csrf'] ?? ''), $h)) {
    fail('Your session has expired. Please reload the page.', 419);
  }
}

function do_login(string $email, string $pass, bool $remember = false): array
{
  $email = strtolower(trim($email));
  $ip = client_ip();
  $recent = (int) val(
    'SELECT COUNT(*) FROM login_attempts WHERE success = 0 AND created_at > (NOW() - INTERVAL 15 MINUTE) AND (email = ? OR ip = ?)',
    [$email, $ip],
  );
  if ($recent >= 8) {
    fail('Too many failed attempts. Please wait 15 minutes and try again.', 429);
  }
  $u = row('SELECT * FROM users WHERE email = ?', [$email]);
  $right = $u && password_verify($pass, $u['password_hash']);
  $ok = $right && $u['active'];
  insert('login_attempts', ['email' => $email, 'ip' => $ip, 'success' => $ok ? 1 : 0]);
  if ($right && !$u['active']) {
    // only someone who knows the password learns that the account is disabled
    fail(disabled_message((string) $u['role']), 403);
  }
  if (!$ok) {
    usleep(400000);
    fail('Wrong email or password.', 401);
  }
  if (password_needs_rehash($u['password_hash'], PASSWORD_DEFAULT)) {
    update('users', ['password_hash' => password_hash($pass, PASSWORD_DEFAULT)], 'id = ?', [
      $u['id'],
    ]);
  }
  session_regenerate_id(true);
  $_SESSION['uid'] = (int) $u['id'];
  $_SESSION['pwv'] = (int) ($u['pw_version'] ?? 0);
  $_SESSION['remember'] = $remember ? 1 : 0;
  if ($remember) {
    remember_cookie();
  }
  $_SESSION['csrf'] = bin2hex(random_bytes(20));
  $GLOBALS['__user'] = false;
  update('users', ['last_login' => date('Y-m-d H:i:s')], 'id = ?', [$u['id']]);
  audit('login', 'user', (int) $u['id']);
  return current_user();
}
/** The password rules shown on the reset screen: 8+ characters, upper and lower case, a number
    and a special character. */
function check_password_strength(string $p): void
{
  if (strlen($p) < 8) {
    fail('Password must be at least 8 characters.');
  }
  if (!preg_match('/[A-Z]/', $p) || !preg_match('/[a-z]/', $p)) {
    fail('Password must include an uppercase and a lowercase letter.');
  }
  if (!preg_match('/\d/', $p)) {
    fail('Password must include a number.');
  }
  if (!preg_match('/[^A-Za-z0-9]/', $p)) {
    fail('Password must include a special character, e.g. @ # $ %.');
  }
}

/* ---------- forgotten passwords: a one-time link by e-mail ---------- */
const RESET_MINUTES = 60;
function app_url(): string
{
  $u = rtrim((string) ($GLOBALS['config']['app_url'] ?? ''), '/');
  if ($u === '') {
    $u = (is_https() ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? 'localhost');
  }
  return $u;
}
/** Mail settings from config.php. Password-reset emails go out through Resend
    ('resend' => ['api_key', 'from']), else an SMTP mailbox ('smtp' => [...]), else PHP mail(),
    which this hosting has switched off. */
function mail_ready(): bool
{
  $c = $GLOBALS['config'];
  if (!empty($c['resend']['api_key'])) {
    return true;
  }
  $smtp = $c['smtp'] ?? null;
  return (is_array($smtp) && !empty($smtp['host']) && !empty($smtp['user']) && isset($smtp['pass'])) ||
    function_exists('mail');
}
function mail_from(): string
{
  $c = $GLOBALS['config'];
  if (!empty($c['resend']['api_key']) && !empty($c['resend']['from'])) {
    // 'Name <address>' or a bare address
    return preg_match('/<([^>]+)>/', (string) $c['resend']['from'], $m) ? $m[1] : (string) $c['resend']['from'];
  }
  if (!empty($c['mail_from'])) {
    return (string) $c['mail_from'];
  }
  if (!empty($c['smtp']['user']) && str_contains((string) $c['smtp']['user'], '@')) {
    return (string) $c['smtp']['user'];
  }
  $host = parse_url(app_url(), PHP_URL_HOST) ?: 'localhost';
  return 'no-reply@' . preg_replace('/^(www|test)\.(?=.+\..+\.)/', '', $host);
}
function send_mail(string $to, string $subject, string $text): bool
{
  $from = mail_from();
  $name = setting('business_name', 'Car yard');
  $headers = [
    'From: ' . mb_encode_mimeheader($name) . " <$from>",
    "Reply-To: $from",
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
  ];
  $resend = $GLOBALS['config']['resend'] ?? null;
  if (is_array($resend) && !empty($resend['api_key'])) {
    $sender = !empty($resend['from']) && str_contains((string) $resend['from'], '<')
      ? (string) $resend['from']
      : "$name <$from>";
    return resend_send((string) $resend['api_key'], $sender, $to, $subject, $text);
  }
  $smtp = $GLOBALS['config']['smtp'] ?? null;
  if (is_array($smtp) && !empty($smtp['host'])) {
    return smtp_send($smtp, $from, $to, mb_encode_mimeheader($subject), $headers, $text);
  }
  if (!function_exists('mail')) {
    error_log('[gari mail] no SMTP settings and mail() is disabled');
    return false;
  }
  return @mail($to, mb_encode_mimeheader($subject), $text, implode("\r\n", $headers), "-f$from");
}
/** Send through Resend's API (https://resend.com). The sender's domain must be verified in Resend. */
function resend_send(string $key, string $from, string $to, string $subject, string $text): bool
{
  $body = json_encode(
    ['from' => $from, 'to' => [$to], 'subject' => $subject, 'text' => $text],
    JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES,
  );
  $headers = ["Authorization: Bearer $key", 'Content-Type: application/json', 'User-Agent: shilingi-gari'];
  $status = 0;
  $res = '';
  if (function_exists('curl_init')) {
    $ch = curl_init('https://api.resend.com/emails');
    curl_setopt_array($ch, [
      CURLOPT_POST => true,
      CURLOPT_POSTFIELDS => $body,
      CURLOPT_HTTPHEADER => $headers,
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_TIMEOUT => 15,
      CURLOPT_CONNECTTIMEOUT => 8,
    ]);
    $res = (string) curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    if ($status === 0) {
      $res = curl_error($ch);
    }
    curl_close($ch);
  } else {
    $ctx = stream_context_create([
      'http' => [
        'method' => 'POST',
        'header' => implode("\r\n", $headers),
        'content' => $body,
        'timeout' => 15,
        'ignore_errors' => true,
      ],
    ]);
    $res = (string) @file_get_contents('https://api.resend.com/emails', false, $ctx);
    foreach ($http_response_header ?? [] as $h) {
      if (preg_match('#^HTTP/\S+\s+(\d{3})#', $h, $m)) {
        $status = (int) $m[1];
      }
    }
  }
  if ($status >= 200 && $status < 300) {
    return true;
  }
  error_log("[gari mail] Resend HTTP $status: " . mb_substr(trim($res), 0, 300));
  return false;
}
/** A minimal SMTP client: SSL on 465, STARTTLS on 587 (or 'secure' => 'ssl' | 'tls'), AUTH LOGIN. */
function smtp_send(array $c, string $from, string $to, string $subject, array $headers, string $body): bool
{
  $host = (string) $c['host'];
  $port = (int) ($c['port'] ?? 465);
  $secure = (string) ($c['secure'] ?? ($port === 465 ? 'ssl' : 'tls'));
  $ctx = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'SNI_enabled' => true]]);
  $fp = @stream_socket_client(
    ($secure === 'ssl' ? 'ssl://' : 'tcp://') . "$host:$port",
    $errno,
    $err,
    15,
    STREAM_CLIENT_CONNECT,
    $ctx,
  );
  if (!$fp) {
    error_log("[gari mail] connect $host:$port failed: $err");
    return false;
  }
  stream_set_timeout($fp, 15);
  $read = function () use ($fp): string {
    $out = '';
    while (($line = fgets($fp, 515)) !== false) {
      $out .= $line;
      if (strlen($line) < 4 || $line[3] === ' ') {
        break;
      }
    }
    return $out;
  };
  $cmd = function (?string $line, array $ok) use ($fp, $read): string {
    if ($line !== null) {
      fwrite($fp, $line . "\r\n");
    }
    $r = $read();
    if (!in_array((int) substr($r, 0, 3), $ok, true)) {
      throw new RuntimeException(trim(preg_replace('/AUTH.*|[A-Za-z0-9+\/=]{16,}/', '…', (string) $line) . ' -> ' . $r));
    }
    return $r;
  };
  try {
    $me = parse_url(app_url(), PHP_URL_HOST) ?: 'localhost';
    $cmd(null, [220]);
    $cmd("EHLO $me", [250]);
    if ($secure === 'tls') {
      $cmd('STARTTLS', [220]);
      if (!stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT)) {
        throw new RuntimeException('STARTTLS failed');
      }
      $cmd("EHLO $me", [250]);
    }
    $cmd('AUTH LOGIN', [334]);
    $cmd(base64_encode((string) $c['user']), [334]);
    $cmd(base64_encode((string) $c['pass']), [235]);
    $cmd("MAIL FROM:<$from>", [250]);
    $cmd("RCPT TO:<$to>", [250, 251]);
    $cmd('DATA', [354]);
    $msg = implode("\r\n", array_merge(
      ["To: <$to>", "Subject: $subject", 'Date: ' . date('r'), 'Message-ID: <' . bin2hex(random_bytes(12)) . "@$me>"],
      $headers,
    )) . "\r\n\r\n" . preg_replace('/^\./m', '..', str_replace(["\r\n", "\n"], ["\n", "\r\n"], $body));
    $cmd($msg . "\r\n.", [250]);
    $cmd('QUIT', [221]);
    fclose($fp);
    return true;
  } catch (Throwable $e) {
    error_log('[gari mail] ' . $e->getMessage());
    @fclose($fp);
    return false;
  }
}
/** Start a reset. Says nothing about whether the address has an account. */
function reset_request(string $email): void
{
  $email = strtolower(trim($email));
  if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    fail('Enter a valid email address.');
  }
  if (!mail_ready()) {
    fail('Password reset by email is not set up yet. Ask the owner to reset your password under Staff.', 503);
  }
  $ip = client_ip();
  $recent = (int) val(
    'SELECT COUNT(*) FROM password_resets WHERE ip = ? AND created_at > (NOW() - INTERVAL 1 HOUR)',
    [$ip],
  );
  if ($recent >= 5) {
    fail('Too many reset requests. Please wait an hour and try again.', 429);
  }
  $u = row('SELECT id, name, email, active FROM users WHERE email = ?', [$email]);
  if (!$u || !$u['active']) {
    usleep(300000);
    return;
  }
  // a new link replaces any earlier one
  q('UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [$u['id']]);
  $token = bin2hex(random_bytes(32));
  insert('password_resets', [
    'user_id' => $u['id'],
    'token_hash' => hash('sha256', $token),
    'ip' => $ip,
    'expires_at' => date('Y-m-d H:i:s', time() + RESET_MINUTES * 60),
  ]);
  $biz = setting('business_name', 'Car yard');
  $link = app_url() . '/admin/?reset=' . $token;
  $first = explode(' ', (string) $u['name'])[0];
  $sent = send_mail(
    $u['email'],
    "Reset your $biz password",
    "Hello $first,\n\nWe received a request to reset the password for your $biz account.\n\n" .
      "Open this link to set a new password (it works once and expires in " . RESET_MINUTES . " minutes):\n$link\n\n" .
      "If you did not ask for this, ignore this email. Your password stays the same.\n\n$biz",
  );
  if (!$sent) {
    q('UPDATE password_resets SET used_at = NOW() WHERE token_hash = ?', [hash('sha256', $token)]);
    fail('The reset email could not be sent just now. Please try again later or ask the owner.', 503);
  }
  audit('password_reset_request', 'user', (int) $u['id']);
}
/** The unused, unexpired reset row for a token, or a failure. */
function reset_row(string $token): array
{
  if (!preg_match('/^[a-f0-9]{64}$/', $token)) {
    fail('This reset link is not valid. Request a new one.', 410);
  }
  $r = row(
    'SELECT r.*, u.email, u.name FROM password_resets r JOIN users u ON u.id = r.user_id AND u.active = 1 WHERE r.token_hash = ?',
    [hash('sha256', $token)],
  );
  if (!$r || $r['used_at'] !== null) {
    fail('This reset link has already been used. Request a new one.', 410);
  }
  if (strtotime((string) $r['expires_at']) < time()) {
    fail('This reset link has expired. Request a new one.', 410);
  }
  return $r;
}
const PW_HISTORY = 3;
/** Sets a user's password: checks the rules, refuses the current or the last PW_HISTORY
    passwords, keeps the old one in the history and logs out every session of that user. */
/** Fails when the password is too weak or is the current one or one of the last PW_HISTORY. */
function password_acceptable(int $uid, string $pass): string
{
  check_password_strength($pass);
  $cur = (string) val('SELECT password_hash FROM users WHERE id = ?', [$uid]);
  $old = array_column(rows('SELECT hash FROM password_history WHERE user_id = ? ORDER BY id DESC LIMIT ' . PW_HISTORY, [$uid]), 'hash');
  foreach (array_filter([$cur, ...$old]) as $h) {
    if (password_verify($pass, $h)) {
      fail('Choose a password you haven’t used recently. It can’t be your current password or one of your last ' . PW_HISTORY . '.');
    }
  }
  return $cur;
}
function set_password(int $uid, string $pass, bool $mustChange = false): void
{
  $cur = password_acceptable($uid, $pass);
  if ($cur !== '') {
    insert('password_history', ['user_id' => $uid, 'hash' => $cur]);
    $keep = array_column(rows('SELECT id FROM password_history WHERE user_id = ? ORDER BY id DESC LIMIT ' . PW_HISTORY, [$uid]), 'id');
    q('DELETE FROM password_history WHERE user_id = ? AND id NOT IN (' . implode(',', array_map('intval', $keep ?: [0])) . ')', [$uid]);
  }
  q('UPDATE users SET password_hash = ?, pw_version = pw_version + 1, must_change = ?, pw_changed_at = NOW() WHERE id = ?', [
    password_hash($pass, PASSWORD_DEFAULT),
    $mustChange ? 1 : 0,
    $uid,
  ]);
}
function reset_finish(string $token, string $pass): void
{
  $r = reset_row($token);
  set_password((int) $r['user_id'], $pass);
  update('password_resets', ['used_at' => date('Y-m-d H:i:s')], 'id = ?', [$r['id']]);
  q('DELETE FROM login_attempts WHERE email = ? AND success = 0', [$r['email']]);
  $invite = ($r['purpose'] ?? 'reset') === 'invite';
  audit($invite ? 'password_set_invite' : 'password_reset', 'user', (int) $r['user_id']);
  if (!$invite) {
    password_changed_mail((int) $r['user_id'], 'reset');
  }
}

/* ---------- e-mails about passwords (Richard, 4 Dec 2026) ---------- */
const INVITE_HOURS = 24;
/** "Chrome on Windows" from the browser's user agent, for the alert e-mail. */
function ua_summary(): string
{
  $ua = (string) ($_SERVER['HTTP_USER_AGENT'] ?? '');
  $b = 'a web browser';
  foreach (['Edg/' => 'Edge', 'OPR/' => 'Opera', 'SamsungBrowser' => 'Samsung Internet', 'Firefox/' => 'Firefox', 'Chrome/' => 'Chrome', 'Safari/' => 'Safari'] as $k => $n) {
    if (str_contains($ua, $k)) {
      $b = $n;
      break;
    }
  }
  $os = '';
  foreach (['Android' => 'Android', 'iPhone' => 'iPhone', 'iPad' => 'iPad', 'Windows' => 'Windows', 'Mac OS X' => 'Mac', 'Linux' => 'Linux'] as $k => $n) {
    if (str_contains($ua, $k)) {
      $os = $n;
      break;
    }
  }
  return $b . ($os ? " on $os" : '');
}
/** Tell a user their password was changed. Best effort: a failed e-mail never blocks the change.
    $how: 'self' (they changed it), 'reset' (through an e-mailed link), 'owner' (the owner set it). */
function password_changed_mail(int $uid, string $how, ?string $byName = null): void
{
  try {
    if (!mail_ready()) {
      return;
    }
    $u = row('SELECT name, email FROM users WHERE id = ?', [$uid]);
    if (!$u || !filter_var((string) $u['email'], FILTER_VALIDATE_EMAIL)) {
      return;
    }
    $biz = setting('business_name', 'Car yard');
    $first = explode(' ', (string) $u['name'])[0];
    $when = date('j M Y \a\t H:i');
    $what = match ($how) {
      'owner' => ($byName ?: 'The owner') . " set a new password for your $biz account on $when. You will be asked to choose your own password the next time you log in.",
      'reset' => "The password for your $biz account was reset with an e-mailed link on $when, from " . ua_summary() . '.',
      default => "The password for your $biz account was changed on $when, from " . ua_summary() . '.',
    };
    send_mail(
      (string) $u['email'],
      "Your $biz password was changed",
      "Hello $first,\n\n$what\n\nYou have been logged out on every device. Log in again with the new password:\n" .
        app_url() . "/admin/\n\nIf this wasn't you, contact the owner straight away so the account can be locked and the password reset.\n\n" .
        "For your security, this e-mail never contains your password.\n\n$biz",
    );
  } catch (Throwable $e) {
    error_log('[gari mail] ' . $e->getMessage());
  }
}
/** E-mail a one-time link to set a password: 'invite' for a new user, 'reset' when the owner
    sends one. The current password keeps working until the link is used. Fails if it can't send. */
function password_link_mail(int $uid, string $purpose, string $byName): void
{
  if (!mail_ready()) {
    fail('E-mail is not set up on the server, so links can’t be sent. Set the password yourself instead.', 503);
  }
  $u = row('SELECT id, name, email, active FROM users WHERE id = ?', [$uid]);
  if (!$u || !filter_var((string) $u['email'], FILTER_VALIDATE_EMAIL)) {
    fail('This user has no valid e-mail address.');
  }
  if (!$u['active']) {
    fail('Switch the account on before sending a link.');
  }
  q('UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [$uid]);
  $token = bin2hex(random_bytes(32));
  insert('password_resets', [
    'user_id' => $uid,
    'token_hash' => hash('sha256', $token),
    'ip' => client_ip(),
    'purpose' => $purpose,
    'expires_at' => date('Y-m-d H:i:s', time() + INVITE_HOURS * 3600),
  ]);
  $biz = setting('business_name', 'Car yard');
  $first = explode(' ', (string) $u['name'])[0];
  $link = app_url() . '/admin/?reset=' . $token;
  $text = $purpose === 'invite'
    ? "Hello $first,\n\n$byName has created an account for you on the $biz system.\n\n" .
      "Your login e-mail is: {$u['email']}\n\nOpen this link to choose your password (it works once and expires in " . INVITE_HOURS . " hours):\n$link\n\n" .
      "After that, log in at " . app_url() . "/admin/\n\nIf you weren't expecting this, you can ignore this e-mail.\n\n$biz"
    : "Hello $first,\n\n$byName sent you a link to set a new password for your $biz account.\n\n" .
      "Open this link to choose a new password (it works once and expires in " . INVITE_HOURS . " hours):\n$link\n\n" .
      "Your current password keeps working until you use the link. If you didn't expect this, contact the owner.\n\n$biz";
  $sent = send_mail(
    (string) $u['email'],
    $purpose === 'invite' ? "Set up your $biz account" : "Set a new $biz password",
    $text,
  );
  if (!$sent) {
    q('UPDATE password_resets SET used_at = NOW() WHERE token_hash = ?', [hash('sha256', $token)]);
    fail('The e-mail could not be sent just now. Try again later, or set the password yourself.', 503);
  }
  audit($purpose === 'invite' ? 'user_invite' : 'password_link_sent', 'user', $uid);
}

/* ---------- a code by e-mail before a password change (Richard, 4 Dec 2026) ----------
   Setting pw_code: 'managers' (default: owner and yard manager), 'all' or 'off'. */
const PW_CODE_MINUTES = 10;
const PW_CODE_TRIES = 5;
function pw_code_needed(array $u): bool
{
  $mode = (string) setting('pw_code', 'managers');
  if ($mode === 'off' || !mail_ready() || !filter_var((string) ($u['email'] ?? ''), FILTER_VALIDATE_EMAIL)) {
    return false;
  }
  return $mode === 'all' || in_array($u['role'], ['owner', 'manager'], true);
}
/** E-mail a fresh 6-digit code; it is kept (hashed) in this session only. */
function pw_code_send(array $u): string
{
  $prev = $_SESSION['pwcode'] ?? null;
  $sends = $prev && $prev['window'] > time() - 900 ? (int) $prev['sends'] : 0;
  if ($sends >= 5) {
    fail('Too many codes requested. Please wait 15 minutes and try again.', 429);
  }
  $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
  $biz = setting('business_name', 'Car yard');
  $first = explode(' ', (string) $u['name'])[0];
  $sent = send_mail(
    (string) $u['email'],
    "$code is your $biz verification code",
    "Hello $first,\n\nYour code to confirm the password change is:\n\n    $code\n\n" .
      'It expires in ' . PW_CODE_MINUTES . " minutes. Don't share it with anyone; " . $biz . " staff will never ask for it.\n\n" .
      "If you are not changing your password right now, someone may know your current password. Change it and tell the owner.\n\n$biz",
  );
  if (!$sent) {
    fail('The code could not be e-mailed just now. Please try again in a minute.', 503);
  }
  $_SESSION['pwcode'] = [
    'hash' => password_hash($code, PASSWORD_DEFAULT),
    'exp' => time() + PW_CODE_MINUTES * 60,
    'tries' => 0,
    'uid' => (int) $u['id'],
    'sends' => $sends + 1,
    'window' => $prev && $prev['window'] > time() - 900 ? $prev['window'] : time(),
  ];
  audit('password_code_sent', 'user', (int) $u['id']);
  [$name, $dom] = explode('@', (string) $u['email'], 2);
  return mb_substr($name, 0, 2) . str_repeat('•', max(1, mb_strlen($name) - 2)) . '@' . $dom;
}
function pw_code_check(array $u, string $code): void
{
  $c = $_SESSION['pwcode'] ?? null;
  if (!$c || $c['uid'] !== (int) $u['id'] || !isset($c['hash'])) {
    fail('Ask for a new code first.', 400);
  }
  if ($c['exp'] < time()) {
    fail('This code has expired. Send a new one.', 400);
  }
  if ($c['tries'] >= PW_CODE_TRIES) {
    fail('Too many wrong codes. Send a new one.', 429);
  }
  if (!preg_match('/^\d{6}$/', $code) || !password_verify($code, $c['hash'])) {
    $_SESSION['pwcode']['tries'] = $c['tries'] + 1;
    $left = PW_CODE_TRIES - $c['tries'] - 1;
    fail($left > 0 ? "That code isn't right. $left " . ($left === 1 ? 'try' : 'tries') . ' left.' : 'Too many wrong codes. Send a new one.');
  }
  unset($_SESSION['pwcode']['hash']);
}
