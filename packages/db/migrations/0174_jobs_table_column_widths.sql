ALTER TABLE "user_table_preferences"
ADD COLUMN "column_widths" jsonb DEFAULT '{}'::jsonb NOT NULL;
