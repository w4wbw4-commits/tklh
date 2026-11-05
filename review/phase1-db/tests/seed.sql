-- Synthetic data only.
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-0000000000c1','c1@test.invalid'),
 ('00000000-0000-0000-0000-0000000000c2','c2@test.invalid'),
 ('00000000-0000-0000-0000-0000000000b1','v1@test.invalid');
insert into platform_settings(commission_percent,vat_percent,auto_release_days,currency) values (12,15,3,'SAR');
insert into vendors(id,user_id,business_name,category,weekday_price,weekend_price,men_weekday_price,men_weekend_price,women_weekday_price,women_weekend_price,approval_status,active,men_capacity,women_capacity) values
 ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','Test Hall','hall',1000,1200,1000,1200,1000,1200,'approved',true,100,100),
 ('00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000b1','Test Photo','photography',500,600,null,null,null,null,'approved',true,null,null),
 ('00000000-0000-0000-0000-0000000000a3','00000000-0000-0000-0000-0000000000b1','Test Decor','decor',800,900,null,null,null,null,'approved',true,null,null);
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000ad','admin@test.invalid'),('00000000-0000-0000-0000-0000000000b2','v2@test.invalid');
insert into user_roles(user_id,role) values ('00000000-0000-0000-0000-0000000000ad','admin') on conflict do nothing;
insert into vendors(id,user_id,business_name,category,weekday_price,weekend_price,approval_status,active) values
 ('00000000-0000-0000-0000-0000000000a4','00000000-0000-0000-0000-0000000000b2','Test Catering','catering',700,800,'approved',true);
insert into vendors(id,user_id,business_name,category,weekday_price,weekend_price,approval_status,active) values
 ('00000000-0000-0000-0000-0000000000a5','00000000-0000-0000-0000-0000000000b2','Backup Decor','decor',800,900,'approved',true);
