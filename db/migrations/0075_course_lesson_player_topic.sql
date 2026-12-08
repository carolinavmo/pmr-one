-- Interactive lessons: a course lesson can carry a Topic Player topic
-- (src/player/topic-player.html) instead of, or as well as, a video.
-- player_topic is the topic JSON exactly as the player exports it
-- (blocks, media as data URLs, voiceovers as block.audioUrl pointing at
-- /api/uploads/lesson-audio/...). Null = no interactive lesson.
ALTER TABLE course_lesson ADD COLUMN IF NOT EXISTS player_topic JSONB;
ALTER TABLE course_lesson ADD COLUMN IF NOT EXISTS player_published_at TIMESTAMPTZ;
