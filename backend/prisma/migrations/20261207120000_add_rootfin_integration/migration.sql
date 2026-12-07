-- CreateEnum
CREATE TYPE "RootfinSyncStatus" AS ENUM ('NOT_REQUIRED', 'PENDING', 'SYNCED', 'FAILED');

-- AlterTable
ALTER TABLE "Product"
ADD COLUMN "rootfinItemId" TEXT,
ADD COLUMN "lastRootfinSyncAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "ProductVariant"
ADD COLUMN "rootfinItemId" TEXT;

-- AlterTable
ALTER TABLE "Order"
ADD COLUMN "rootfinBillId" TEXT,
ADD COLUMN "rootfinSyncStatus" "RootfinSyncStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN "rootfinSyncedAt" TIMESTAMP(3),
ADD COLUMN "rootfinSyncError" TEXT,
ADD COLUMN "rootfinSyncAttempts" INTEGER NOT NULL DEFAULT 0;
