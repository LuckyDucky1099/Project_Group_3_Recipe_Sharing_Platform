
// Phase 2 - User profile and recipe collections

import { el, getJson, formatTime } from './common.js';

const profileStatus = document.getElementById('profile-status');
const profileContent = document.getElementById('profile-content');
const profileLogin = document.getElementById('profile-login');

const uploadedRecipes = document.getElementById('uploaded-recipes');
const savedRecipes = document.getElementById('saved-recipes');

// Proposed endpoint for backend integration.
const SAVED_RECIPES_ENDPOINT = '/api/profile/saved';

function showEmpty(container, heading, message, link, linkText) {
    container.replaceChildren(
        el('div', { class: 'profile-empty' },
            el('h3', {}, heading),
            el('p', {}, message),
            el('a', {
                href: link,
                class: 'magazine-button'
            }, linkText)
        )
    );
}

function showError(container, message) {
    container.replaceChildren(
        el('p', {
            class: 'status error',
            role: 'alert'
        }, message)
    );
}

function createRecipeCard(recipe, editable = false) {
    const recipeId = encodeURIComponent(recipe.id);

    return el('article', { class: 'profile-recipe-card' },

        recipe.image_url
            ? el('img', {
                class: 'profile-recipe-image',
                src: recipe.image_url,
                alt: recipe.title,
                loading: 'lazy'
            })
            : el('div', {
                class: 'profile-image-placeholder'
            }, recipe.meal_type || 'Recipe'),

        el('div', { class: 'profile-card-content' },

            el('p', { class: 'eyebrow' },
                recipe.cuisine || 'COMMUNITY RECIPE'
            ),

            el('h3', {}, recipe.title),

            el('p', { class: 'meta' },
                [
                    recipe.cook_time_minutes
                        ? formatTime(recipe.cook_time_minutes)
                        : '',
                    recipe.difficulty || ''
                ].filter(Boolean).join(' · ')
            ),

            el('p', {},
                recipe.description || 'No description provided.'
            ),

            el('div', { class: 'profile-card-actions' },

                el('a', {
                    class: 'magazine-text-link',
                    href: `/recipe.html?id=${recipeId}`
                }, 'View Recipe'),

                editable
                    ? el('a', {
                        class: 'magazine-text-link',
                        href: `/submit.html?edit=${recipeId}`
                    }, 'Edit Recipe')
                    : null
            )
        )
    );
}

async function loadUploadedRecipes(username) {
    try {
        // Uses the existing Phase 1 recipe endpoint.
        // Jasper can replace this with a dedicated profile endpoint.
        const recipes = await getJson('/api/recipes');

        const ownedRecipes = recipes.filter(
            recipe => recipe.author === username
        );

        document.getElementById('uploaded-count').textContent =
            ownedRecipes.length;

        if (!ownedRecipes.length) {
            showEmpty(
                uploadedRecipes,
                'Your kitchen is waiting.',
                "You haven't shared any recipes yet.",
                '/submit.html',
                'Share Your First Recipe'
            );

            return;
        }

        uploadedRecipes.replaceChildren(
            ...ownedRecipes.map(recipe =>
                createRecipeCard(recipe, true)
            )
        );

    } catch (error) {
        showError(
            uploadedRecipes,
            'Unable to load your recipes. Please try again.'
        );
    }
}

async function loadSavedRecipes() {
    try {
        const result = await getJson(SAVED_RECIPES_ENDPOINT);

        const recipes = Array.isArray(result)
            ? result
            : result.recipes;

        if (!Array.isArray(recipes)) {
            throw new Error('Invalid saved recipes response.');
        }

        document.getElementById('saved-count').textContent =
            recipes.length;

        if (!recipes.length) {
            showEmpty(
                savedRecipes,
                'Nothing saved yet.',
                'Explore the community and save your favorite recipes.',
                '/search.html',
                'Explore Recipes'
            );

            return;
        }

        savedRecipes.replaceChildren(
            ...recipes.map(recipe => createRecipeCard(recipe))
        );

    } catch (error) {
        showError(
            savedRecipes,
            [404, 405].includes(error.status)
                ? 'Saved collections are not available yet.'
                : 'Unable to load saved recipes. Please try again.'
        );
    }
}

async function init() {
    try {
        const account = await getJson('/api/auth/me');

        if (!account.user) {
            profileStatus.textContent = '';
            profileLogin.hidden = false;
            return;
        }

        const username = account.user.username;

        document.getElementById('profile-name').textContent =
            `Welcome, ${username}!`;

        document.getElementById('profile-avatar').textContent =
            username.charAt(0).toUpperCase();

        document.getElementById('logout-link').hidden = false;

        profileContent.hidden = false;
        profileStatus.textContent = '';

        await Promise.all([
            loadUploadedRecipes(username),
            loadSavedRecipes()
        ]);

    } catch (error) {
        if ([401, 403].includes(error.status)) {
            profileStatus.textContent = '';
            profileLogin.hidden = false;
            return;
        }

        profileStatus.textContent =
            'Unable to load your profile. Please try again.';

        profileStatus.className = 'status error';
    }
}

init();
