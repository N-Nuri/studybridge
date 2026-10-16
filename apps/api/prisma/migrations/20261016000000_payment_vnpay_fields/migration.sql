-- Stripe was dropped in favour of VNPay: rename the provider column instead of drop/add
ALTER TABLE "payments" RENAME COLUMN "stripe_payment_id" TO "provider_ref";
ALTER TABLE "payments" ADD COLUMN "provider_txn_no" TEXT;
ALTER TABLE "payments" ADD COLUMN "provider_created_at" TEXT;
CREATE UNIQUE INDEX "payments_provider_ref_key" ON "payments"("provider_ref");
