
// Brenden Cabrera - Phase 1: Recipe details
// Phase 2: Responsive layout and community sections - Luey Diaz

import { el, formatTime, mealClass, getJson } from './common.js';

const root = document.getElementById('recipe');

function showMessage(text) {
    root.replaceChildren(
        el('p', { class: 'status', role: 'alert' }, text)
    );
}

function render(r) {
    document.title = `${r.title} | Recipe Share`;

    const ingredients = r.ingredients || [];
    const steps = r.steps || [];

    root.replaceChildren(
        el('section', { class: 'recipe-head' },

            r.image_url
                ? el('img', {
                    class: 'recipe-detail-image',
                    src: r.image_url,
                    alt: r.title
                })
                : el('div', {
                    class: `thumb ${mealClass(r.meal_type)}`
                }, `${r.cuisine} · ${r.meal_type}`),

            el('div', { class: 'recipe-head-body' },

                el('p', { class: 'eyebrow' }, 'FROM OUR COMMUNITY'),

                el('h1', {}, r.title),

                el('p', { class: 'lede' },
                    r.description || 'No description provided.'
                ),

                el('ul', {
                    class: 'tags',
                    'aria-label': 'Recipe details'
                },
                    el('li', { class: 'tag' }, r.cuisine),
                    el('li', { class: 'tag' }, r.meal_type),
                    el('li', { class: 'tag' },
                        formatTime(r.cook_time_minutes)
                    ),
                    el('li', { class: 'tag' }, r.difficulty),

                    (r.dietary_tags || []).map(tag =>
                        el('li', { class: 'tag diet' }, tag)
                    )
                ),

                el('p', { class: 'meta' },
                    `Shared by ${r.author}`
                ),

                el('div', { id: 'recipe-owner-actions' })
            )
        ),

        el('div', { class: 'recipe-body' },

            el('section', { class: 'panel' },

                el('h2', {}, 'Ingredients'),

                ingredients.length
                    ? el('ul', { class: 'ingredients' },
                        ingredients.map(item =>
                            el('li', {},
                                el('span', {}, item.name),
                                el('span', { class: 'qty' },
                                    item.quantity
                                )
                            )
                        )
                    )
                    : el('p', { class: 'status' },
                        'No ingredients listed.'
                    )
            ),

            el('section', { class: 'panel' },

                el('h2', {}, 'Cooking Instructions'),

                steps.length
                    ? el('ol', { class: 'steps' },
                        steps.map(step => el('li', {}, step))
                    )
                    : el('p', { class: 'status' },
                        'No instructions available.'
                    )
            )
        ),

        el('section', {
            class: 'panel community-panel',
            id: 'ratings-section'
        },

            el('p', { class: 'eyebrow' }, 'COMMUNITY FEEDBACK'),

            el('h2', {}, 'Recipe Ratings'),

            el('div', { id: 'rating-summary' },
                el('p', { class: 'status' },
                    'Ratings are currently unavailable.'
                )
            ),

            el('div', { id: 'rating-controls' })
        ),

        el('section', {
            class: 'panel community-panel',
            id: 'comments-section'
        },

            el('h2', {}, 'Comments'),

            el('p', { class: 'lede' },
                'Share your experience with this recipe.'
            ),

            el('div', { id: 'comment-list' },
                el('p', { class: 'status' },
                    'Comments are currently unavailable.'
                )
            ),

            el('div', { id: 'comment-controls' })
        )
    );

    showOwnerActions(r);
}

async function showOwnerActions(recipe) {
    try {
        const data = await getJson('/api/auth/me');

        if (data.user && data.user.username === recipe.author) {
            document.getElementById('recipe-owner-actions').append(
                el('a', {
                    class: 'magazine-button',
                    href: `/submit.html?edit=${recipe.id}`
                }, 'Edit Recipe')
            );
        }
    } catch {
        // Guest users do not see editing controls.
    }
}

async function init() {
    const id = new URLSearchParams(location.search).get('id');

    if (!id || !/^\d+$/.test(id)) {
        showMessage('Please select a recipe from the Explore page.');
        return;
    }

    showMessage('Loading recipe...');

    try {
        const recipe = await getJson(`/api/recipes/${id}`);
        render(recipe);
    } catch (error) {
        showMessage(
            error.status === 404
                ? 'Recipe not found.'
                : 'Unable to load this recipe. Please try again.'
        );
    }
}

init();
