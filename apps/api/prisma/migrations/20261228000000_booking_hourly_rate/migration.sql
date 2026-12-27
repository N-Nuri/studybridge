ALTER TABLE "bookings" ADD COLUMN "hourly_rate" DECIMAL(10,2);

-- Lịch đã trả tiền: suy ra đúng giá đã thu
UPDATE "bookings" b
SET "hourly_rate" = ROUND(p."amount" / (EXTRACT(EPOCH FROM (b."end_time" - b."start_time")) / 3600)::numeric, 2)
FROM "payments" p
WHERE p."booking_id" = b."id" AND p."status" IN ('PAID', 'REFUNDED') AND b."end_time" > b."start_time";

-- Còn lại: lấy giá hiện tại của gia sư
UPDATE "bookings" b
SET "hourly_rate" = t."hourly_rate"
FROM "tutor_profiles" t
WHERE t."id" = b."tutor_profile_id" AND b."hourly_rate" IS NULL;
