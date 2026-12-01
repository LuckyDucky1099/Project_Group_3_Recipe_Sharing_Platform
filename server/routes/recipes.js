// Brenden Cabrera & Jasper Careless - Phase 1 & Phase 2 (replies on comments: Brenden): recipe list, create, edit, delete, ratings, and comments.
const express = require('express');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
const MAX_INT4 = 2147483647;

// GET /api/recipes -> fetch all recipes for home page cards
router.get('/', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT r.id, r.title, r.description, r.cuisine, r.meal_type,
              r.cook_time_minutes, r.difficulty, r.dietary_tags, r.image_url,
              r.created_at, u.username AS author
         FROM recipes r
         JOIN users u ON u.id = r.user_id
        ORDER BY r.created_at DESC`
    );
    res.json(result.rows);
  } catch (err) {
    next(err);
  }
});

// POST /api/recipes -> create a new recipe (protected)
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const {
      title,
      description,
      instructions,
      cuisine,
      meal_type,
      cook_time_minutes,
      difficulty,
      servings,
      dietary_tags,
      image_url,
      ingredients,
    } = req.body;

    // Required-field validation
    if (
      !title ||
      !instructions ||
      !cuisine ||
      !meal_type ||
      !cook_time_minutes ||
      !difficulty ||
      !Array.isArray(ingredients) ||
      ingredients.length === 0
    ) {
      return res.status(400).json({ error: 'All required fields must be filled out.' });
    }

    if (!['Easy', 'Medium', 'Hard'].includes(difficulty)) {
      return res.status(400).json({ error: 'Difficulty must be Easy, Medium, or Hard.' });
    }

    const cookTime = Number(cook_time_minutes);
    if (!Number.isInteger(cookTime) || cookTime <= 0) {
      return res.status(400).json({ error: 'Cook time must be a positive number.' });
    }

    const userId = req.session.userId;

    const formattedInstructions = Array.isArray(instructions)
      ? instructions.join('\n')
      : String(instructions);

    const recipeResult = await pool.query(
      `INSERT INTO recipes
         (user_id, title, description, instructions, cuisine, meal_type,
          cook_time_minutes, difficulty, servings, dietary_tags, image_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        userId,
        title.trim(),
        description ? description.trim() : '',
        formattedInstructions,
        cuisine.trim(),
        meal_type.trim(),
        cookTime,
        difficulty,
        Number(servings) || 1,
        Array.isArray(dietary_tags) ? dietary_tags : [],
        image_url || null,
      ]
    );

    const newRecipe = recipeResult.rows[0];

    for (let i = 0; i < ingredients.length; i++) {
      const item = ingredients[i];
      if (!item.name) continue;
      await pool.query(
        'INSERT INTO recipe_ingredients (recipe_id, name, quantity, position) VALUES ($1, $2, $3, $4)',
        [newRecipe.id, item.name.trim(), item.quantity ? item.quantity.trim() : '', i]
      );
    }

    res.status(201).json(newRecipe);
  } catch (err) {
    next(err);
  }
});

