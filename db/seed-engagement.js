// Example ratings, comments (with replies), and saved recipes for the demo users.
// Titles must match db/seed-data.js; usernames are created by db/seed.js.
module.exports = {
  ratings: [
    ['Chicken Tikka Masala', 'demo_alex', 5], ['Chicken Tikka Masala', 'demo_sam', 4],
    ['Street-Style Beef Tacos', 'demo_alex', 4],
    ['Classic Margherita Pizza', 'demo_alex', 5], ['Classic Margherita Pizza', 'demo_sam', 5],
    ['Spaghetti Carbonara', 'demo_sam', 4], ['Spaghetti Carbonara', 'demo_alex', 3],
    ['Fluffy Buttermilk Pancakes', 'demo_sam', 5],
    ['Chicken Teriyaki Rice Bowl', 'demo_alex', 4],
    ['Shrimp Pad Thai', 'demo_sam', 3],
    ['Greek Salad', 'demo_alex', 5], ['Greek Salad', 'demo_sam', 4],
    ['Creamy Classic Hummus', 'demo_sam', 4],
    ['Molten Chocolate Lava Cake', 'demo_alex', 5],
  ],
  comments: [
    { recipe: 'Chicken Tikka Masala', user: 'demo_alex', body: 'Made this for dinner last night and the sauce was incredible. I added a little extra garam masala.',
      replies: [{ user: 'demo_sam', body: 'Did you marinate the chicken overnight? I only had 20 minutes.' },
                { user: 'demo_alex', body: 'Only about an hour, and it was still great.' }] },
    { recipe: 'Classic Margherita Pizza', user: 'demo_sam', body: 'A pizza stone makes the crust much crispier.', replies: [] },
  ],
  saved: [
    ['demo_alex', 'Chicken Tikka Masala'], ['demo_alex', 'Classic Margherita Pizza'],
    ['demo_sam', 'Creamy Classic Hummus'],
  ],
};
