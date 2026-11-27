-- CreateEnum
CREATE TYPE "TuitionInvoiceStatus" AS ENUM ('UNPAID', 'PARTIAL', 'PAID');

-- CreateEnum
CREATE TYPE "PaymentTransactionStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "KnowledgeBlock" AS ENUM ('GENERAL_EDUCATION', 'FOUNDATION', 'CORE_MAJOR', 'ELECTIVE_MAJOR', 'GRADUATION');

-- AlterTable
ALTER TABLE "semesters" ADD COLUMN "credit_unit_price" INTEGER NOT NULL DEFAULT 550000;

-- CreateTable
CREATE TABLE "tuition_invoices" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "semester_id" UUID NOT NULL,
    "invoice_code" VARCHAR(64) NOT NULL,
    "total_credits" INTEGER NOT NULL DEFAULT 0,
    "credit_unit_price" INTEGER NOT NULL DEFAULT 550000,
    "total_amount" INTEGER NOT NULL DEFAULT 0,
    "paid_amount" INTEGER NOT NULL DEFAULT 0,
    "status" "TuitionInvoiceStatus" NOT NULL DEFAULT 'UNPAID',
    "due_date" TIMESTAMPTZ,
    "paid_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "tuition_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tuition_payments" (
    "id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "transaction_ref" VARCHAR(64) NOT NULL,
    "amount" INTEGER NOT NULL,
    "bank_bin" VARCHAR(16) NOT NULL DEFAULT '970418',
    "bank_name" VARCHAR(64) NOT NULL DEFAULT 'BIDV',
    "account_no" VARCHAR(32) NOT NULL DEFAULT '21510001234567',
    "account_name" VARCHAR(160) NOT NULL DEFAULT 'TRUONG DAI HOC CONG NGHE DHQGHN',
    "transfer_content" VARCHAR(160) NOT NULL,
    "qr_image_url" TEXT NOT NULL,
    "status" "PaymentTransactionStatus" NOT NULL DEFAULT 'PENDING',
    "paid_at" TIMESTAMPTZ,
    "webhook_payload" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "tuition_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_programs" (
    "id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "major_code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "total_credits_required" INTEGER NOT NULL DEFAULT 135,
    "description" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "curriculum_programs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_courses" (
    "id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "subject_code" VARCHAR(32) NOT NULL,
    "title" VARCHAR(240) NOT NULL,
    "credits" INTEGER NOT NULL DEFAULT 3,
    "recommended_semester" INTEGER NOT NULL DEFAULT 1,
    "knowledge_block" "KnowledgeBlock" NOT NULL DEFAULT 'CORE_MAJOR',
    "is_mandatory" BOOLEAN NOT NULL DEFAULT true,
    "prerequisite_codes" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "curriculum_courses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tuition_invoices_invoice_code_key" ON "tuition_invoices"("invoice_code");

-- CreateIndex
CREATE UNIQUE INDEX "tuition_invoices_user_id_semester_id_key" ON "tuition_invoices"("user_id", "semester_id");

-- CreateIndex
CREATE INDEX "tuition_invoices_semester_id_status_idx" ON "tuition_invoices"("semester_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "tuition_payments_transaction_ref_key" ON "tuition_payments"("transaction_ref");

-- CreateIndex
CREATE INDEX "tuition_payments_invoice_id_status_idx" ON "tuition_payments"("invoice_id", "status");

-- CreateIndex
CREATE INDEX "tuition_payments_user_id_created_at_idx" ON "tuition_payments"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_programs_code_key" ON "curriculum_programs"("code");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_courses_program_id_subject_code_key" ON "curriculum_courses"("program_id", "subject_code");

-- CreateIndex
CREATE INDEX "curriculum_courses_program_id_recommended_semester_idx" ON "curriculum_courses"("program_id", "recommended_semester");

-- AddForeignKey
ALTER TABLE "tuition_invoices" ADD CONSTRAINT "tuition_invoices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tuition_invoices" ADD CONSTRAINT "tuition_invoices_semester_id_fkey" FOREIGN KEY ("semester_id") REFERENCES "semesters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tuition_payments" ADD CONSTRAINT "tuition_payments_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "tuition_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tuition_payments" ADD CONSTRAINT "tuition_payments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_courses" ADD CONSTRAINT "curriculum_courses_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "curriculum_programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
