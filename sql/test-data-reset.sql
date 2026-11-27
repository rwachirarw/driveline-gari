-- TEST DATABASE ONLY (njiasmar_garitest). Never run this on the live database.
-- Clears all test data, keeps staff accounts and settings, and leaves 5 cars (picked at random
-- from the test stock on 27 Nov 2026) as freshly sourced vehicles: each has an approved sourcing
-- record (SRC-0001..0005) and is Pending Inspection, ready for testing sourcing and inventory.
-- Names, ID numbers, KRA PINs, chassis and engine numbers below are made up for testing.
SET FOREIGN_KEY_CHECKS = 0;
START TRANSACTION;
DELETE FROM audit_log;
DELETE FROM car_costs;
DELETE FROM car_logbook_log;
DELETE FROM car_payouts;
DELETE FROM car_status_log;
DELETE FROM enquiries;
DELETE FROM expenses;
DELETE FROM inspections;
DELETE FROM loan_charges;
DELETE FROM loans;
DELETE FROM login_attempts;
DELETE FROM password_resets;
DELETE FROM payments;
DELETE FROM sales;
DELETE FROM sourcings;
DELETE FROM stocktakes;
DELETE FROM car_photos WHERE car_id NOT IN (5,34,39,19,22);
DELETE FROM cars WHERE id NOT IN (5,34,39,19,22);
INSERT INTO sourcings (id, status, car_id, plate, make, model, year, color, chassis, engine_no, logbook_no, ownership, location,
  seller_name, seller_id_no, seller_kra, seller_phone, owner_name, owner_id_no, owner_kra, owner_phone,
  buyer_type, buyer_name, buyer_id_no, buyer_kra, buyer_phone, agreed_price, deposit, commission, arrangement, sourcing_date,
  approved_by, approved_at, submitted_at, created_by, created_at)
SELECT 1, 'approved', id, plate, 'Toyota', 'Fielder Hybrid', 2016, 'White', 'NKE165-7123456', '1NZ-X123456', 'LBK 1000005', 'yard', 'yard',
  'Moses Kibet', '21151076', 'A012345678K', '0722638009', NULL, NULL, NULL, NULL,
  'staff', 'Emmanuel', '31865090', NULL, '0718650190', 1050000, 1050000, 0, 'Paid in full', '2026-11-03',
  1, '2026-11-03 15:00:00', '2026-11-03 11:00:00', 3, '2026-11-03 10:30:00'
FROM cars WHERE id = 5;
UPDATE cars SET make = 'Toyota', model = 'Fielder Hybrid', year = 2016, color = 'White', chassis = 'NKE165-7123456', engine_no = '1NZ-X123456', logbook_no = 'LBK 1000005',
  status = 'prep', sold_date = NULL, in_date = '2026-11-03', featured = 0, inspection = NULL, mileage = NULL, condition_grade = NULL,
  status_note = NULL, status_date = NULL, logbook_status = 'not_received', logbook_file = NULL, agreement_file = NULL,
  ownership = 'yard', location = 'yard', sourcing_id = 1,
  seller_name = 'Moses Kibet', seller_phone = '0722638009', owner_name = NULL, owner_id_no = NULL, seller_amount = 1050000,
  buy_price = 1050000, updated_at = NOW()
WHERE id = 5;
INSERT INTO sourcings (id, status, car_id, plate, make, model, year, color, chassis, engine_no, logbook_no, ownership, location,
  seller_name, seller_id_no, seller_kra, seller_phone, owner_name, owner_id_no, owner_kra, owner_phone,
  buyer_type, buyer_name, buyer_id_no, buyer_kra, buyer_phone, agreed_price, deposit, commission, arrangement, sourcing_date,
  approved_by, approved_at, submitted_at, created_by, created_at)
SELECT 2, 'approved', id, plate, 'Toyota', 'Corolla NZE', 2012, 'Silver', 'NZE141-6234567', '1NZ-B234567', 'LBK 1000034', 'third', 'yard',
  'Grace Wanjiku', '24567890', 'A007654321B', '0711234567', 'Grace Wanjiku', '24567890', 'A007654321B', '0711234567',
  'staff', 'Emmanuel', '31865090', NULL, '0718650190', 720000, 200000, 30000, 'Balance within 30 days', '2026-11-08',
  1, '2026-11-08 15:00:00', '2026-11-08 11:00:00', 3, '2026-11-08 10:30:00'
FROM cars WHERE id = 34;
UPDATE cars SET make = 'Toyota', model = 'Corolla NZE', year = 2012, color = 'Silver', chassis = 'NZE141-6234567', engine_no = '1NZ-B234567', logbook_no = 'LBK 1000034',
  status = 'prep', sold_date = NULL, in_date = '2026-11-08', featured = 0, inspection = NULL, mileage = NULL, condition_grade = NULL,
  status_note = NULL, status_date = NULL, logbook_status = 'not_received', logbook_file = NULL, agreement_file = NULL,
  ownership = 'consignment', location = 'yard', sourcing_id = 2,
  seller_name = 'Grace Wanjiku', seller_phone = '0711234567', owner_name = 'Grace Wanjiku', owner_id_no = '24567890', seller_amount = 720000,
  buy_price = NULL, updated_at = NOW()
WHERE id = 34;
INSERT INTO sourcings (id, status, car_id, plate, make, model, year, color, chassis, engine_no, logbook_no, ownership, location,
  seller_name, seller_id_no, seller_kra, seller_phone, owner_name, owner_id_no, owner_kra, owner_phone,
  buyer_type, buyer_name, buyer_id_no, buyer_kra, buyer_phone, agreed_price, deposit, commission, arrangement, sourcing_date,
  approved_by, approved_at, submitted_at, created_by, created_at)
