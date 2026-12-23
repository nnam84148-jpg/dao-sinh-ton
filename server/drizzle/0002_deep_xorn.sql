CREATE TABLE "player_game_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"instance_id" uuid NOT NULL,
	"last_heartbeat_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "hunger_progress_ms" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "health_progress_ms" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "survival_processed_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "player_game_sessions" ADD CONSTRAINT "player_game_sessions_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_game_sessions" ADD CONSTRAINT "player_game_sessions_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "player_game_sessions_session_instance_unique" ON "player_game_sessions" USING btree ("session_id","instance_id");--> statement-breakpoint
CREATE INDEX "player_game_sessions_player_id_idx" ON "player_game_sessions" USING btree ("player_id");--> statement-breakpoint
CREATE INDEX "player_game_sessions_last_heartbeat_at_idx" ON "player_game_sessions" USING btree ("last_heartbeat_at");--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_hunger_progress_range_check" CHECK ("players"."hunger_progress_ms" BETWEEN 0 AND 599999);--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_health_progress_range_check" CHECK ("players"."health_progress_ms" BETWEEN 0 AND 299999);