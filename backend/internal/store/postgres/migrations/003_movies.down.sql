DROP INDEX IF EXISTS idx_rooms_genres;
DROP INDEX IF EXISTS idx_room_movies_room;
DROP TABLE IF EXISTS room_movies;
ALTER TABLE rooms DROP COLUMN IF EXISTS genres;
ALTER TABLE rooms DROP COLUMN IF EXISTS image_url;
