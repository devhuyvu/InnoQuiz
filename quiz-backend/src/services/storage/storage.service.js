import crypto from "crypto";
import sharp from "sharp";
import { localStorageDriver } from "./local.storage.js";
import { databaseSchema, prisma } from "../../config/DB.js";
import { assertQuizDefinitionEditable } from "../../domain/quiz-integrity.js";
import ApiError from "../../utils/ApiError.js";
import { StatusCodes } from "http-status-codes";

const questionOwner = { id: true, quizId: true, quiz: { select: { authorId: true } } };

function assertAuthor(userId, quiz) {
  if (!quiz) throw new ApiError(404, "Không tìm thấy nội dung đề thi.");
  if (!userId || quiz.authorId !== userId) throw new ApiError(403, "Chỉ tác giả được thay đổi ảnh của đề thi.");
}

export function isQuizMediaKey(key, quizId) {
  return typeof key === "string" && key.startsWith(`quizzes/${quizId}/`) &&
    /^quizzes\/[\w-]+\/(cover|questions\/[\w-]+\/(answers\/[\w-]+\/)?images)\/[\w-]+\.webp$/.test(key);
}

export class StorageService {
  constructor(driver = localStorageDriver, db = prisma) {
    this.driver = driver;
    this.db = db;
  }

  /**
   * Process and convert image to WebP with size constraints
   */
  async optimizeImage(fileBuffer, { maxWidth = 1920, maxHeight = 1080, quality = 85 } = {}) {
    try {
      const image = sharp(fileBuffer).rotate(); // auto-orient from EXIF
      const metadata = await image.metadata();

      let pipeline = image;

      if (
        (metadata.width && metadata.width > maxWidth) ||
        (metadata.height && metadata.height > maxHeight)
      ) {
        pipeline = pipeline.resize(maxWidth, maxHeight, {
          fit: "inside",
          withoutEnlargement: true,
        });
      }

      const webpBuffer = await pipeline
        .webp({ quality })
        .toBuffer();

      const optimizedMeta = await sharp(webpBuffer).metadata();

      return {
        buffer: webpBuffer,
        width: optimizedMeta.width || null,
        height: optimizedMeta.height || null,
        size: webpBuffer.length,
        mimeType: "image/webp",
      };
    } catch {
      throw new ApiError(400, "Không đọc được ảnh. Hãy chọn tệp ảnh hợp lệ.");
    }
  }

  /**
   * 1. USER AVATAR
   * Path: storage/users/{userId}/avatar/{uuid}.webp
   */
  async uploadUserAvatar(userId, fileBuffer, _originalMimeType = "image/jpeg") {
    if (!userId) throw new ApiError(StatusCodes.BAD_REQUEST, "User ID is required");
    if (!fileBuffer || fileBuffer.length === 0) {
      throw new ApiError(StatusCodes.BAD_REQUEST, "No image file provided");
    }

    // 1. Resize & convert to 512x512 WebP (Quality 85%)
    const { buffer } = await this.optimizeImage(fileBuffer, {
      maxWidth: 512,
      maxHeight: 512,
      quality: 85,
    });

    const fileUuid = crypto.randomUUID().replace(/-/g, "");
    const storageKey = `users/${userId}/avatar/${fileUuid}.webp`;

    // 2. Fetch current user to find old avatar
    const currentUser = await this.db.user.findUnique({
      where: { id: userId },
      select: { avatarKey: true, avatar: true },
    });

    // 3. Upload new avatar
    const avatarUrl = await this.driver.upload(buffer, storageKey, "image/webp");

    // 4. Update Database
    await this.db.user.update({
      where: { id: userId },
      data: {
        avatarKey: storageKey,
        avatarUrl,
        avatar: avatarUrl, // for backwards compatibility
      },
    });

    // 5. Safely clean up old avatar file
    if (currentUser?.avatarKey && currentUser.avatarKey !== storageKey) {
      await this.driver.delete(currentUser.avatarKey);
    }

    return {
      storageKey,
      avatarKey: storageKey,
      avatarUrl,
      url: avatarUrl,
    };
  }

  /**
   * 2. QUIZ COVER
   * Path: storage/quizzes/{quizId}/cover/{uuid}.webp
   */
  async uploadQuizCover(userId, quizId, fileBuffer) {
    const quiz = await this.db.quiz.findUnique({
      where: { id: quizId }, select: { authorId: true, coverKey: true },
    });
    assertAuthor(userId, quiz);
    const { buffer } = await this.optimizeImage(fileBuffer, { maxWidth: 1280, maxHeight: 720 });
    const directory = `quizzes/${quizId}/cover/`;
    const storageKey = `${directory}${crypto.randomUUID()}.webp`;
    const coverUrl = await this.driver.upload(buffer, storageKey, "image/webp");
    try {
      await this.db.quiz.update({
        where: { id: quizId, authorId: userId, coverKey: quiz.coverKey },
        data: { coverKey: storageKey, coverUrl },
      });
    } catch (error) {
      await this.driver.delete(storageKey);
      if (error.code === "P2025") throw new ApiError(409, "Ảnh bìa vừa thay đổi. Hãy tải lại đề thi.");
      throw error;
    }
    if (isQuizMediaKey(quiz.coverKey, quizId) && quiz.coverKey.startsWith(directory)) {
      await this.driver.delete(quiz.coverKey);
    }
    return { storageKey, coverKey: storageKey, coverUrl, url: coverUrl };
  }

