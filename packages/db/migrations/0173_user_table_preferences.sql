CREATE TABLE "user_table_preferences" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" text NOT NULL,
  "user_id" text NOT NULL,
  "table_key" text NOT NULL,
  "visible_columns" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "user_table_preferences" ADD CONSTRAINT "user_table_preferences_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "organization"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "user_table_preferences" ADD CONSTRAINT "user_table_preferences_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE cascade ON UPDATE no action;
CREATE UNIQUE INDEX "user_table_preferences_workspace_user_key_uidx" ON "user_table_preferences" USING btree ("workspace_id","user_id","table_key");
CREATE INDEX "user_table_preferences_user_idx" ON "user_table_preferences" USING btree ("workspace_id","user_id");