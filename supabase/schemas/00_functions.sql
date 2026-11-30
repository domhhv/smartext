-- Utility functions for the application

-- Function to automatically update updated_at with current timestamp on row update
CREATE OR REPLACE FUNCTION "public"."update_updated_at_column"() RETURNS "trigger" --noqa
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;

-- Function to validate a file's parent: same owner, must be a folder, no cycles; type is immutable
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
