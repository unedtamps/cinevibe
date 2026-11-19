-- Rooms are rows, not blobs: movies ride as JSONB to keep the wire format
-- (movie ids, room_id, timestamps) identical to the old serialized form.
-- The live-room index is a partial index; title search is an ILIKE scan
-- over live rooms only, backed by that index.
CREATE TABLE rooms (
    id UUID PRIMARY KEY,
    creator_id UUID NOT NULL REFERENCES users (id),
    creator_name TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    tags TEXT[] NOT NULL DEFAULT '{}',
    room_mode TEXT NOT NULL DEFAULT 'open' CHECK (room_mode IN ('open', 'controlled')),
    is_locked BOOLEAN NOT NULL DEFAULT false,
    is_live BOOLEAN NOT NULL DEFAULT false,
    image_url TEXT NOT NULL DEFAULT '',
    genres TEXT[] NOT NULL DEFAULT '{}',
    movies JSONB NOT NULL DEFAULT '[]',
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX rooms_live_idx ON rooms (created_at DESC) WHERE is_live;
CREATE INDEX rooms_creator_idx ON rooms (creator_id);
