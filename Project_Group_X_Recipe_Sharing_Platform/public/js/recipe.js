// Brenden Cabrera - Phase 1: Recipe details
// Phase 2: Responsive layout and community sections - Luey Diaz

import { el, formatTime, mealClass, getJson } from './common.js';

const root = document.getElementById('recipe');

function showMessage(text) {
    root.replaceChildren(
        el('p', { class: 'status', role: 'alert' }, text)
    );
}

function render(r, currentUser) {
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

            el('div', { id: 'rating-summary' }),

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

            el('div', { id: 'comment-controls' }),

            el('div', { id: 'comment-list' })
        )
    );

    setupActions(r, currentUser);
    setupRatings(r, currentUser);
    setupComments(r, currentUser);
}

function setupActions(recipe, currentUser) {
    const actionsDiv = document.getElementById('recipe-owner-actions');
    if (!currentUser) return;

    // Save / Unsave button for any logged-in user
    let isSaved = Boolean(recipe.is_saved);
    const saveButton = el(
        'button',
        { type: 'button', class: 'magazine-reset-button' },
        isSaved ? 'Saved' : 'Save Recipe'
    );

    saveButton.addEventListener('click', async () => {
        const method = isSaved ? 'DELETE' : 'POST';
        const res = await fetch(`/api/profile/saved/${recipe.id}`, {
            method,
            credentials: 'same-origin'
        });
        if (res.ok) {
            isSaved = !isSaved;
            saveButton.textContent = isSaved ? 'Saved' : 'Save Recipe';
        }
    });

    actionsDiv.append(saveButton);

    // Edit & Delete buttons for the recipe owner
    if (currentUser.username === recipe.author) {
        const editLink = el('a', {
            class: 'magazine-button',
            href: `/submit.html?edit=${recipe.id}`
        }, 'Edit Recipe');

        const deleteButton = el(
            'button',
            { type: 'button', class: 'magazine-reset-button' },
            'Delete Recipe'
        );

        deleteButton.addEventListener('click', async () => {
            if (!confirm('Delete this recipe?')) return;
            const res = await fetch(`/api/recipes/${recipe.id}`, {
                method: 'DELETE',
                credentials: 'same-origin'
            });
            if (res.ok) {
                location.href = '/profile.html';
            } else {
                const err = await res.json().catch(() => ({}));
                alert(err.error || 'Could not delete recipe.');
            }
        });

        actionsDiv.append(' ', editLink, ' ', deleteButton);
    }
}

function setupRatings(recipe, currentUser) {
    const summaryDiv = document.getElementById('rating-summary');
    const controlsDiv = document.getElementById('rating-controls');

    function updateSummary(avg, count) {
        summaryDiv.replaceChildren(
            el('p', { class: 'status' },
                count > 0
                    ? `Average Rating: ${avg} / 5 (${count} rating${count === 1 ? '' : 's'})`
                    : 'No ratings yet.'
            )
        );
    }

    updateSummary(recipe.average_rating, recipe.rating_count);

    if (!currentUser) {
        controlsDiv.replaceChildren(
            el('p', { class: 'status' }, 'Log in to rate this recipe.')
        );
        return;
    }

    let currentRating = recipe.user_rating;
    const buttons = [1, 2, 3, 4, 5].map(num => {
        const btn = el(
            'button',
            {
                type: 'button',
                class: currentRating === num ? 'magazine-submit-button' : 'magazine-reset-button'
            },
            `${num} Star${num === 1 ? '' : 's'}`
        );

        btn.addEventListener('click', async () => {
            const res = await fetch(`/api/recipes/${recipe.id}/rating`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ rating: num })
            });
            if (res.ok) {
                const data = await res.json();
                currentRating = data.user_rating;
                updateSummary(data.average_rating, data.rating_count);
                buttons.forEach((b, idx) => {
                    b.className = (idx + 1 === currentRating)
                        ? 'magazine-submit-button'
                        : 'magazine-reset-button';
                });
            }
        });

        return btn;
    });

    controlsDiv.replaceChildren(...buttons);
}

function setupComments(recipe, currentUser) {
    const controlsDiv = document.getElementById('comment-controls');
    const listDiv = document.getElementById('comment-list');
    let comments = recipe.comments || [];

    function renderCommentList() {
        if (!comments.length) {
            listDiv.replaceChildren(
                el('p', { class: 'status' }, 'No comments yet.')
            );
            return;
        }

        listDiv.replaceChildren(
            ...comments.map(c => {
                const canDelete = currentUser && currentUser.id === c.user_id;
                const deleteBtn = canDelete
                    ? el('button', { type: 'button', class: 'magazine-reset-button' }, 'Delete')
                    : null;

                if (deleteBtn) {
                    deleteBtn.addEventListener('click', async () => {
                        const res = await fetch(`/api/recipes/${recipe.id}/comments/${c.id}`, {
                            method: 'DELETE',
                            credentials: 'same-origin'
                        });
                        if (res.ok) {
                            comments = comments.filter(item => item.id !== c.id);
                            renderCommentList();
                        }
                    });
                }

                return el('div', { class: 'panel' },
                    el('p', {}, el('strong', {}, c.author)),
                    el('p', {}, c.body),
                    deleteBtn
                );
            })
        );
    }

    renderCommentList();

    if (!currentUser) {
        controlsDiv.replaceChildren(
            el('p', { class: 'status' }, 'Log in to leave a comment.')
        );
        return;
    }

    const input = el('textarea', {
        rows: '3',
        placeholder: 'Write your comment...',
        required: true
    });
    const submitBtn = el('button', {
        type: 'submit',
        class: 'magazine-submit-button'
    }, 'Post Comment');

    const form = el('form', {}, input, submitBtn);

    form.addEventListener('submit', async e => {
        e.preventDefault();
        const body = input.value.trim();
        if (!body) return;

        const res = await fetch(`/api/recipes/${recipe.id}/comments`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ body })
        });

        if (res.ok) {
            const newComment = await res.json();
            comments.unshift(newComment);
            input.value = '';
            renderCommentList();
        }
    });

    controlsDiv.replaceChildren(form);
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
        let currentUser = null;
        try {
            const account = await getJson('/api/auth/me');
            currentUser = account.user;
        } catch {
            // Guest user
        }
        render(recipe, currentUser);
    } catch (error) {
        showMessage(
            error.status === 404
                ? 'Recipe not found.'
                : 'Unable to load this recipe. Please try again.'
        );
    }
}

init();