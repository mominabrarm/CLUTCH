-- CreateIndex
CREATE INDEX "licence_tests_learner_id_attempt_number_idx" ON "licence_tests"("learner_id", "attempt_number");

-- CreateIndex
CREATE INDEX "payments_paid_at_idx" ON "payments"("paid_at");
