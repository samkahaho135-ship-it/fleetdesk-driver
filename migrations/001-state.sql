CREATE TABLE IF NOT EXISTS fleet_workspace (id text PRIMARY KEY, revision integer NOT NULL DEFAULT 1, payload jsonb NOT NULL)
