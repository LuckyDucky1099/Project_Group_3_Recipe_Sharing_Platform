-- Jasper Careless - Phase 1: Database schema for Recipe Sharing Platform
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(50)  UNIQUE NOT NULL,
  email         VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cuisine_tags (
  id   SERIAL PRIMARY KEY,
  name VARCHAR(50) UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS ingredients (
  id   SERIAL PRIMARY KEY,
  name VARCHAR(100) UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS recipes (
  id                SERIAL PRIMARY KEY,
  user_id           INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title             VARCHAR(150) NOT NULL,
  description       TEXT NOT NULL DEFAULT '',
  instructions      TEXT NOT NULL,
  cuisine           VARCHAR(50)  NOT NULL,
  meal_type         VARCHAR(30)  NOT NULL,
  cook_time_minutes INT NOT NULL CHECK (cook_time_minutes > 0),
  difficulty        VARCHAR(10)  NOT NULL CHECK (difficulty IN ('Easy','Medium','Hard')),
  servings          INT NOT NULL DEFAULT 1,
  dietary_tags      TEXT[] NOT NULL DEFAULT '{}',
  image_url         TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS recipe_ingredients (
  id        SERIAL PRIMARY KEY,
  recipe_id INT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  name      VARCHAR(100) NOT NULL,
  quantity  VARCHAR(50)  NOT NULL DEFAULT '',
  position  INT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_recipes_title_lower ON recipes (LOWER(title));
CREATE INDEX IF NOT EXISTS idx_recipes_cuisine     ON recipes (LOWER(cuisine));
CREATE INDEX IF NOT EXISTS idx_recipes_meal_type   ON recipes (LOWER(meal_type));
CREATE INDEX IF NOT EXISTS idx_ingredients_recipe  ON recipe_ingredients (recipe_id);


-- Phase 2: Ratings, Comments, and Saved Recipes
CREATE TABLE IF NOT EXISTS recipe_ratings (
  id         SERIAL PRIMARY KEY,
  recipe_id  INT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating     INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (recipe_id, user_id)
);

CREATE TABLE IF NOT EXISTS recipe_comments (
  id         SERIAL PRIMARY KEY,
  recipe_id  INT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saved_recipes (
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_id  INT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  saved_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, recipe_id)
);

-- Phase 2 (Brenden Cabrera): replies. A reply points at the comment it answers; deleting a comment deletes its replies.
ALTER TABLE recipe_comments
  ADD COLUMN IF NOT EXISTS parent_id INT REFERENCES recipe_comments(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_comments_recipe ON recipe_comments (recipe_id, created_at);
