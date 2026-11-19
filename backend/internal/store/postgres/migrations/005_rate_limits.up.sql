-- Infra counters, not domain data: fixed-window rate limits per client IP
-- and path. A row whose window has lapsed resets to 1 on the next hit.
CREATE TABLE rate_limits (
    bucket TEXT PRIMARY KEY,
    count BIGINT NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ NOT NULL
);
