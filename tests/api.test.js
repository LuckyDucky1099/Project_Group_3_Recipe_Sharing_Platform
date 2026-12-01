// Brenden Cabrera - Phase 2 (task 15): API tests for filter combinations, rating updates, comment replies,
// and bookmark persistence. Signs in through the real /api/auth/login using the seeded demo accounts.
// Run with: npm test   (re-seeds the database first, so run it against a development database)
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../server/index');
const pool = require('../server/db');

let server, base;
before(async () => {
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.close();
  await pool.end();
});

async function api(method, path, { cookie, body } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  return { status: res.status, data, headers: res.headers };
}
async function login(username) {
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${username}@example.com`, password: 'DemoPass123' }),
    redirect: 'manual',                                   // a successful login answers with a redirect
  });
  assert.equal(res.status, 302, `login failed for ${username}`);
  return res.headers.get('set-cookie').split(';')[0];     // connect.sid=...
}
// The development database may also hold recipes people added by hand, so every check looks only at the
// recipes created by `npm run seed`.
const SEEDED = new Set(require('../db/seed-data').map((r) => r.title));
const seededOnly = (res) => res.data.results.filter((r) => SEEDED.has(r.title));
const titles = (res) => seededOnly(res).map((r) => r.title).sort();
async function idOf(title) {
  const res = await api('GET', `/api/search?q=${encodeURIComponent(title)}`);
  return res.data.results.find((r) => r.title === title).id;
}

// ---------------------------------------------------------------- filters (tasks 11, 12)
test('combined filters narrow results with AND logic', async () => {
  let res = await api('GET', '/api/search?cuisine=Italian&mealType=Dinner&maxTime=30');
  assert.deepEqual(titles(res), ['Spaghetti Carbonara']);

  res = await api('GET', '/api/search?ingredient=garlic,olive%20oil');          // must contain BOTH
  assert.deepEqual(titles(res), ['Classic Margherita Pizza', 'Creamy Classic Hummus']);

  res = await api('GET', '/api/search?dietary=Vegetarian,Gluten-Free');         // must have BOTH tags
  assert.deepEqual(titles(res), ['Greek Salad']);

  res = await api('GET', '/api/search?dietary=vegan');                          // case-insensitive
  assert.deepEqual(titles(res), ['Creamy Classic Hummus']);

  res = await api('GET', '/api/search?maxTime=20');
  assert.deepEqual(titles(res), ['Creamy Classic Hummus', 'Fluffy Buttermilk Pancakes', 'Greek Salad']);

  res = await api('GET', '/api/search?dietary=vegetarian&minRating=4.5&maxTime=30');
  assert.deepEqual(titles(res), ['Fluffy Buttermilk Pancakes', 'Greek Salad', 'Molten Chocolate Lava Cake']);

  res = await api('GET', '/api/search?q=pizza&cuisine=Mexican');                // no overlap -> empty, not an error
  assert.equal(res.status, 200);
  assert.equal(res.data.count, 0);
});

test('difficulty, minimum rating, and sorting', async () => {
  let res = await api('GET', '/api/search?difficulty=hard');
  assert.deepEqual(titles(res), ['Beef Bourguignon']);

  res = await api('GET', '/api/search?minRating=4.5');
  assert.deepEqual(titles(res), ['Chicken Tikka Masala', 'Classic Margherita Pizza', 'Fluffy Buttermilk Pancakes', 'Greek Salad', 'Molten Chocolate Lava Cake']);

  res = await api('GET', '/api/search?sort=rating');
  assert.equal(seededOnly(res)[0].title, 'Classic Margherita Pizza');          // 5.0 with 2 ratings beats 5.0 with 1
  assert.equal(seededOnly(res).at(-1).rating_average, null);                    // unrated recipes sort last

  res = await api('GET', '/api/search?sort=time');
  assert.equal(seededOnly(res)[0].title, 'Creamy Classic Hummus');
  assert.equal(seededOnly(res).at(-1).title, 'Beef Bourguignon');
});

test('search rejects malformed filter values and escapes wildcards', async () => {
  for (const query of ['maxTime=abc', 'maxTime=0', 'difficulty=impossible', 'minRating=9', 'minRating=x', 'sort=bogus']) {
    const res = await api('GET', `/api/search?${query}`);
    assert.equal(res.status, 400, query);
    assert.ok(res.data.error);
  }
  const wildcard = await api('GET', '/api/search?q=%25');                       // a literal "%" matches nothing
  assert.equal(wildcard.data.count, 0);
});

test('autocomplete suggestions', async () => {
  let res = await api('GET', '/api/search/suggest?type=ingredient&q=chick');
  assert.deepEqual(res.data.suggestions, ['chicken thighs', 'chickpeas']);

  res = await api('GET', '/api/search/suggest?type=title&q=pa');
  assert.ok(res.data.suggestions.includes('Shrimp Pad Thai'));

  res = await api('GET', '/api/search/suggest?type=title&q=p');                 // too short
  assert.deepEqual(res.data.suggestions, []);

  res = await api('GET', '/api/search/suggest?type=title&q=%25');               // wildcard is escaped
  assert.deepEqual(res.data.suggestions, []);
});

// ---------------------------------------------------------------- ratings (task 13)
test('star ratings: validation, permissions, and live average updates', async () => {
  const id = await idOf('Spaghetti Carbonara');                                  // seeded: sam 4, alex 3
  const url = `/api/recipes/${id}/rating`;

  assert.equal((await api('POST', url, { body: { rating: 5 } })).status, 401);   // signed out

  const alex = await login('demo_alex');
  for (const rating of [0, 6, 3.5, null, 'abc']) {
    assert.equal((await api('POST', url, { cookie: alex, body: { rating } })).status, 400, String(rating));
  }
  assert.equal((await api('POST', url, { cookie: alex })).status, 400);          // no body at all
  assert.equal((await api('POST', '/api/recipes/999999/rating', { cookie: alex, body: { rating: 4 } })).status, 404);

  let res = await api('POST', url, { cookie: alex, body: { rating: 5 } });       // change 3 -> 5
  assert.deepEqual(res.data, { average_rating: 4.5, rating_count: 2, user_rating: 5 });

  const details = await api('GET', `/api/recipes/${id}`, { cookie: alex });
  assert.equal(details.data.average_rating, 4.5);
  assert.equal(details.data.rating_count, 2);
  assert.equal(details.data.user_rating, 5);
  assert.equal((await api('GET', `/api/recipes/${id}`)).data.user_rating, null);  // signed-out viewer

  let search = await api('GET', '/api/search?minRating=4.5&q=carbonara');        // the list filter sees the new rating
  assert.equal(search.data.count, 1);

  res = await api('POST', url, { cookie: alex, body: { rating: 1 } });            // lowering it updates, not duplicates
  assert.deepEqual(res.data, { average_rating: 2.5, rating_count: 2, user_rating: 1 });
  search = await api('GET', '/api/search?minRating=4.5&q=carbonara');
  assert.equal(search.data.count, 0);

  res = await api('POST', url, { cookie: alex, body: { rating: 3 } });            // restore seeded state
  assert.deepEqual(res.data, { average_rating: 3.5, rating_count: 2, user_rating: 3 });
});

// ---------------------------------------------------------------- bookmarks (tasks 14, 15)
test('save / unsave persists per user across sign-ins', async () => {
  const id = await idOf('Street-Style Beef Tacos');
  const url = `/api/profile/saved/${id}`;
  const titlesOf = (res) => res.data.recipes.map((r) => r.title).sort();

  assert.equal((await api('POST', url)).status, 401);
  assert.equal((await api('GET', '/api/profile/saved')).status, 401);
  const alex = await login('demo_alex');
  assert.equal((await api('POST', '/api/profile/saved/999999', { cookie: alex })).status, 404);
  assert.equal((await api('POST', '/api/profile/saved/abc', { cookie: alex })).status, 400);
  assert.equal((await api('GET', `/api/recipes/${id}`, { cookie: alex })).data.is_saved, false);

  assert.equal((await api('POST', url, { cookie: alex })).status, 201);
  assert.equal((await api('POST', url, { cookie: alex })).status, 201);          // saving twice is harmless
  assert.equal((await api('GET', `/api/recipes/${id}`, { cookie: alex })).data.is_saved, true);

  const again = await login('demo_alex');                                         // a brand-new session
  assert.deepEqual(titlesOf(await api('GET', '/api/profile/saved', { cookie: again })),
    ['Chicken Tikka Masala', 'Classic Margherita Pizza', 'Street-Style Beef Tacos']);

  const sam = await login('demo_sam');                                            // other users are unaffected
  assert.deepEqual(titlesOf(await api('GET', '/api/profile/saved', { cookie: sam })), ['Creamy Classic Hummus']);

  assert.deepEqual((await api('DELETE', url, { cookie: alex })).data, { saved: false });
  assert.equal((await api('GET', `/api/recipes/${id}`, { cookie: alex })).data.is_saved, false);
  assert.equal((await api('GET', '/api/profile/saved', { cookie: alex })).data.recipes.length, 2);
});

// ---------------------------------------------------------------- comments and replies (task 14)
test('comments: validation, replies, permissions, cascade delete', async () => {
  const tacos = await idOf('Street-Style Beef Tacos');
  const tikka = await idOf('Chicken Tikka Masala');
  const url = `/api/recipes/${tacos}/comments`;
  const commentsOf = async (id, cookie) => (await api('GET', `/api/recipes/${id}`, { cookie })).data.comments;
  const alex = await login('demo_alex');
  const sam = await login('demo_sam');

  assert.equal((await api('POST', url, { body: { body: 'hi' } })).status, 401);
  assert.equal((await api('POST', url, { cookie: sam, body: { body: '   ' } })).status, 400);
  assert.equal((await api('POST', url, { cookie: sam, body: { body: 'x'.repeat(1001) } })).status, 400);
  assert.equal((await api('POST', url, { cookie: sam })).status, 400);
  assert.equal((await commentsOf(tacos)).length, 0);

  const top = await api('POST', url, { cookie: sam, body: { body: '  Love the lime on top!  ' } });
  assert.equal(top.status, 201);
  assert.equal(top.data.body, 'Love the lime on top!');                           // trimmed
  assert.equal(top.data.parent_id, null);

  const seededTikka = (await commentsOf(tikka)).find((c) => !c.parent_id);
  assert.equal((await api('POST', url, { cookie: alex, body: { body: 'x', parentId: seededTikka.id } })).status, 404); // other recipe
  assert.equal((await api('POST', url, { cookie: alex, body: { body: 'x', parentId: 999999 } })).status, 404);
  assert.equal((await api('POST', url, { cookie: alex, body: { body: 'x', parentId: 'abc' } })).status, 400);

  const reply = await api('POST', url, { cookie: alex, body: { body: 'Agreed!', parentId: top.data.id } });
  assert.equal(reply.status, 201);
  assert.equal(reply.data.parent_id, top.data.id);
  const nested = await api('POST', url, { cookie: sam, body: { body: 'Thanks!', parentId: reply.data.id } }); // reply to a reply
  assert.equal(nested.data.parent_id, top.data.id);                                // attached to the top-level comment

  let list = await commentsOf(tacos);
  assert.equal(list.length, 3);
  assert.equal(list.filter((c) => !c.parent_id).length, 1);
  assert.equal(list.filter((c) => c.parent_id === top.data.id).length, 2);

  assert.equal((await api('DELETE', `${url}/${top.data.id}`, { cookie: alex })).status, 403); // not alex's
  assert.equal((await api('DELETE', `${url}/999999`, { cookie: alex })).status, 404);
  assert.equal((await api('DELETE', `${url}/${top.data.id}`)).status, 401);

  assert.equal((await api('DELETE', `${url}/${top.data.id}`, { cookie: sam })).status, 200);
  assert.equal((await commentsOf(tacos)).length, 0);                                // replies removed with their parent
});

test('sessions: wrong password is rejected and a signed-out visitor has no identity', async () => {
  const bad = await fetch(`${base}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'demo_alex@example.com', password: 'wrong' }), redirect: 'manual',
  });
  assert.equal(bad.status, 401);
  assert.equal((await api('GET', '/api/auth/me')).data.user, null);
  const alex = await login('demo_alex');
  assert.equal((await api('GET', '/api/auth/me', { cookie: alex })).data.user.username, 'demo_alex');
});

test('recipe id validation on the community routes', async () => {
  const alex = await login('demo_alex');
  assert.equal((await api('GET', '/api/recipes/abc')).status, 400);
  assert.equal((await api('GET', '/api/recipes/999999')).status, 404);
  assert.equal((await api('POST', '/api/recipes/abc/rating', { cookie: alex, body: { rating: 4 } })).status, 400);
  assert.equal((await api('POST', '/api/recipes/abc/comments', { cookie: alex, body: { body: 'hi' } })).status, 400);
});