SELECT 3, 'approved', id, plate, 'Mazda', 'Demio', 2014, 'Red', 'DJ3FS-3456789', 'P3-VPS345678', 'LBK 1000039', 'yard', 'yard',
  'Peter Kibet', '25678901', 'A004567891Z', '0700987654', NULL, NULL, NULL, NULL,
  'staff', 'Emmanuel', '31865090', NULL, '0718650190', 560000, 560000, 0, 'Paid in full', '2026-11-12',
  1, '2026-11-12 15:00:00', '2026-11-12 11:00:00', 3, '2026-11-12 10:30:00'
FROM cars WHERE id = 39;
UPDATE cars SET make = 'Mazda', model = 'Demio', year = 2014, color = 'Red', chassis = 'DJ3FS-3456789', engine_no = 'P3-VPS345678', logbook_no = 'LBK 1000039',
  status = 'prep', sold_date = NULL, in_date = '2026-11-12', featured = 0, inspection = NULL, mileage = NULL, condition_grade = NULL,
  status_note = NULL, status_date = NULL, logbook_status = 'not_received', logbook_file = NULL, agreement_file = NULL,
  ownership = 'yard', location = 'yard', sourcing_id = 3,
  seller_name = 'Peter Kibet', seller_phone = '0700987654', owner_name = NULL, owner_id_no = NULL, seller_amount = 560000,
  buy_price = 560000, updated_at = NOW()
WHERE id = 39;
INSERT INTO sourcings (id, status, car_id, plate, make, model, year, color, chassis, engine_no, logbook_no, ownership, location,
  seller_name, seller_id_no, seller_kra, seller_phone, owner_name, owner_id_no, owner_kra, owner_phone,
  buyer_type, buyer_name, buyer_id_no, buyer_kra, buyer_phone, agreed_price, deposit, commission, arrangement, sourcing_date,
  approved_by, approved_at, submitted_at, created_by, created_at)
SELECT 4, 'approved', id, plate, 'Subaru', 'Impreza', 2013, 'Blue', 'GP2-5678901', 'FB16-F567890', 'LBK 1000019', 'third', 'offsite',
  'David Rotich', '26789012', 'A019283746M', '0705112233', 'Mary Chepkemoi', '27890123', 'A009876543P', '0724567890',
  'staff', 'Emmanuel', '31865090', NULL, '0718650190', 800000, 0, 40000, 'Balance within 30 days', '2026-11-18',
  1, '2026-11-18 15:00:00', '2026-11-18 11:00:00', 3, '2026-11-18 10:30:00'
FROM cars WHERE id = 19;
UPDATE cars SET make = 'Subaru', model = 'Impreza', year = 2013, color = 'Blue', chassis = 'GP2-5678901', engine_no = 'FB16-F567890', logbook_no = 'LBK 1000019',
  status = 'prep', sold_date = NULL, in_date = '2026-11-18', featured = 0, inspection = NULL, mileage = NULL, condition_grade = NULL,
  status_note = NULL, status_date = NULL, logbook_status = 'not_received', logbook_file = NULL, agreement_file = NULL,
  ownership = 'consignment', location = 'offsite', sourcing_id = 4,
  seller_name = 'David Rotich', seller_phone = '0705112233', owner_name = 'Mary Chepkemoi', owner_id_no = '27890123', seller_amount = 800000,
  buy_price = NULL, updated_at = NOW()
WHERE id = 19;
INSERT INTO sourcings (id, status, car_id, plate, make, model, year, color, chassis, engine_no, logbook_no, ownership, location,
  seller_name, seller_id_no, seller_kra, seller_phone, owner_name, owner_id_no, owner_kra, owner_phone,
  buyer_type, buyer_name, buyer_id_no, buyer_kra, buyer_phone, agreed_price, deposit, commission, arrangement, sourcing_date,
  approved_by, approved_at, submitted_at, created_by, created_at)
SELECT 5, 'approved', id, plate, 'Toyota', 'Passo', 2015, 'White', 'KGC30-7890123', '1KR-G789012', 'LBK 1000022', 'yard', 'yard',
  'Joy Atieno', '28901234', 'A003456789K', '0722000222', NULL, NULL, NULL, NULL,
  'staff', 'Emmanuel', '31865090', NULL, '0718650190', 520000, 300000, 0, 'Balance within 30 days', '2026-11-24',
  1, '2026-11-24 15:00:00', '2026-11-24 11:00:00', 3, '2026-11-24 10:30:00'
FROM cars WHERE id = 22;
UPDATE cars SET make = 'Toyota', model = 'Passo', year = 2015, color = 'White', chassis = 'KGC30-7890123', engine_no = '1KR-G789012', logbook_no = 'LBK 1000022',
  status = 'prep', sold_date = NULL, in_date = '2026-11-24', featured = 0, inspection = NULL, mileage = NULL, condition_grade = NULL,
  status_note = NULL, status_date = NULL, logbook_status = 'not_received', logbook_file = NULL, agreement_file = NULL,
  ownership = 'yard', location = 'yard', sourcing_id = 5,
  seller_name = 'Joy Atieno', seller_phone = '0722000222', owner_name = NULL, owner_id_no = NULL, seller_amount = 520000,
  buy_price = 520000, updated_at = NOW()
WHERE id = 22;
ALTER TABLE sourcings AUTO_INCREMENT = 6;
COMMIT;
SET FOREIGN_KEY_CHECKS = 1;
