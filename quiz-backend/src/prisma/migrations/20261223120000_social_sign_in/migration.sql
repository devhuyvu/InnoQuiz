CREATE TYPE "SocialProvider" AS ENUM ('GOOGLE', 'FACEBOOK');

CREATE TABLE "SocialIdentity" (
    "provider" "SocialProvider" NOT NULL,
    "subject" VARCHAR(255) NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SocialIdentity_pkey" PRIMARY KEY ("provider", "subject"),
    CONSTRAINT "SocialIdentity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "SocialLoginAttempt" (
    "stateHash" CHAR(64) NOT NULL,
    "browserHash" CHAR(64) NOT NULL,
    "provider" "SocialProvider" NOT NULL,
    "userId" TEXT,
    "nonce" TEXT,
    "verifier" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SocialLoginAttempt_pkey" PRIMARY KEY ("stateHash"),
    CONSTRAINT "SocialLoginAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "SocialIdentity_userId_provider_key" ON "SocialIdentity"("userId", "provider");
CREATE INDEX "SocialLoginAttempt_expiresAt_idx" ON "SocialLoginAttempt"("expiresAt");
CREATE INDEX "SocialLoginAttempt_userId_provider_idx" ON "SocialLoginAttempt"("userId", "provider");
