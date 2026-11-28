<?php
// Copy this file to config.php and fill in the values from cPanel.
return [
  'db' => [
    'host' => 'localhost',
    'name' => 'cpaneluser_gari', // MySQL database created in cPanel
    'user' => 'cpaneluser_gari', // MySQL user with ALL PRIVILEGES on that database
    'pass' => 'CHANGE-ME',
  ],
  // Public address of the system, no trailing slash.
  'app_url' => 'https://test.driveline.shilingilabs.co.ke',
  // One-time key for setup.php (creates the first owner account). Use 20+ random characters.
  'setup_key' => 'CHANGE-ME-TO-A-LONG-RANDOM-STRING',
  // Password-reset emails go out through Resend (https://resend.com). Create an API key with
  // "Sending access" and verify the sender's domain in Resend first.
  'resend' => [
    'api_key' => 're_CHANGE-ME',
    'from' => 'Driveline Motors <no-reply@updates.shilingilabs.co.ke>',
  ],
  // Fallback if Resend is not set: an SMTP mailbox (port 465 SSL or 587 STARTTLS).
  // 'smtp' => ['host' => 'mail.example.co.ke', 'port' => 465, 'user' => 'no-reply@updates.shilingilabs.co.ke', 'pass' => 'CHANGE-ME'],
  'timezone' => 'Africa/Nairobi',
  'debug' => false,
];
