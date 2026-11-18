# Database schema

The source of truth is the SQL migrations in `backend/internal/store/postgres/migrations/`. This page mirrors them. To check that the diagram still parses after an edit, run `mmdc -i docs/schema.md -o /tmp/schema-check.svg`.

```mermaid
erDiagram
    users ||--o{ rooms : creates
    users ||--o{ room_participants : joins
    rooms ||--o{ room_participants : holds
    rooms ||--o{ room_movies : features

    users {
        uuid id PK "default uuid_generate_v4()"
        text email UK "NOT NULL, unique"
        text display_name "NOT NULL"
        text avatar_url "NOT NULL, default ''"
        text provider "NOT NULL"
        text provider_id "NOT NULL"
        timestamptz created_at "NOT NULL, default now()"
    }

    rooms {
        uuid id PK "default uuid_generate_v4()"
        uuid creator_id FK "NOT NULL, references users"
        text title "NOT NULL"
        text_array tags "NOT NULL, default '{}'"
        text room_mode "NOT NULL, default 'open', check open or controlled"
        boolean is_locked "NOT NULL, default false"
        boolean is_live "NOT NULL, default false"
        timestamptz started_at "NULL until the room goes live"
        timestamptz ended_at "NULL until the room closes"
        timestamptz created_at "NOT NULL, default now()"
        text image_url "NOT NULL, default ''"
        text_array genres "NOT NULL, default '{}'"
    }

    room_participants {
        uuid id PK "default uuid_generate_v4()"
        uuid room_id FK "NOT NULL, references rooms"
        uuid user_id FK "NOT NULL, references users"
        text role "NOT NULL, default 'listener', check master, speaker, or listener"
        timestamptz joined_at "NOT NULL, default now()"
        timestamptz left_at "NULL while still in the room"
    }

    room_movies {
        uuid id PK "default uuid_generate_v4()"
        uuid room_id FK "NOT NULL, references rooms"
        integer tmdb_id "NOT NULL, TMDB movie id"
        text title "NOT NULL"
        text poster_path "NOT NULL, default ''"
        text release_date "NOT NULL, default ''"
        integer_array genre_ids "NOT NULL, default '{}'"
        timestamptz created_at "NOT NULL, default now()"
    }
```

## Constraints the diagram cannot show

- Every foreign key uses `ON DELETE CASCADE`. Deleting a user removes the rooms they created, their participant rows, and those rooms' movies.
- `idx_rooms_live` indexes only rows with `is_live = true`, and `idx_rp_room` indexes only rows with `left_at IS NULL`. Both are partial indexes.
- `idx_rooms_genres` is a GIN index on the `genres` array, for genre filtering.
- `room_participants` has no unique constraint on `(room_id, user_id)`. Rejoining a room inserts a new row.
- The `schema_migrations` table belongs to golang-migrate. It tracks migration versions and is not part of the domain schema.
