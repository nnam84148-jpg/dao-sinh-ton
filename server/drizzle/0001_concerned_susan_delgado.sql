CREATE TABLE "players" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"health" smallint DEFAULT 100 NOT NULL,
	"hunger" real DEFAULT 100 NOT NULL,
	"x" real DEFAULT 800 NOT NULL,
	"y" real DEFAULT 600 NOT NULL,
	"hunger_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "players_health_range_check" CHECK ("players"."health" BETWEEN 0 AND 100),
	CONSTRAINT "players_hunger_range_check" CHECK ("players"."hunger" BETWEEN 0 AND 100),
	CONSTRAINT "players_x_range_check" CHECK ("players"."x" BETWEEN 0 AND 1600),
	CONSTRAINT "players_y_range_check" CHECK ("players"."y" BETWEEN 0 AND 1200)
);
--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "players_user_id_unique" ON "players" USING btree ("user_id");