/*
  Warnings:

  - You are about to drop the column `tenantId` on the `users` table. All the data in the column will be lost.
  - You are about to drop the `bank_slips` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `invoice_items` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `invoices` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `suppliers` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `tenants` table. If the table is not empty, all the data it contains will be lost.
  - Added the required column `companyId` to the `users` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "bank_slips" DROP CONSTRAINT "bank_slips_invoiceId_fkey";

-- DropForeignKey
ALTER TABLE "bank_slips" DROP CONSTRAINT "bank_slips_tenantId_fkey";

-- DropForeignKey
ALTER TABLE "invoice_items" DROP CONSTRAINT "invoice_items_invoiceId_fkey";

-- DropForeignKey
ALTER TABLE "invoices" DROP CONSTRAINT "invoices_supplierId_fkey";

-- DropForeignKey
ALTER TABLE "invoices" DROP CONSTRAINT "invoices_tenantId_fkey";

-- DropForeignKey
ALTER TABLE "suppliers" DROP CONSTRAINT "suppliers_tenantId_fkey";

-- DropForeignKey
ALTER TABLE "users" DROP CONSTRAINT "users_tenantId_fkey";

-- AlterTable
ALTER TABLE "users" DROP COLUMN "tenantId",
ADD COLUMN     "companyId" TEXT NOT NULL;

-- DropTable
DROP TABLE "bank_slips";

-- DropTable
DROP TABLE "invoice_items";

-- DropTable
DROP TABLE "invoices";

-- DropTable
DROP TABLE "suppliers";

-- DropTable
DROP TABLE "tenants";

-- CreateTable
CREATE TABLE "companies" (
    "id" TEXT NOT NULL,
    "cnpj" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "stateRegistration" TEXT,
    "uf" TEXT,
    "taxRegime" TEXT,
    "defaultEnvironment" TEXT NOT NULL DEFAULT 'HOMOLOGACAO',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "digital_certificates" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'A1',
    "encryptedPfx" BYTEA,
    "encryptedPassword" TEXT NOT NULL,
    "validFrom" TIMESTAMP(3),
    "validUntil" TIMESTAMP(3),
    "subjectCnpj" TEXT,
    "issuer" TEXT,
    "serialNumber" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "lastValidatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "digital_certificates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fiscal_documents" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "accessKey" TEXT NOT NULL,
    "model" TEXT NOT NULL DEFAULT '55',
    "series" TEXT,
    "number" TEXT,
    "issuerCnpj" TEXT,
    "issuerName" TEXT,
    "recipientCnpj" TEXT,
    "recipientName" TEXT,
    "totalValue" DOUBLE PRECISION,
    "issueDate" TIMESTAMP(3),
    "type" TEXT NOT NULL DEFAULT 'IN',
    "sefazStatus" TEXT NOT NULL DEFAULT 'AUTHORIZED',
    "xmlUrl" TEXT,
    "protocol" TEXT,
    "nsu" TEXT,
    "source" TEXT NOT NULL DEFAULT 'UPLOAD',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fiscal_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dfe_sync_states" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "lastNsu" TEXT NOT NULL DEFAULT '0',
    "ultNsu" TEXT NOT NULL DEFAULT '0',
    "maxNsu" TEXT NOT NULL DEFAULT '0',
    "lastSyncAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'IDLE',
    "error" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dfe_sync_states_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manifestation_events" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "protocol" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "xmlUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "manifestation_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "return_invoices" (
    "id" TEXT NOT NULL,
    "originalDocumentId" TEXT NOT NULL,
    "generatedDocumentId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "return_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "companies_cnpj_key" ON "companies"("cnpj");

-- CreateIndex
CREATE UNIQUE INDEX "fiscal_documents_accessKey_key" ON "fiscal_documents"("accessKey");

-- CreateIndex
CREATE UNIQUE INDEX "dfe_sync_states_companyId_key" ON "dfe_sync_states"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "return_invoices_generatedDocumentId_key" ON "return_invoices"("generatedDocumentId");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "digital_certificates" ADD CONSTRAINT "digital_certificates_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiscal_documents" ADD CONSTRAINT "fiscal_documents_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dfe_sync_states" ADD CONSTRAINT "dfe_sync_states_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manifestation_events" ADD CONSTRAINT "manifestation_events_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "fiscal_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_invoices" ADD CONSTRAINT "return_invoices_originalDocumentId_fkey" FOREIGN KEY ("originalDocumentId") REFERENCES "fiscal_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_invoices" ADD CONSTRAINT "return_invoices_generatedDocumentId_fkey" FOREIGN KEY ("generatedDocumentId") REFERENCES "fiscal_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;
