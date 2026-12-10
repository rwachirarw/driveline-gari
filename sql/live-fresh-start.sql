-- LIVE DATABASE (njiasmar_gari), ONE-OFF, AT HANDOVER. Run it once, after taking a backup.
-- Gives Driveline Motors a clean start on https://driveline.shilingilabs.co.ke:
--   kept:    the Owner accounts and every setting (business profile, payment details, sales rules,
--            lists and options, notification switches)
--   emptied: cars, photos, sourcing, inspections, sales, customers, payments, loans, expenses,
--            logbooks, the activity log and all other staff accounts
-- Numbering starts again from 1 (SRC-…-000001, SAL-…-00001, RCP-0001, CUS-00001).
-- Run it AFTER the new version is deployed and the site has been opened once (so the database
-- is upgraded to the current version first).
--
-- Safety: every delete below runs only when @go = 1, which needs BOTH
--   - this database to be njiasmar_gari (the live one), and
--   - at least one active Owner account to keep (so nobody is locked out).
-- On any other database the script deletes nothing. The first result shows which it was.

SET @go = (DATABASE() = 'njiasmar_gari')
  AND (SELECT COUNT(*) FROM users WHERE role = 'owner' AND active = 1) > 0;
SELECT DATABASE() AS this_database,
  IF(@go, 'OK: clearing the live database', 'STOPPED: not the live database, or no active Owner. Nothing will be deleted.') AS result;

SET FOREIGN_KEY_CHECKS = 0;
DELETE FROM audit_log WHERE @go;
DELETE FROM car_costs WHERE @go;
DELETE FROM car_logbook_log WHERE @go;
DELETE FROM car_payouts WHERE @go;
DELETE FROM car_photos WHERE @go;
DELETE FROM car_status_log WHERE @go;
DELETE FROM cars WHERE @go;
DELETE FROM customers WHERE @go;
DELETE FROM enquiries WHERE @go;
DELETE FROM expenses WHERE @go;
DELETE FROM inspections WHERE @go;
DELETE FROM loan_charges WHERE @go;
DELETE FROM loans WHERE @go;
DELETE FROM login_attempts WHERE @go;
DELETE FROM password_resets WHERE @go;
DELETE FROM payments WHERE @go;
DELETE FROM sales WHERE @go;
DELETE FROM sourcings WHERE @go;
DELETE FROM stocktakes WHERE @go;
-- staff accounts: only the Owner accounts stay; the owner adds staff again from Settings → Users & Roles
DELETE FROM password_history WHERE @go AND user_id NOT IN (SELECT id FROM (SELECT id FROM users WHERE role = 'owner') o);
DELETE FROM users WHERE @go AND role <> 'owner';
SET FOREIGN_KEY_CHECKS = 1;

-- start numbering from 1 again (on a table that still has rows this changes nothing)
ALTER TABLE audit_log AUTO_INCREMENT = 1;
ALTER TABLE car_costs AUTO_INCREMENT = 1;
ALTER TABLE car_logbook_log AUTO_INCREMENT = 1;
ALTER TABLE car_payouts AUTO_INCREMENT = 1;
ALTER TABLE car_photos AUTO_INCREMENT = 1;
ALTER TABLE car_status_log AUTO_INCREMENT = 1;
ALTER TABLE cars AUTO_INCREMENT = 1;
ALTER TABLE customers AUTO_INCREMENT = 1;
ALTER TABLE enquiries AUTO_INCREMENT = 1;
ALTER TABLE expenses AUTO_INCREMENT = 1;
ALTER TABLE inspections AUTO_INCREMENT = 1;
ALTER TABLE loan_charges AUTO_INCREMENT = 1;
ALTER TABLE loans AUTO_INCREMENT = 1;
ALTER TABLE login_attempts AUTO_INCREMENT = 1;
ALTER TABLE password_resets AUTO_INCREMENT = 1;
ALTER TABLE payments AUTO_INCREMENT = 1;
ALTER TABLE sales AUTO_INCREMENT = 1;
ALTER TABLE sourcings AUTO_INCREMENT = 1;
ALTER TABLE stocktakes AUTO_INCREMENT = 1;

-- What is left: the Owner accounts, and 0 cars / 0 sales / 0 customers
SELECT id, name, email, role, active FROM users;
SELECT (SELECT COUNT(*) FROM cars) AS cars, (SELECT COUNT(*) FROM sales) AS sales, (SELECT COUNT(*) FROM customers) AS customers;