// GET /api/recipes/:id -> recipe, ordered ingredients, instructions, ratings, and comments
router.get('/:id', async (req, res, next) => {
  try {
    if (!/^\d+$/.test(req.params.id)) {
      return res.status(400).json({ error: 'Invalid recipe id' });
    }
    const id = Number(req.params.id);
    if (id < 1 || id > MAX_INT4) return res.status(404).json({ error: 'Recipe not found' });

    const recipe = await pool.query(
      `SELECT r.id, r.user_id, r.title, r.description, r.instructions, r.cuisine, r.meal_type,
              r.cook_time_minutes, r.difficulty, r.servings, r.dietary_tags, r.image_url,
              r.created_at, u.username AS author
         FROM recipes r JOIN users u ON u.id = r.user_id
        WHERE r.id = $1`,
      [id]
    );
    if (recipe.rows.length === 0) return res.status(404).json({ error: 'Recipe not found' });

    const ingredients = await pool.query(
      `SELECT name, quantity FROM recipe_ingredients
        WHERE recipe_id = $1 ORDER BY position, id`,
      [id]
    );

    const ratingStats = await pool.query(
      `SELECT COALESCE(ROUND(AVG(rating)::numeric, 1), 0) AS average_rating,
              COUNT(*)::int AS rating_count
         FROM recipe_ratings
        WHERE recipe_id = $1`,
      [id]
    );

    const comments = await pool.query(
      `SELECT c.id, c.body, c.created_at, c.user_id, c.parent_id, u.username AS author
         FROM recipe_comments c
         JOIN users u ON u.id = c.user_id
        WHERE c.recipe_id = $1
        ORDER BY c.created_at DESC, c.id DESC`,
      [id]
    );

    let userRating = null;
    let isSaved = false;

    if (req.session && req.session.userId) {
      const myRating = await pool.query(
        'SELECT rating FROM recipe_ratings WHERE recipe_id = $1 AND user_id = $2',
        [id, req.session.userId]
      );
      if (myRating.rows.length > 0) {
        userRating = myRating.rows[0].rating;
      }

      const savedCheck = await pool.query(
        'SELECT 1 FROM saved_recipes WHERE recipe_id = $1 AND user_id = $2',
        [id, req.session.userId]
      );
      isSaved = savedCheck.rows.length > 0;
    }

    const { instructions, ...rest } = recipe.rows[0];
    res.json({
      ...rest,
      ingredients: ingredients.rows,
      steps: instructions.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
      average_rating: Number(ratingStats.rows[0].average_rating),
      rating_count: ratingStats.rows[0].rating_count,
      user_rating: userRating,
      is_saved: isSaved,
      comments: comments.rows,
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/recipes/:id -> edit a recipe (owner only)
router.put('/:id', requireAuth, async (req, res, next) => {
  try {
    if (!/^\d+$/.test(req.params.id)) {
      return res.status(400).json({ error: 'Invalid recipe id' });
    }
    const id = Number(req.params.id);
    if (id < 1 || id > MAX_INT4) return res.status(404).json({ error: 'Recipe not found' });

    const existing = await pool.query('SELECT user_id FROM recipes WHERE id = $1', [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Recipe not found' });
    }
    if (existing.rows[0].user_id !== req.session.userId) {
      return res.status(403).json({ error: 'You can only edit your own recipes.' });
    }

    const {
      title,
      description,
      instructions,
      cuisine,
      meal_type,
      cook_time_minutes,
      difficulty,
      servings,
      dietary_tags,
      image_url,
      ingredients,
    } = req.body;

    if (
      !title ||
      !instructions ||
      !cuisine ||
      !meal_type ||
      !cook_time_minutes ||
      !difficulty ||
      !Array.isArray(ingredients) ||
      ingredients.length === 0
    ) {
      return res.status(400).json({ error: 'All required fields must be filled out.' });
    }

    if (!['Easy', 'Medium', 'Hard'].includes(difficulty)) {
      return res.status(400).json({ error: 'Difficulty must be Easy, Medium, or Hard.' });
    }

    const cookTime = Number(cook_time_minutes);
    if (!Number.isInteger(cookTime) || cookTime <= 0) {
      return res.status(400).json({ error: 'Cook time must be a positive number.' });
    }

    const formattedInstructions = Array.isArray(instructions)
      ? instructions.join('\n')
      : String(instructions);

    const updated = await pool.query(
      `UPDATE recipes
          SET title = $1, description = $2, instructions = $3, cuisine = $4,
              meal_type = $5, cook_time_minutes = $6, difficulty = $7,
              servings = $8, dietary_tags = $9, image_url = $10
        WHERE id = $11
        RETURNING *`,
      [
        title.trim(),
        description ? description.trim() : '',
        formattedInstructions,
        cuisine.trim(),
        meal_type.trim(),
        cookTime,
        difficulty,
        Number(servings) || 1,
        Array.isArray(dietary_tags) ? dietary_tags : [],
        image_url || null,
        id,
      ]
    );

    await pool.query('DELETE FROM recipe_ingredients WHERE recipe_id = $1', [id]);
    for (let i = 0; i < ingredients.length; i++) {
      const item = ingredients[i];
      if (!item.name) continue;
      await pool.query(
        'INSERT INTO recipe_ingredients (recipe_id, name, quantity, position) VALUES ($1, $2, $3, $4)',
        [id, item.name.trim(), item.quantity ? item.quantity.trim() : '', i]
      );
    }

    res.json(updated.rows[0]);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/recipes/:id -> delete a recipe (owner only)
router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    if (!/^\d+$/.test(req.params.id)) {
      return res.status(400).json({ error: 'Invalid recipe id' });
    }
    const id = Number(req.params.id);
    if (id < 1 || id > MAX_INT4) return res.status(404).json({ error: 'Recipe not found' });

    const existing = await pool.query('SELECT user_id FROM recipes WHERE id = $1', [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Recipe not found' });
    }
    if (existing.rows[0].user_id !== req.session.userId) {
      return res.status(403).json({ error: 'You can only delete your own recipes.' });
    }

    await pool.query('DELETE FROM recipes WHERE id = $1', [id]);
    res.json({ message: 'Recipe deleted.' });
  } catch (err) {
    next(err);
  }
});

// POST /api/recipes/:id/rating -> add or update a 1-5 rating
router.post('/:id/rating', requireAuth, async (req, res, next) => {
  try {
    if (!/^\d+$/.test(req.params.id)) {
      return res.status(400).json({ error: 'Invalid recipe id' });
    }
    const id = Number(req.params.id);
    const rating = Number(req.body.rating);

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Rating must be between 1 and 5.' });
    }

    const recipeCheck = await pool.query('SELECT id FROM recipes WHERE id = $1', [id]);
    if (recipeCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Recipe not found' });
    }

    await pool.query(
      `INSERT INTO recipe_ratings (recipe_id, user_id, rating)
       VALUES ($1, $2, $3)
       ON CONFLICT (recipe_id, user_id)
       DO UPDATE SET rating = $3`,
      [id, req.session.userId, rating]
    );

    const stats = await pool.query(
      `SELECT COALESCE(ROUND(AVG(rating)::numeric, 1), 0) AS average_rating,
              COUNT(*)::int AS rating_count
         FROM recipe_ratings
        WHERE recipe_id = $1`,
      [id]
    );

    res.json({
      average_rating: Number(stats.rows[0].average_rating),
      rating_count: stats.rows[0].rating_count,
      user_rating: rating,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/recipes/:id/comments -> add a comment
router.post('/:id/comments', requireAuth, async (req, res, next) => {
  try {
    if (!/^\d+$/.test(req.params.id)) {
      return res.status(400).json({ error: 'Invalid recipe id' });
    }
    const id = Number(req.params.id);
    const body = typeof req.body.body === 'string' ? req.body.body.trim() : '';

    if (!body) {
      return res.status(400).json({ error: 'Comment cannot be empty.' });
    }
    if (body.length > 1000) {
      return res.status(400).json({ error: 'Comments can be at most 1000 characters.' });
    }

    const recipeCheck = await pool.query('SELECT id FROM recipes WHERE id = $1', [id]);
    if (recipeCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Recipe not found' });
    }

    // Optional reply: parentId must be a comment on this same recipe. Replies are one level deep,
    // so a reply to a reply is attached to the top-level comment.
    let parentId = null;
    if (req.body.parentId !== undefined && req.body.parentId !== null) {
      const raw = String(req.body.parentId);
      if (!/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > MAX_INT4) {
        return res.status(400).json({ error: 'Invalid parent comment.' });
      }
      const parent = await pool.query(
        'SELECT id, parent_id FROM recipe_comments WHERE id = $1 AND recipe_id = $2',
        [Number(raw), id]
      );
      if (parent.rows.length === 0) {
        return res.status(404).json({ error: 'The comment you are replying to was not found.' });
      }
      parentId = parent.rows[0].parent_id || parent.rows[0].id;
    }

    const inserted = await pool.query(
      `INSERT INTO recipe_comments (recipe_id, user_id, body, parent_id)
       VALUES ($1, $2, $3, $4)
       RETURNING id, body, created_at, user_id, parent_id`,
      [id, req.session.userId, body, parentId]
    );

    const userResult = await pool.query('SELECT username FROM users WHERE id = $1', [req.session.userId]);

    res.status(201).json({
      ...inserted.rows[0],
      author: userResult.rows[0].username,
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/recipes/:id/comments/:commentId -> delete own comment
router.delete('/:id/comments/:commentId', requireAuth, async (req, res, next) => {
  try {
    if (!/^\d+$/.test(req.params.id) || !/^\d+$/.test(req.params.commentId)) {
      return res.status(400).json({ error: 'Invalid id' });
    }
    const recipeId = Number(req.params.id);
    const commentId = Number(req.params.commentId);

    const existing = await pool.query(
      'SELECT user_id FROM recipe_comments WHERE id = $1 AND recipe_id = $2',
      [commentId, recipeId]
    );
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Comment not found' });
    }
    if (existing.rows[0].user_id !== req.session.userId) {
      return res.status(403).json({ error: 'You can only delete your own comments.' });
    }

    await pool.query('DELETE FROM recipe_comments WHERE id = $1', [commentId]);
    res.json({ message: 'Comment deleted.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;