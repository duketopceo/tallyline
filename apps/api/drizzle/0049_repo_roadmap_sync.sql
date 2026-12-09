CREATE TABLE "repo_plan_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"repo_id" uuid NOT NULL,
	"path" text NOT NULL,
	"kind" text NOT NULL,
	"scope" text NOT NULL,
	"blob_sha" text,
	"title" text,
	"status" text,
	"milestone_id" uuid,
	"warnings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"removed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "repo_plan_sources_workspace_id_repo_id_path_unique" UNIQUE("workspace_id","repo_id","path"),
	CONSTRAINT "repo_plan_sources_workspace_id_repo_id_scope_unique" UNIQUE("workspace_id","repo_id","scope")
);
--> statement-breakpoint
ALTER TABLE "github_repos" ADD COLUMN "sync_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "github_repos" ADD COLUMN "pending_sha" text;--> statement-breakpoint
ALTER TABLE "github_repos" ADD COLUMN "last_synced_sha" text;--> statement-breakpoint
ALTER TABLE "github_repos" ADD COLUMN "sync_status" text DEFAULT 'disabled' NOT NULL;--> statement-breakpoint
ALTER TABLE "github_repos" ADD COLUMN "sync_error_code" text;--> statement-breakpoint
ALTER TABLE "github_repos" ADD COLUMN "synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "github_repos" ADD COLUMN "sync_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "github_repos" ADD COLUMN "next_sync_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "github_repos" ADD COLUMN "last_resync_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "project_milestones" ADD COLUMN "source_repo_id" uuid;--> statement-breakpoint
ALTER TABLE "project_milestones" ADD COLUMN "source_path" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "repo_sync_allowed_owners" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "repo_plan_sources" ADD CONSTRAINT "repo_plan_sources_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repo_plan_sources" ADD CONSTRAINT "repo_plan_sources_repo_id_github_repos_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."github_repos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repo_plan_sources" ADD CONSTRAINT "repo_plan_sources_milestone_id_project_milestones_id_fk" FOREIGN KEY ("milestone_id") REFERENCES "public"."project_milestones"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "repo_plan_sources_workspace_id_index" ON "repo_plan_sources" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "repo_plan_sources_repo_id_index" ON "repo_plan_sources" USING btree ("repo_id");--> statement-breakpoint
ALTER TABLE "project_milestones" ADD CONSTRAINT "project_milestones_source_repo_id_github_repos_id_fk" FOREIGN KEY ("source_repo_id") REFERENCES "public"."github_repos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "project_milestones_source_unique" ON "project_milestones" USING btree ("project_id","source_repo_id","source_path") WHERE "project_milestones"."source_path" is not null;--> statement-breakpoint
UPDATE "workspaces" SET "repo_sync_allowed_owners" = '{duketopceo}'::text[] WHERE EXISTS (SELECT 1 FROM "github_installations" gi WHERE gi."workspace_id" = "workspaces"."id" AND lower(gi."account_login") = 'duketopceo');
