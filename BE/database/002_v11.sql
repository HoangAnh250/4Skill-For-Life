-- Apply after 001_learning.sql. Keep completed rounds independent from SRS ratings.
BEGIN;
SET LOCAL search_path = learning, pg_catalog;
ALTER TABLE study_events
    ADD COLUMN deck_mode text,
    ADD COLUMN deck_size integer,
    ADD COLUMN correct_count integer,
    ADD COLUMN threshold_percent percent_value,
    ADD COLUMN srs_enabled boolean,
    ADD COLUMN deck_passed boolean,
    ADD CONSTRAINT deck_round_valid CHECK (
        (deck_mode IS NULL AND num_nonnulls(deck_size, correct_count, threshold_percent, srs_enabled, deck_passed)=0)
        OR
        (deck_mode IS NOT NULL AND action='complete' AND deck_size IS NOT NULL AND deck_size>0
         AND srs_enabled IS NOT NULL AND deck_passed IS NOT NULL AND
            ((deck_mode='flip' AND correct_count IS NULL AND threshold_percent IS NULL AND deck_passed)
             OR (deck_mode IN ('mc','write') AND correct_count IS NOT NULL
                 AND correct_count BETWEEN 0 AND deck_size
                 AND deck_passed=(threshold_percent IS NULL OR
                     correct_count::numeric * 100 >= threshold_percent * deck_size))))
    );
CREATE INDEX last_deck_round ON study_events(run_id,activity_id,received_at DESC)
    WHERE deck_mode IS NOT NULL;
CREATE INDEX latest_resource ON resource_progress(run_id,activity_id,updated_at DESC,resource_id);
COMMIT;
