// Brenden Cabrera - Phase 1: Recipe details
// Phase 2: Responsive layout and community sections - Luey Diaz

import { el, formatTime, mealClass, getJson } from './common.js';
import { starRow, starInput, ratingText } from './stars.js';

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

                el('div', { class: 'head-rating', id: 'head-rating' }),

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
    const headDiv = document.getElementById('head-rating');

    // Shows the average as stars plus text, in the page header and in the ratings section.
    function updateSummary(avg, count) {
        const stars = () => starRow(count ? avg : null);
        summaryDiv.replaceChildren(
            el('div', { class: 'rating-summary' },
                stars(),
                el('span', {}, count > 0
                    ? `${avg.toFixed(1)} out of 5 (${count} rating${count === 1 ? '' : 's'})`
                    : 'No ratings yet.')
            )
        );
        headDiv.replaceChildren(stars(), el('span', {}, ratingText(avg, count)));
    }

    updateSummary(recipe.average_rating, recipe.rating_count);

    if (!currentUser) {
        controlsDiv.replaceChildren(
            el('p', { class: 'status' }, 'Log in to rate this recipe.')
        );
        return;
    }

    const message = el('p', { class: 'status inline', role: 'status', 'aria-live': 'polite' },
        recipe.user_rating ? `You rated this ${recipe.user_rating} out of 5. Pick a different star to change it.` : '');

    const stars = starInput({
        name: 'my-rating',
        value: recipe.user_rating,
        onChange: async num => {
            message.classList.remove('error');
            message.textContent = 'Saving...';
            try {
                const res = await fetch(`/api/recipes/${recipe.id}/rating`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'same-origin',
                    body: JSON.stringify({ rating: num })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.error || 'Could not save your rating.');
                updateSummary(data.average_rating, data.rating_count);
                message.textContent = `Thanks! You rated this ${data.user_rating} out of 5.`;
            } catch (err) {
                message.classList.add('error');
                message.textContent = err.message;
            }
        }
    });

    controlsDiv.replaceChildren(
        el('p', {}, recipe.user_rating ? 'Your rating' : 'Rate this recipe'),
        stars,
        message
    );
}

function setupComments(recipe, currentUser) {
    const controlsDiv = document.getElementById('comment-controls');
    const listDiv = document.getElementById('comment-list');
    let comments = recipe.comments || [];
    let replyingTo = null;   // id of the top-level comment whose reply box is open

    async function send(body, parentId) {
        const res = await fetch(`/api/recipes/${recipe.id}/comments`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify(parentId ? { body, parentId } : { body })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Could not post your comment.');
        return data;
    }

    // A textarea + button. onSubmit(body) must resolve on success; errors are shown under the box.
    function commentForm({ placeholder, label, onSubmit, onCancel }) {
        const input = el('textarea', {
            rows: '3',
            maxlength: '1000',
            placeholder,
            'aria-label': placeholder,
            required: true
        });
        const submitBtn = el('button', { type: 'submit', class: 'magazine-submit-button' }, label);
        const error = el('p', { class: 'status error inline', role: 'alert' });
        const row = el('div', { class: 'comment-form-row' }, submitBtn);
        if (onCancel) {
            const cancel = el('button', { type: 'button', class: 'magazine-reset-button' }, 'Cancel');
            cancel.addEventListener('click', onCancel);
            row.append(cancel);
        }
        const form = el('form', { class: 'comment-form' }, input, row, error);
        form.addEventListener('submit', async e => {
            e.preventDefault();
            const body = input.value.trim();
            if (!body) return;
            submitBtn.disabled = true;
            error.textContent = '';
            try {
                await onSubmit(body);
                input.value = '';
            } catch (err) {
                error.textContent = err.message;
            } finally {
                submitBtn.disabled = false;
            }
        });
        return form;
    }

    function renderComment(c, isReply) {
        const mine = currentUser && currentUser.id === c.user_id;
        const actions = el('div', { class: 'comment-actions' });

        if (currentUser && !isReply) {
            const replyBtn = el('button', { type: 'button', class: 'link-btn' }, 'Reply');
            replyBtn.addEventListener('click', () => {
                replyingTo = replyingTo === c.id ? null : c.id;
                renderCommentList();
            });
            actions.append(replyBtn);
        }
        if (mine) {
            const deleteBtn = el('button', { type: 'button', class: 'link-btn danger' }, 'Delete');
            deleteBtn.addEventListener('click', async () => {
                const res = await fetch(`/api/recipes/${recipe.id}/comments/${c.id}`, {
                    method: 'DELETE',
                    credentials: 'same-origin'
                });
                if (res.ok) {
                    // Deleting a comment also deletes its replies (the database does the same).
                    comments = comments.filter(item => item.id !== c.id && item.parent_id !== c.id);
                    renderCommentList();
                }
            });
            actions.append(deleteBtn);
        }

        return el('div', { class: isReply ? 'comment reply' : 'comment' },
            el('header', {},
                el('strong', {}, c.author),
                el('time', { datetime: c.created_at }, new Date(c.created_at).toLocaleDateString())
            ),
            el('p', { class: 'comment-body' }, c.body),
            actions
        );
    }

    function renderCommentList() {
        if (!comments.length) {
            listDiv.replaceChildren(el('p', { class: 'status' }, 'No comments yet.'));
            return;
        }

        const top = comments.filter(c => !c.parent_id);
        const repliesOf = id => comments
            .filter(c => c.parent_id === id)
            .sort((a, b) => new Date(a.created_at) - new Date(b.created_at) || a.id - b.id);

        listDiv.replaceChildren(
            ...top.map(c => {
                const node = renderComment(c, false);
                const replies = repliesOf(c.id);
                if (replies.length) {
                    node.append(el('div', { class: 'replies' }, replies.map(r => renderComment(r, true))));
                }
                if (currentUser && replyingTo === c.id) {
                    node.append(el('div', { class: 'reply-box' },
                        commentForm({
                            placeholder: `Reply to ${c.author}...`,
                            label: 'Post Reply',
                            onCancel: () => { replyingTo = null; renderCommentList(); },
                            onSubmit: async body => {
                                comments.push(await send(body, c.id));
                                replyingTo = null;
                                renderCommentList();
                            }
                        })));
                }
                return node;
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

    controlsDiv.replaceChildren(commentForm({
        placeholder: 'Write your comment...',
        label: 'Post Comment',
        onSubmit: async body => {
            comments.unshift(await send(body, null));
            renderCommentList();
        }
    }));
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