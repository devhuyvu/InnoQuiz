CREATE TABLE "SystemNotification" (
    "id" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "message" VARCHAR(2000) NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SystemNotification_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SystemNotificationReceipt" (
    "notificationId" UUID NOT NULL,
    "userId" TEXT NOT NULL,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "dismissed" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "SystemNotificationReceipt_pkey" PRIMARY KEY ("notificationId", "userId")
);

CREATE INDEX "SystemNotification_createdAt_id_idx" ON "SystemNotification"("createdAt", "id");
CREATE INDEX "SystemNotificationReceipt_userId_idx" ON "SystemNotificationReceipt"("userId");

ALTER TABLE "SystemNotificationReceipt" ADD CONSTRAINT "SystemNotificationReceipt_notificationId_fkey"
    FOREIGN KEY ("notificationId") REFERENCES "SystemNotification"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SystemNotificationReceipt" ADD CONSTRAINT "SystemNotificationReceipt_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
