# Figma design update (26 Nov 2026)

Brings the admin app in line with the Driveline Figma file: app shell, Vehicle Sourcing screens
and the forgotten-password flow.

## Upload these files over the test site (keep app/config.php and uploads as they are)

Changed:
- app/api/routes.php            auth.forgot, auth.reset_check, auth.reset
- app/api/sourcing.php          KRA PINs, owner phone, sourcing.update (edit saved records), replace agreement
- app/lib/auth.php              password rules (8+, upper, lower, number, special) and reset-link e-mails
- app/lib/migrate.php           schema v7 (runs by itself on the first request)
- app/lib/sourcing.php          new fields, car status and editor name in the list
- app/config.sample.php         optional 'mail_from'
- public/admin/index.html       asset versions bumped to v=5
- public/admin/js/bootstrap.js  opens the reset screen from the e-mailed link
- public/admin/js/core/icons.js, layout.js, modal.js
- public/admin/js/features/auth.js, sourcing.js
- public/shared/css/index.css

New:
- public/shared/css/layout/app-shell.css
- public/shared/css/features/sourcing-figma.css
- public/shared/css/features/auth-flow.css

## Later the same day
- Side menu reordered to the Figma layout: Dashboard, Approvals, Vehicle Sourcing (group),
  Inventory (group: Cars, Create Car, Logbook Management, Stock Take), Sales, then the other pages.
- Password-reset emails are sent through Resend. PHP mail() is switched off on this hosting.
  Add to app/config.php:
  'resend' => ['api_key' => 're_…', 'from' => 'Driveline Motors <no-reply@shilingilabs.co.ke>']
  (the sender's domain must be verified in Resend). An SMTP mailbox ('smtp' => [...]) also works.

## Database (automatic, schema v7)
- sourcings: seller_kra, owner_kra, owner_phone, buyer_kra, agreement_size, updated_by
- new table password_resets (one-time links, 60 minutes)

## Check after uploading
- Forgot password sends an e-mail through Resend from the 'from' address in app/config.php.
  The link opens /admin/?reset=…
- Existing passwords keep working; the stricter rules apply to new and changed passwords.
