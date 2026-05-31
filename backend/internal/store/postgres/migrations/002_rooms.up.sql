CREATE TABLE rooms (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    creator_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    tags TEXT[] NOT NULL DEFAULT '{}',
    room_mode TEXT NOT NULL DEFAULT 'open' CHECK (room_mode IN ('open', 'controlled')),
    is_locked BOOLEAN NOT NULL DEFAULT false,
    is_live BOOLEAN NOT NULL DEFAULT false,
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE room_participants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'listener' CHECK (role IN ('master', 'speaker', 'listener')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    left_at TIMESTAMPTZ
);

CREATE INDEX idx_rooms_live ON rooms(is_live) WHERE is_live = true;
CREATE INDEX idx_rooms_created ON rooms(created_at DESC);
CREATE INDEX idx_rp_room ON room_participants(room_id) WHERE left_at IS NULL;
CREATE INDEX idx_rp_user ON room_participants(user_id);
