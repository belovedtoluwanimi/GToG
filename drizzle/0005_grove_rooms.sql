CREATE TYPE "public"."online_venue" AS ENUM('room', 'link');--> statement-breakpoint
CREATE TYPE "public"."room_style" AS ENUM('webinar', 'meeting');--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "online_venue" "online_venue" DEFAULT 'link' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "room_style" "room_style" DEFAULT 'webinar' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "room_closed_at" timestamp with time zone;