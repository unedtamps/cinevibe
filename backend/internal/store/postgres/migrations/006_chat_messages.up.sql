-- Ephemeral room chat history. Mirrors presence TTL semantics: every append
-- refreshes the room's 24-hour sliding expiry, reads filter on expires_at > now(),
-- and closing a room deletes its rows.
CREATE TABLE room_chat_messages (
    seq BIGSERIAL PRIMARY KEY,
    id UUID NOT NULL UNIQUE,
    room_id UUID NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    display_name TEXT NOT NULL,
    content TEXT NOT NULL,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_room_chat_messages_room_seq ON room_chat_messages (room_id, seq DESC);
