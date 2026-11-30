CREATE TYPE "public"."file_type" AS ENUM ('file', 'folder');

DROP TRIGGER "enforce_document_folder_owner" ON "public"."documents";

DROP TRIGGER "prevent_folder_cycle" ON "public"."folders";

DROP TRIGGER "enforce_folder_parent_owner" ON "public"."folders";

DROP FUNCTION "public"."enforce_document_folder_owner"();

DROP FUNCTION "public"."enforce_folder_parent_owner"();

DROP FUNCTION "public"."prevent_folder_cycle"();

ALTER TABLE "public"."documents" DROP CONSTRAINT "documents_folder_id_fkey";

ALTER TABLE "public"."documents" RENAME TO "files";

ALTER INDEX "public"."documents_pkey" RENAME TO "files_pkey";

ALTER TABLE "public"."files" RENAME COLUMN "folder_id" TO "parent_id";

ALTER TABLE "public"."files" RENAME COLUMN "title" TO "name";

ALTER INDEX "public"."documents_folder_id_idx" RENAME TO "files_parent_id_idx";

ALTER TABLE "public"."files" ADD COLUMN "type" "public"."file_type" NOT NULL DEFAULT 'file'; -- noqa: CV10

ALTER POLICY "User can view their own documents" ON "public"."files"
RENAME TO "User can view their own files";

ALTER POLICY "Users must insert their own documents" ON "public"."files"
RENAME TO "Users must insert their own files";

ALTER POLICY "Users can update their own documents" ON "public"."files"
RENAME TO "Users can update their own files";

ALTER POLICY "Users can delete their own documents" ON "public"."files"
RENAME TO "Users can delete their own files";

-- Backfill: every folder becomes a "folder" row in files, keeping its id so existing parent links stay valid
INSERT INTO "public"."files" ("id", "user_id", "type", "name", "parent_id", "created_at", "updated_at")
SELECT
    "id",
    "user_id",
    'folder'::"public"."file_type", -- noqa: CV10
    "name",
    "parent_id",
    "created_at",
    "updated_at"
FROM "public"."folders";

ALTER TABLE "public"."files" ADD CONSTRAINT "files_parent_id_fkey" -- noqa: PG01
FOREIGN KEY ("parent_id") REFERENCES "public"."files" ("id") ON DELETE CASCADE;

ALTER TABLE "public"."files" ADD CONSTRAINT "files_folder_name_check"
CHECK ("type" = 'file' OR "name" IS NOT NULL); -- noqa: CV10

CREATE INDEX "files_user_id_idx" ON "public"."files" USING "btree" ("user_id"); -- noqa: PG01

DROP TABLE "public"."folders";

-- Guard: parent must be a folder of the same user, no cycles, and a row's type is immutable
CREATE OR REPLACE FUNCTION "public"."validate_file_parent"() RETURNS "trigger" --noqa
    LANGUAGE "plpgsql"
    AS $$
DECLARE
    "parent_owner" TEXT;
    "parent_type" "public"."file_type";
    "ancestor" UUID;
BEGIN
    IF TG_OP = 'UPDATE' AND NEW.type IS DISTINCT FROM OLD.type THEN
        RAISE EXCEPTION 'file type cannot be changed';
    END IF;

    IF NEW.parent_id IS NULL THEN
        RETURN NEW;
    END IF;

    IF NEW.parent_id = NEW.id THEN
        RAISE EXCEPTION 'file cannot be its own ancestor';
    END IF;

    SELECT "user_id", "type" INTO "parent_owner", "parent_type"
    FROM "public"."files"
    WHERE "id" = NEW.parent_id;

    IF "parent_owner" IS NULL OR "parent_owner" IS DISTINCT FROM NEW.user_id THEN
        RAISE EXCEPTION 'parent folder must belong to the same user';
    END IF;

    IF "parent_type" IS DISTINCT FROM 'folder' THEN
        RAISE EXCEPTION 'parent must be a folder';
    END IF;

    IF NEW.type = 'folder' THEN
        FOR "ancestor" IN
            WITH RECURSIVE "ancestors" AS (
                SELECT "id", "parent_id"
                FROM "public"."files"
                WHERE "id" = NEW.parent_id
                UNION ALL
                SELECT "f"."id", "f"."parent_id"
                FROM "public"."files" AS "f"
                INNER JOIN "ancestors" AS "a" ON "f"."id" = "a"."parent_id"
            )
            SELECT "id" FROM "ancestors"
        LOOP
            IF "ancestor" = NEW.id THEN
                RAISE EXCEPTION 'file cannot be its own ancestor';
            END IF;
        END LOOP;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER "validate_file_parent" BEFORE INSERT OR UPDATE ON "public"."files"
FOR EACH ROW EXECUTE FUNCTION "public"."validate_file_parent"();
