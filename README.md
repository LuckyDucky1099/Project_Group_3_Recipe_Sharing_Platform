# Recipe Sharing Platform (CS 312)

A community recipe sharing website built with Node.js, Express, and PostgreSQL. Users can discover recipes, share their own recipes, upload photos, leave ratings and comments, and save their favorite recipes.

## Group 3 Members

- Luey Diaz
- Brenden Cabrera
- Jasper Careless

## Features

- Homepage with featured recipes
- Recipe search and filtering
- Recipe submission with image uploads
- Recipe editing and deletion
- User registration and login
- Individual user profiles
- Recipe ratings and comments
- Saved recipes
- Responsive desktop and mobile layouts

## Requirements

- Node.js 18 or newer
- PostgreSQL 14 or newer
- npm
- pgAdmin or another PostgreSQL management tool

## Local Setup

### 1. Create the Database

Open PostgreSQL or pgAdmin and run the following commands as an administrator:

```sql
CREATE USER recipe_user WITH PASSWORD 'recipe_pass';
CREATE DATABASE recipe_share OWNER recipe_user;
```

If the database and user already exist, skip this step.

### 2. Initialize the Database

Connect to the recipe_share database and execute the contents of:

```text
db/schema.sql
```

This creates the eight tables required by the application.

If the tables were created using an administrator account, grant the application user the necessary permissions:

```sql
GRANT USAGE ON SCHEMA public TO recipe_user;

GRANT SELECT, INSERT, UPDATE, DELETE
ON ALL TABLES IN SCHEMA public TO recipe_user;

GRANT USAGE, SELECT
ON ALL SEQUENCES IN SCHEMA public TO recipe_user;
```

### 3. Configure Environment Variables

Copy .env.example to .env in the main project directory.

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

macOS or Linux:

```bash
cp .env.example .env
```

Update the environment variables to match your local configuration.

```env
DATABASE_URL=postgresql://recipe_user:recipe_pass@localhost:5432/recipe_share
SESSION_SECRET=replace_with_your_own_random_secret
```

### 4. Install Dependencies

From the main project directory, run:

```bash
npm install
```

### 5. Seed Sample Recipes

```bash
npm run seed
```

The seed script loads 13 example recipes, including the three featured homepage recipes.

Existing recipes with matching titles are skipped. Running the seed command again does not delete existing recipes or create additional copies of those recipes.

The database tables must be initialized before running this command.

### 6. Start the Application

```bash
npm start
```

Open the following URL in your browser:

http://localhost:3000

## Featured Recipes

The homepage includes three featured recipes:

- Classic Italian Pasta
- Fresh Garden Salad
- Weekend Pancakes

Featured recipe links are retrieved dynamically from the database rather than relying on fixed recipe IDs.

## API

- `GET /api/search?q=&ingredient=&cuisine=&mealType=` - Search and filter recipes.
- `GET /api/search/filters` - Retrieve available cuisines and meal types.
- `GET /api/recipes/:id` - Retrieve an individual recipe with its ingredients and instructions.

## Troubleshooting

- If the database connection fails, verify that PostgreSQL is running and that the credentials in .env are correct.
- If database tables are missing, execute db/schema.sql before running the seed command.
- If a database permission error occurs, verify that recipe_user has the required table and sequence permissions.
- If featured recipes are missing, run npm run seed and refresh the homepage.
- If port 3000 is already in use, stop any previously running instance of the application.

## Security

The .env file contains private configuration information and should not be committed to GitHub. The node_modules directory is also excluded from the repository.