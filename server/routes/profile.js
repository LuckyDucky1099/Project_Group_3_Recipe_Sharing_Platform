// Phase 2: User profile endpoints for uploaded and saved recipes
const express = require('express');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// GET /api/profile/uploaded -> recipes created by the current user
router.get('/uploaded', requireAuth, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT r.id, r.title, r.description, r.cuisine, r.meal_type,
              r.cook_time_minutes, r.difficulty, r.dietary_tags, r.image_url,
              r.created_at, u.username AS author
         FROM recipes r
         JOIN users u ON u.id = r.user_id
        WHERE r.user_id = $1
        ORDER BY r.created_at DESC`,
      [req.session.userId]
    );
    res.json({ recipes: result.rows });
  } catch (err) {
    next(err);
  }
});

// GET /api/profile/saved -> recipes saved by the current user
router.get('/saved', requireAuth, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT r.id, r.title, r.description, r.cuisine, r.meal_type,
              r.cook_time_minutes, r.difficulty, r.dietary_tags, r.image_url,
              r.created_at, u.username AS author
         FROM saved_recipes s
         JOIN recipes r ON r.id = s.recipe_id
         JOIN users u ON u.id = r.user_id
        WHERE s.user_id = $1
        ORDER BY s.saved_at DESC`,
      [req.session.userId]
    );
    res.json({ recipes: result.rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/profile/saved/:recipeId -> save a recipe to user's collection
router.post('/saved/:recipeId', requireAuth, async (req, res, next) => {
  try {
    if (!/^\d+$/.test(req.params.recipeId)) {
      return res.status(400).json({ error: 'Invalid recipe id' });
    }
    const recipeId = Number(req.params.recipeId);

    const recipeCheck = await pool.query('SELECT id FROM recipes WHERE id = $1', [recipeId]);
    if (recipeCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Recipe not found' });
    }

    await pool.query(
      `INSERT INTO saved_recipes (user_id, recipe_id)
       VALUES ($1, $2)
       ON CONFLICT (user_id, recipe_id) DO NOTHING`,
      [req.session.userId, recipeId]
    );

    res.status(201).json({ saved: true });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/profile/saved/:recipeId -> remove a saved recipe
router.delete('/saved/:recipeId', requireAuth, async (req, res, next) => {
  try {
    if (!/^\d+$/.test(req.params.recipeId)) {
      return res.status(400).json({ error: 'Invalid recipe id' });
    }
    const recipeId = Number(req.params.recipeId);

    await pool.query(
      'DELETE FROM saved_recipes WHERE user_id = $1 AND recipe_id = $2',
      [req.session.userId, recipeId]
    );

    res.json({ saved: false });
  } catch (err) {
    next(err);
  }
});

module.exports = router;