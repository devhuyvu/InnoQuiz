-- Some installations already have these columns from an earlier schema sync.
ALTER TABLE "Category"
    ADD COLUMN IF NOT EXISTS "code" TEXT,
    ADD COLUMN IF NOT EXISTS "credits" INTEGER DEFAULT 3,
    ADD COLUMN IF NOT EXISTS "description" TEXT,
    ADD COLUMN IF NOT EXISTS "majorId" TEXT,
    ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'ACTIVE';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = '"Category"'::regclass AND conname = 'Category_majorId_fkey'
    ) THEN
        ALTER TABLE "Category" ADD CONSTRAINT "Category_majorId_fkey"
            FOREIGN KEY ("majorId") REFERENCES "Major"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;
