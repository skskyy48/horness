-- game-detail-001, game-detail-006
ALTER TABLE games
    ADD COLUMN genre text,
    ADD COLUMN introduction text,
    ADD COLUMN estimated_minutes integer,
    ADD COLUMN park_name text,
    ADD COLUMN start_point_name text,
    ADD COLUMN start_point_directions text,
    ADD COLUMN start_point_latitude double precision,
    ADD COLUMN start_point_longitude double precision,
    ADD CONSTRAINT games_detail_complete CHECK (
        (
            genre IS NULL
            AND introduction IS NULL
            AND estimated_minutes IS NULL
            AND park_name IS NULL
            AND start_point_name IS NULL
            AND start_point_directions IS NULL
            AND start_point_latitude IS NULL
            AND start_point_longitude IS NULL
        ) OR (
            genre IS NOT NULL AND genre COLLATE "C" ~ '[^[:space:]]'
            AND introduction IS NOT NULL AND introduction COLLATE "C" ~ '[^[:space:]]'
            AND estimated_minutes IS NOT NULL AND estimated_minutes > 0
            AND park_name IS NOT NULL AND park_name COLLATE "C" ~ '[^[:space:]]'
            AND start_point_name IS NOT NULL AND start_point_name COLLATE "C" ~ '[^[:space:]]'
            AND start_point_directions IS NOT NULL AND start_point_directions COLLATE "C" ~ '[^[:space:]]'
            AND start_point_latitude IS NOT NULL AND start_point_latitude BETWEEN -90 AND 90
            AND start_point_longitude IS NOT NULL AND start_point_longitude BETWEEN -180 AND 180
        )
    );
