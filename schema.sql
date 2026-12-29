CREATE TABLE IF NOT EXISTS feeds (name TEXT PRIMARY KEY, refreshed TEXT NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)));
CREATE TABLE IF NOT EXISTS alerts (name TEXT PRIMARY KEY, refreshed TEXT NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)));
