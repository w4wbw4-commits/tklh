-- SYNTHETIC browser fixture. Fake names, reserved .invalid emails, numbers in the unassigned +966500000xxx test range.
-- PostgREST reads the JWT from request.jwt.claims (json); keep the test runner's claim.sub working too.
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$
  SELECT COALESCE(nullif(current_setting('request.jwt.claim.sub', true), ''),
                  nullif(current_setting('request.jwt.claims', true), '')::json->>'sub')::uuid $f$;
DO $$BEGIN CREATE ROLE authenticator LOGIN NOINHERIT; EXCEPTION WHEN duplicate_object THEN NULL; END$$;
GRANT anon, authenticated, service_role TO authenticator;

UPDATE auth.users SET raw_user_meta_data = '{"full_name":"عميل تجريبي"}' WHERE id = '00000000-0000-0000-0000-0000000000c1';
INSERT INTO profiles(user_id, display_name, phone) VALUES
 ('00000000-0000-0000-0000-0000000000c1', 'عميل تجريبي', '+966500000101'),
 ('00000000-0000-0000-0000-0000000000c2', 'عميل تجريبي ٢', '+966500000102'),
 ('00000000-0000-0000-0000-0000000000b1', 'شريك تجريبي', '+966500000201'),
 ('00000000-0000-0000-0000-0000000000b2', 'شريك تجريبي ٢', '+966500000202'),
 ('00000000-0000-0000-0000-0000000000ad', 'مسؤول تجريبي', '+966500000301')
ON CONFLICT DO NOTHING;
INSERT INTO user_roles(user_id, role) VALUES
 ('00000000-0000-0000-0000-0000000000c1','customer'), ('00000000-0000-0000-0000-0000000000c2','customer'),
 ('00000000-0000-0000-0000-0000000000b1','vendor'), ('00000000-0000-0000-0000-0000000000b2','vendor')
ON CONFLICT DO NOTHING;
UPDATE vendors SET verified = true, city = 'الرياض', bio = 'مزود تجريبي — بيانات وهمية' WHERE id::text LIKE '00000000-0000-0000-0000-0000000000a%';
UPDATE vendors SET business_name = 'تنسيق احتياطي تجريبي' WHERE id = '00000000-0000-0000-0000-0000000000a5';
-- one more independent hall from another partner, so hiding one hall must not hide the others
INSERT INTO vendors(id,user_id,business_name,category,weekday_price,weekend_price,men_weekday_price,men_weekend_price,women_weekday_price,women_weekend_price,approval_status,active,verified,men_capacity,women_capacity,city)
VALUES ('00000000-0000-0000-0000-0000000000a6','00000000-0000-0000-0000-0000000000b2','قاعة تجريبية ٢','hall',900,1100,900,1100,900,1100,'approved',true,true,80,80,'الرياض');
UPDATE vendors SET business_name = 'قاعة تجريبية' WHERE id = '00000000-0000-0000-0000-0000000000a1';
UPDATE vendors SET business_name = 'تصوير تجريبي' WHERE id = '00000000-0000-0000-0000-0000000000a2';
UPDATE vendors SET business_name = 'تنسيق تجريبي' WHERE id = '00000000-0000-0000-0000-0000000000a3';
UPDATE vendors SET business_name = 'ضيافة تجريبية' WHERE id = '00000000-0000-0000-0000-0000000000a4';
INSERT INTO packages(id, vendor_id, name, price, active, approval_status, section, duration_hours) VALUES
 ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000a1','باقة القاعة الكاملة',1000,true,'approved','both',NULL),
 ('00000000-0000-0000-0000-0000000000f2','00000000-0000-0000-0000-0000000000a2','تصوير ساعتين',500,true,'approved','both',2),
 ('00000000-0000-0000-0000-0000000000f3','00000000-0000-0000-0000-0000000000a3','تنسيق أساسي',800,true,'approved','both',NULL),
 ('00000000-0000-0000-0000-0000000000f4','00000000-0000-0000-0000-0000000000a4','ضيافة أساسية',700,true,'approved','both',NULL),
 ('00000000-0000-0000-0000-0000000000f5','00000000-0000-0000-0000-0000000000a6','باقة القاعة ٢',900,true,'approved','both',NULL);
-- Hourly-only fake partner (Task 3): one photography vendor, so its calendar opens directly.
INSERT INTO auth.users(id,email) VALUES ('00000000-0000-0000-0000-0000000000b3','v3@test.invalid') ON CONFLICT DO NOTHING;
INSERT INTO profiles(user_id, display_name, phone) VALUES ('00000000-0000-0000-0000-0000000000b3','شريك تصوير تجريبي','+966500000203') ON CONFLICT DO NOTHING;
INSERT INTO user_roles(user_id, role) VALUES ('00000000-0000-0000-0000-0000000000b3','vendor') ON CONFLICT DO NOTHING;
INSERT INTO vendors(id,user_id,business_name,category,weekday_price,weekend_price,approval_status,active,verified,city)
VALUES ('00000000-0000-0000-0000-0000000000a7','00000000-0000-0000-0000-0000000000b3','تصوير بالساعة تجريبي','photography',400,500,'approved',true,true,'الرياض');
