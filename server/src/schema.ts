import {
  check,
  index,
  integer,
  pgTable,
  real,
  smallint,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    username: varchar('username', { length: 24 }).notNull(),
    email: varchar('email', { length: 254 }).notNull(),
    passwordHash: varchar('password_hash', { length: 255 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('users_username_unique').on(table.username),
    uniqueIndex('users_email_unique').on(table.email),
  ],
)

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('sessions_token_hash_unique').on(table.tokenHash),
    index('sessions_user_id_idx').on(table.userId),
    index('sessions_expires_at_idx').on(table.expiresAt),
  ],
)

export const players = pgTable(
  'players',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    health: smallint('health').default(100).notNull(),
    hunger: real('hunger').default(100).notNull(),
    x: real('x').default(800).notNull(),
    y: real('y').default(600).notNull(),
    hungerUpdatedAt: timestamp('hunger_updated_at', { withTimezone: true }).defaultNow().notNull(),
    hungerProgressMs: integer('hunger_progress_ms').default(0).notNull(),
    healthProgressMs: integer('health_progress_ms').default(0).notNull(),
    survivalProcessedAt: timestamp('survival_processed_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('players_user_id_unique').on(table.userId),
    check('players_health_range_check', sql`${table.health} BETWEEN 0 AND 100`),
    check('players_hunger_range_check', sql`${table.hunger} BETWEEN 0 AND 100`),
    check('players_x_range_check', sql`${table.x} BETWEEN 0 AND 1600`),
    check('players_y_range_check', sql`${table.y} BETWEEN 0 AND 1200`),
    check('players_hunger_progress_range_check', sql`${table.hungerProgressMs} BETWEEN 0 AND 599999`),
    check('players_health_progress_range_check', sql`${table.healthProgressMs} BETWEEN 0 AND 299999`),
  ],
)

export const playerGameSessions = pgTable(
  'player_game_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    playerId: uuid('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    instanceId: uuid('instance_id').notNull(),
    lastHeartbeatAt: timestamp('last_heartbeat_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('player_game_sessions_session_instance_unique').on(
      table.sessionId,
      table.instanceId,
    ),
    index('player_game_sessions_player_id_idx').on(table.playerId),
    index('player_game_sessions_last_heartbeat_at_idx').on(table.lastHeartbeatAt),
  ],
)
