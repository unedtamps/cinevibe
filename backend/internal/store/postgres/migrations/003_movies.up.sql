ALTER TABLE rooms ADD COLUMN image_url TEXT NOT NULL DEFAULT '';
ALTER TABLE rooms ADD COLUMN genres TEXT[] NOT NULL DEFAULT '{}';

CREATE TABLE room_movies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    tmdb_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    poster_path TEXT NOT NULL DEFAULT '',
    release_date TEXT NOT NULL DEFAULT '',
    genre_ids INTEGER[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_room_movies_room ON room_movies(room_id);
CREATE INDEX idx_rooms_genres ON rooms USING GIN(genres);
