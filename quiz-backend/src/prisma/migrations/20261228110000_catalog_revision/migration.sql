BEGIN;

CREATE TABLE "CatalogRevision" (
    "id" INTEGER PRIMARY KEY CHECK ("id" = 1),
    "version" BIGINT NOT NULL DEFAULT 1
);
INSERT INTO "CatalogRevision" ("id") VALUES (1);

-- Increment in the source transaction across Prisma, admin and direct SQL writes.
CREATE FUNCTION bump_public_catalog_revision() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE format('UPDATE %I."CatalogRevision" SET "version" = "version" + 1 WHERE "id" = 1', TG_TABLE_SCHEMA);
    RETURN NULL;
END;
$$;

CREATE TRIGGER catalog_quiz_write
AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "Quiz"
FOR EACH STATEMENT EXECUTE FUNCTION bump_public_catalog_revision();

CREATE TRIGGER catalog_quiz_scope_write
AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "QuizMajor"
FOR EACH STATEMENT EXECUTE FUNCTION bump_public_catalog_revision();

CREATE TRIGGER catalog_quiz_question_count
AFTER INSERT OR UPDATE OF "quizId" OR DELETE OR TRUNCATE ON "Question"
FOR EACH STATEMENT EXECUTE FUNCTION bump_public_catalog_revision();

CREATE TRIGGER catalog_category_write
AFTER UPDATE OF "name", "slug", "id" OR DELETE OR TRUNCATE ON "Category"
FOR EACH STATEMENT EXECUTE FUNCTION bump_public_catalog_revision();

CREATE TRIGGER catalog_major_write
AFTER UPDATE OF "name", "code", "id" OR DELETE OR TRUNCATE ON "Major"
FOR EACH STATEMENT EXECUTE FUNCTION bump_public_catalog_revision();

CREATE TRIGGER catalog_author_write
AFTER UPDATE OF "name", "avatar", "id" OR DELETE OR TRUNCATE ON "User"
FOR EACH STATEMENT EXECUTE FUNCTION bump_public_catalog_revision();

COMMIT;
