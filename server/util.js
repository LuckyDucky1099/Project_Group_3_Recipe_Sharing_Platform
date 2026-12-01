// Small helpers shared by the route files.
const MAX_INT4 = 2147483647;

// "12" -> 12; anything else (abc, 0, -1, 1e3, too large for INT4) -> null
function parseId(value) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return n >= 1 && n <= MAX_INT4 ? n : null;
}

// Joins each recipe to its rating summary. Use as: FROM recipes r ${RATING_JOIN}
// avg_raw is exact (for filtering/sorting); rating_average is rounded to 1 decimal (for display).
const RATING_JOIN = `LEFT JOIN (
    SELECT recipe_id,
           AVG(rating)::float8            AS avg_raw,
           ROUND(AVG(rating), 1)::float8  AS rating_average,
           COUNT(*)::int                  AS rating_count
      FROM recipe_ratings GROUP BY recipe_id) rt ON rt.recipe_id = r.id`;

module.exports = { MAX_INT4, parseId, RATING_JOIN };
