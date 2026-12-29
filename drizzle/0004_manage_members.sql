CREATE TABLE "takeover_links" (
	"member_id" uuid PRIMARY KEY NOT NULL,
	"group_id" uuid NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "takeover_links_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "members" DROP CONSTRAINT "members_groupId_userId_unique";--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "left_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "takeover_links" ADD CONSTRAINT "takeover_links_member_id_group_id_members_id_group_id_fk" FOREIGN KEY ("member_id","group_id") REFERENCES "public"."members"("id","group_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "members_group_id_user_id_index" ON "members" USING btree ("group_id","user_id") WHERE "members"."left_at" is null;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_represented_not_admin" CHECK (not ("members"."is_represented" and "members"."role" = 'admin'));