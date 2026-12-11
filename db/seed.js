// Brenden Cabrera - Phase 1: seed example recipes.
// Usage: npm run seed
const pool = require('../server/db');
const recipes = require('./seed-data');

async function seed() {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');


    await client.query(
      `INSERT INTO users (username, email, password_hash)
       VALUES ('seed_chef', 'seed_chef@example.com', 'not-a-real-hash-login-disabled')
       ON CONFLICT (username) DO NOTHING`
    );

    const { rows } = await client.query(
      "SELECT id FROM users WHERE username = 'seed_chef'"
    );

    const userId = rows[0].id;

    let added = 0;
    let skipped = 0;

    for (const r of recipes) {
      const existing = await client.query(
        'SELECT id FROM recipes WHERE LOWER(title) = LOWER($1)',
        [r.title]
      );

      if (existing.rows.length > 0) {
        skipped++;
        continue;
      }

      const inserted = await client.query(
        `INSERT INTO recipes (
          user_id, title, description, instructions,
          cuisine, meal_type, cook_time_minutes,
          difficulty, dietary_tags, image_url, servings
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
        RETURNING id`,
        [
          userId,
          r.title,
          r.description,
          r.steps.join('\n'),
          r.cuisine,
          r.meal_type,
          r.cook_time_minutes,
          r.difficulty,
          r.dietary_tags,
          r.image_url || null,
          r.servings || 4
        ]
      );

      for (const [i, [name, quantity]] of r.ingredients.entries()) {
        await client.query(
          `INSERT INTO recipe_ingredients
           (recipe_id, name, quantity, position)
           VALUES ($1,$2,$3,$4)`,
          [inserted.rows[0].id, name, quantity, i]
        );
      }

      added++;
    }

    await client.query('COMMIT');

    console.log(`Added ${added} recipes.`);
    console.log(`Skipped ${skipped} existing recipes.`);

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