  async uploadQuestionImage(userId, questionId, fileBuffer, originalName) {
    const question = await this.db.question.findUnique({ where: { id: questionId }, select: questionOwner });
    return this.#attachImage(userId, question, null, fileBuffer, originalName);
  }

  async uploadAnswerImage(userId, answerId, fileBuffer, originalName) {
    const answer = await this.db.answer.findUnique({
      where: { id: answerId }, select: { question: { select: questionOwner } },
    });
    return this.#attachImage(userId, answer?.question, answerId, fileBuffer, originalName);
  }

  async #attachImage(userId, question, answerId, fileBuffer, originalName) {
    assertAuthor(userId, question?.quiz);
    const { buffer, width, height, size, mimeType } = await this.optimizeImage(fileBuffer);
    const owner = answerId ? { answerId } : { questionId: question.id };
    const suffix = answerId ? `/answers/${answerId}` : "";
    const storageKey = `quizzes/${question.quizId}/questions/${question.id}${suffix}/images/${crypto.randomUUID()}.webp`;
    const url = await this.driver.upload(buffer, storageKey, mimeType);
    try {
      const media = await this.db.$transaction(async tx => {
        await assertQuizDefinitionEditable(tx, question.quizId, databaseSchema);
        const model = answerId ? tx.answerMedia : tx.questionMedia;
        const order = await model.count({ where: owner });
        return model.create({
          data: { ...owner, type: "IMAGE", originalName, storageKey, mimeType, size, width, height, order },
        });
      });
      return { id: media.id, storageKey, url, width, height, size };
    } catch (error) {
      await this.driver.delete(storageKey);
      throw error;
    }
  }

  async deleteQuestionMedia(userId, mediaId) {
    const media = await this.db.questionMedia.findUnique({
      where: { id: mediaId }, select: { storageKey: true, question: { select: questionOwner } },
    });
    assertAuthor(userId, media?.question.quiz);
    const { quizId, id: questionId } = media.question;
    await this.db.$transaction(async tx => {
      await assertQuizDefinitionEditable(tx, quizId, databaseSchema);
      await tx.questionMedia.delete({ where: { id: mediaId, questionId } });
    });
    if (isQuizMediaKey(media.storageKey, quizId) &&
        media.storageKey.startsWith(`quizzes/${quizId}/questions/${questionId}/images/`)) {
      await this.driver.delete(media.storageKey);
    }
    return { success: true };
  }

  /**
   * 4. DOCUMENT IMPORT SOURCE (PDF / DOCX)
   * Path: storage/imports/{importId}/source/{fileName}
   */
  async uploadImportSource(userId, fileBuffer, originalName, mimeType = "application/pdf") {
    const importId = crypto.randomUUID();
    const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storageKey = `imports/${importId}/source/${safeName}`;

    await this.driver.upload(fileBuffer, storageKey, mimeType);

    const importRecord = await this.db.quizImport.create({
      data: {
        id: importId,
        userId,
        originalName,
        sourceFileKey: storageKey,
        mimeType,
        fileSize: fileBuffer.length,
        status: "PENDING",
      },
    });

    return {
      importId: importRecord.id,
      storageKey,
      originalName,
      fileSize: fileBuffer.length,
    };
  }

  /**
   * 5. EXTRACTED IMPORT IMAGE
   * Path: storage/imports/{importId}/extracted/images/{uuid}.webp
   */
  async uploadExtractedImportImage(importId, fileBuffer) {
    const { buffer, width, height, size } = await this.optimizeImage(fileBuffer, {
      maxWidth: 1920,
      maxHeight: 1080,
      quality: 85,
    });

    const fileUuid = crypto.randomUUID().replace(/-/g, "");
    const storageKey = `imports/${importId}/extracted/images/${fileUuid}.webp`;

    const publicUrl = await this.driver.upload(buffer, storageKey, "image/webp");

    return {
      storageKey,
      url: publicUrl,
      width,
      height,
      size,
    };
  }

  /**
   * Generic driver pass-throughs
   */
  getUrl(key) {
    return this.driver.getUrl(key);
  }

  async delete(key) {
    return this.driver.delete(key);
  }

  async deleteDirectory(prefix) {
    if (this.driver.deleteDirectory) {
      return this.driver.deleteDirectory(prefix);
    }
  }
}

export const storageService = new StorageService(localStorageDriver);
