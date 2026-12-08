-- Video lessons: every library page (disease) can carry one Topic
-- Player lecture (src/player/topic-player.html), shown at
-- /conditions/<slug>/video next to the written page. topic is the topic JSON exactly as the player
-- exports it (media as data URLs, voiceovers as block.audioUrl pointing
-- at /api/uploads/lecture-audio/...). No row = no lecture yet.
CREATE TABLE IF NOT EXISTS disease_lecture (
  disease_id UUID PRIMARY KEY REFERENCES disease(id) ON DELETE CASCADE,
  topic JSONB NOT NULL,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
