// Brenden Cabrera
// Phase 1: keyword search on titles, cuisine / meal-type filters, ingredient match.
// Phase 2: combined filters (multi-ingredient, dietary, max cook time, difficulty, minimum rating),
//          sorting, and autocomplete suggestions.
const express = require('express');
const pool = require('../db');
const { RATING_JOIN } = require('../util');

const router = express.Router();
const MAX_RESULTS = 50;
const MAX_LIST_ITEMS = 5;
const DIFFICULTIES = ['easy', 'medium', 'hard'];
const SORTS = {
  newest: 'r.created_at DESC, r.id DESC',
  rating: 'COALESCE(rt.avg_raw, 0) DESC, COALESCE(rt.rating_count, 0) DESC, r.id DESC',
  time: 'r.cook_time_minutes ASC, r.id DESC',
};

class BadRequest extends Error {}

// Trim, cap the length, and treat empty / non-string values as "not provided".
function clean(value, maxLength = 100) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().slice(0, maxLength);
  return trimmed || null;
}
// "garlic, olive oil" -> ['garlic', 'olive oil'] (unique, at most 5), or null when empty.
function list(value) {
  const text = clean(value, 200);
  if (!text) return null;
  const items = [...new Set(text.split(',').map((s) => s.trim()).filter(Boolean))].slice(0, MAX_LIST_ITEMS);
  return items.length ? items : null;
}
function whole(value, name, min, max) {
  const text = clean(value);
  if (text === null) return null;
  const n = Number(text);
  if (!/^\d+$/.test(text) || n < min || n > max) throw new BadRequest(`${name} must be a whole number from ${min} to ${max}.`);
  return n;
}

// Escape LIKE wildcards so a user typing "50%" or "_" searches for those characters.
const escapeLike = (s) => s.replace(/[\\%_]/g, '\\$&');
const contains = (s) => `%${escapeLike(s)}%`;

function parseFilters(query) {
  const q = clean(query.q);
  const ingredients = list(query.ingredient);
  const dietary = list(query.dietary);
  const difficulty = clean(query.difficulty);
  const minRatingText = clean(query.minRating);
  const sort = clean(query.sort) || 'newest';

  if (difficulty && !DIFFICULTIES.includes(difficulty.toLowerCase())) {
    throw new BadRequest('difficulty must be Easy, Medium, or Hard.');
  }
  let minRating = null;
  if (minRatingText !== null) {
    minRating = Number(minRatingText);
    if (!/^\d(\.\d)?$/.test(minRatingText) || minRating < 1 || minRating > 5) {
      throw new BadRequest('minRating must be a number from 1 to 5.');
    }
  }
  if (!SORTS[sort]) throw new BadRequest('sort must be newest, rating, or time.');

  return {
    q: q && contains(q),
    ingredients: ingredients && ingredients.map(contains),
    cuisine: clean(query.cuisine),
    mealType: clean(query.mealType),
    dietary: dietary && dietary.map((d) => d.toLowerCase()),
    maxTime: whole(query.maxTime, 'maxTime', 1, 1440),
    difficulty: difficulty && difficulty.toLowerCase(),
    minRating,
    sort,
  };
}

// GET /api/search?q=&ingredient=&cuisine=&mealType=&dietary=&maxTime=&difficulty=&minRating=&sort=
// Every parameter is optional and they combine with AND.
//   ingredient : comma-separated; a recipe must contain ALL of them (e.g. "garlic, olive oil")
//   dietary    : comma-separated tags; a recipe must have ALL of them (e.g. "vegetarian, gluten-free")
router.get('/', async (req, res, next) => {
  try {
    const f = parseFilters(req.query);
    const { rows } = await pool.query(
      `SELECT r.id, r.title, r.description, r.cuisine, r.meal_type,
              r.cook_time_minutes, r.difficulty, r.dietary_tags, r.image_url,
              rt.rating_average, COALESCE(rt.rating_count, 0) AS rating_count
         FROM recipes r ${RATING_JOIN}
        WHERE ($1::text IS NULL OR r.title ILIKE $1)
          AND ($2::text[] IS NULL OR NOT EXISTS (
                SELECT 1 FROM unnest($2::text[]) AS p(pattern)
                 WHERE NOT EXISTS (SELECT 1 FROM recipe_ingredients i
                                    WHERE i.recipe_id = r.id AND i.name ILIKE p.pattern)))
          AND ($3::text IS NULL OR LOWER(r.cuisine)   = LOWER($3))
          AND ($4::text IS NULL OR LOWER(r.meal_type) = LOWER($4))
          AND ($5::text[] IS NULL OR
               (SELECT array_agg(LOWER(t)) FROM unnest(r.dietary_tags) AS t) @> $5::text[])
          AND ($6::int IS NULL OR r.cook_time_minutes <= $6)
          AND ($7::text IS NULL OR LOWER(r.difficulty) = $7)
          AND ($8::float8 IS NULL OR COALESCE(rt.avg_raw, 0) >= $8)
        ORDER BY ${SORTS[f.sort]}
        LIMIT ${MAX_RESULTS}`,
      [f.q, f.ingredients, f.cuisine, f.mealType, f.dietary, f.maxTime, f.difficulty, f.minRating]
    );
    res.json({ count: rows.length, results: rows });
  } catch (err) {
    if (err instanceof BadRequest) return res.status(400).json({ error: err.message });
    next(err);
  }
});

// GET /api/search/suggest?type=title|ingredient&q=  -> up to 8 autocomplete suggestions
router.get('/suggest', async (req, res, next) => {
  try {
    const term = clean(req.query.q);
    if (!term || term.length < 2) return res.json({ suggestions: [] });
    const column = req.query.type === 'ingredient'
      ? 'SELECT DISTINCT LOWER(name) AS s FROM recipe_ingredients WHERE name ILIKE $1'
      : 'SELECT DISTINCT title AS s FROM recipes WHERE title ILIKE $1';
    const { rows } = await pool.query(
      `SELECT s FROM (${column}) x ORDER BY (s ILIKE $2) DESC, s LIMIT 8`,
      [contains(term), `${escapeLike(term)}%`]   // names starting with the typed text come first
    );
    res.json({ suggestions: rows.map((r) => r.s) });
  } catch (err) {
    next(err);
  }
});

// GET /api/search/filters -> options for the cuisine dropdown, meal-type chips, and dietary chips
router.get('/filters', async (req, res, next) => {
  try {
    const [cuisines, mealTypes, dietary] = await Promise.all([
      pool.query('SELECT DISTINCT cuisine AS value FROM recipes ORDER BY cuisine'),
      pool.query('SELECT DISTINCT meal_type AS value FROM recipes ORDER BY meal_type'),
      pool.query('SELECT DISTINCT unnest(dietary_tags) AS value FROM recipes ORDER BY value'),
    ]);
    res.json({
      cuisines: cuisines.rows.map((r) => r.value),
      mealTypes: mealTypes.rows.map((r) => r.value),
      dietary: dietary.rows.map((r) => r.value),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
