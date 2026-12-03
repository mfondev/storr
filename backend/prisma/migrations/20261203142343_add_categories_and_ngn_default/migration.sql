-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "Category" ADD VALUE 'VEHICLE';
ALTER TYPE "Category" ADD VALUE 'CLOTHING';

-- AlterTable
ALTER TABLE "Item" ALTER COLUMN "currency" SET DEFAULT 'NGN';
