// Brenden Cabrera: seed example recipes, demo users, ratings, comments, and saved recipes.
// Usage: npm run seed   (safe to re-run; only replaces data owned by seed_chef and the demo_* users)
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const pool = require('../server/db');
const recipes = require('./seed-data');
const engagement = require('./seed-engagement');

// Demo accounts can be used to log in at /login.html (email + this password).
const DEMO_PASSWORD = 'DemoPass123';

async function seed() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const client = await pool.connect();
  try {
    await client.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
    await client.query('BEGIN');

    // Removing these users cascades to their recipes, ingredients, ratings, comments, and saves.
    await client.query("DELETE FROM users WHERE username = 'seed_chef' OR username LIKE 'demo\\_%'");
    const userIds = {};
    for (const name of ['seed_chef', 'demo_alex', 'demo_sam']) {
      const { rows } = await client.query(
        `INSERT INTO users (username, email, password_hash)
         VALUES ($1, $2, $3) RETURNING id`,
        [name, `${name}@example.com`, passwordHash]
      );
      userIds[name] = rows[0].id;
    }

    const recipeIds = {};
    for (const r of recipes) {
      const inserted = await client.query(
        `INSERT INTO recipes (user_id, title, description, instructions, cuisine, meal_type,
                              cook_time_minutes, difficulty, dietary_tags)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
        [userIds.seed_chef, r.title, r.description, r.steps.join('\n'), r.cuisine, r.meal_type,
         r.cook_time_minutes, r.difficulty, r.dietary_tags]
      );
      recipeIds[r.title] = inserted.rows[0].id;
      for (const [i, [name, quantity]] of r.ingredients.entries()) {
        await client.query(
          'INSERT INTO recipe_ingredients (recipe_id, name, quantity, position) VALUES ($1,$2,$3,$4)',
          [recipeIds[r.title], name, quantity, i]
        );
      }
    }

    for (const [title, user, stars] of engagement.ratings) {
      await client.query('INSERT INTO recipe_ratings (user_id, recipe_id, rating) VALUES ($1,$2,$3)',
        [userIds[user], recipeIds[title], stars]);
    }
    for (const c of engagement.comments) {
      const top = await client.query(
        'INSERT INTO recipe_comments (recipe_id, user_id, body) VALUES ($1,$2,$3) RETURNING id',
        [recipeIds[c.recipe], userIds[c.user], c.body]);
      for (const reply of c.replies) {
        await client.query('INSERT INTO recipe_comments (recipe_id, user_id, parent_id, body) VALUES ($1,$2,$3,$4)',
          [recipeIds[c.recipe], userIds[reply.user], top.rows[0].id, reply.body]);
      }
    }
    for (const [user, title] of engagement.saved) {
      await client.query('INSERT INTO saved_recipes (user_id, recipe_id) VALUES ($1,$2)', [userIds[user], recipeIds[title]]);
    }
    await client.query('COMMIT');
    console.log(`Seeded ${recipes.length} recipes, ${engagement.ratings.length} ratings, comments, and saved recipes.`);
    console.log(`Demo logins: demo_alex@example.com, demo_sam@example.com, seed_chef@example.com (password ${DEMO_PASSWORD})`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Seeding failed:', err.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
