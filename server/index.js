// Jasper Careless - Phase 1: Express server, sessions, and route mounting
const express = require('express');
const path = require('path');
const session = require('express-session');
require('dotenv').config();

const authRoutes = require('./routes/auth');
const recipeRoutes = require('./routes/recipes');
const searchRoutes = require('./routes/search');
const profileRoutes = require('./routes/profile');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// Express 5 leaves req.body undefined when a request has no body; give the routes an empty object instead.
app.use((req, res, next) => {
  if (req.body === undefined) req.body = {};
  next();
});
app.use(express.static(path.join(__dirname, '..', 'public')));

// Session middleware
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'cs312_recipe_secret',
    resave: false,
    saveUninitialized: false,
  })
);

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/recipes', recipeRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/profile', profileRoutes);

// Unknown /api paths return JSON instead of an HTML page
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Error handler for next(err) calls (bad JSON bodies are the client's fault, so they get a 400)
app.use((err, req, res, next) => {
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: 'Bad request' });
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

// Only start listening when run directly, so the tests can import the app.
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

module.exports = app;