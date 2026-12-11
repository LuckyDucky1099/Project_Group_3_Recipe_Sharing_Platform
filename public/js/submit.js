
const form = document.getElementById('recipe-form');
const statusMessage = document.getElementById('form-status');
const submitButton = form.querySelector('button[type="submit"]');
const photoInput = document.getElementById('photo');

const editId = new URLSearchParams(location.search).get('edit');
const isEditing = editId !== null;

let existingImage = null;
let previewUrl = null;
let editReady = !isEditing;

function showStatus(message, error = false) {
    statusMessage.textContent = message;
    statusMessage.className = error ? 'status error' : 'status';
}

// Image preview
const previewContainer = document.createElement('div');
previewContainer.className = 'photo-preview-container';
previewContainer.hidden = true;

const previewImage = document.createElement('img');
previewImage.id = 'photo-preview';
previewImage.alt = 'Recipe photo preview';

const removeButton = document.createElement('button');
removeButton.type = 'button';
removeButton.className = 'magazine-reset-button';
removeButton.textContent = 'Remove Photo';

previewContainer.append(previewImage, removeButton);
photoInput.parentElement.append(previewContainer);

function showPreview(source) {
    previewContainer.hidden = !source;

    if (source) {
        previewImage.src = source;
    } else {
        previewImage.removeAttribute('src');
    }
}

function clearPreview() {
    if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        previewUrl = null;
    }

    photoInput.value = '';
    showPreview(existingImage);
}

photoInput.addEventListener('change', () => {
    const file = photoInput.files[0];

    if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        previewUrl = null;
    }

    if (!file) {
        clearPreview();
        return;
    }

    const allowedTypes = [
        'image/jpeg',
        'image/png',
        'image/webp'
    ];

    if (!allowedTypes.includes(file.type)) {
        clearPreview();
        showStatus('Please select a JPG, PNG, or WebP image.', true);
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        clearPreview();
        showStatus('Please select an image under 5 MB.', true);
        return;
    }

    previewUrl = URL.createObjectURL(file);
    showPreview(previewUrl);
    showStatus('Image ready to be saved.');
});

removeButton.addEventListener('click', () => {
    existingImage = null;
    clearPreview();
    showStatus('Photo removed.');
});

form.addEventListener('reset', () => {
    clearPreview();
    showStatus('');
});

// Load existing recipe for editing
async function loadRecipe() {
    submitButton.disabled = true;
    submitButton.textContent = 'Save Changes';

    document.title = 'Edit Recipe | Recipe Share';
    document.querySelector('.submission-intro h1').textContent =
        'Edit your recipe.';

    document.querySelector('.submission-intro > p:last-child').textContent =
        'Update your recipe details and save your changes.';

    const resetButton = form.querySelector('button[type="reset"]');
    resetButton.type = 'button';
    resetButton.textContent = 'Cancel Editing';

    resetButton.addEventListener('click', () => {
        location.href = `/recipe.html?id=${encodeURIComponent(editId)}`;
    });

    try {
        if (!/^\d+$/.test(editId)) {
            throw new Error('Invalid recipe ID.');
        }

        const accountResponse = await fetch('/api/auth/me');
        const account = await accountResponse.json();

        if (!accountResponse.ok || !account.user) {
            throw new Error('Please log in to edit your recipe.');
        }

        const response = await fetch(`/api/recipes/${editId}`);

        if (!response.ok) {
            throw new Error('Unable to load this recipe.');
        }

        const recipe = await response.json();

        if (account.user.username !== recipe.author) {
            throw new Error('You can only edit your own recipes.');
        }

        document.getElementById('title').value = recipe.title || '';
        document.getElementById('description').value = recipe.description || '';
        document.getElementById('cuisine').value = recipe.cuisine || '';
        document.getElementById('mealType').value = recipe.meal_type || '';
        document.getElementById('cookTime').value = recipe.cook_time_minutes || '';
        document.getElementById('servings').value = recipe.servings || '';
        document.getElementById('difficulty').value = recipe.difficulty || '';

        document.getElementById('ingredients').value =
            (recipe.ingredients || [])
                .map(item => item.quantity
                    ? `${item.name} | ${item.quantity}`
                    : item.name)
                .join('\n');

        document.getElementById('instructions').value =
            (recipe.steps || []).join('\n');

        document.querySelectorAll('input[name="dietaryTags"]')
            .forEach(input => {
                input.checked =
                    (recipe.dietary_tags || []).includes(input.value);
            });

        existingImage = recipe.image_url || null;
        showPreview(existingImage);

        editReady = true;
        submitButton.disabled = false;

        showStatus('Recipe loaded successfully.');

    } catch (error) {
        showStatus(error.message, true);
    }
}

function readPhoto(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Unable to read image.'));
        reader.readAsDataURL(file);
    });
}

// Submit or update recipe
form.addEventListener('submit', async event => {
    event.preventDefault();

    if (!editReady || !form.reportValidity()) return;

    const ingredients = document.getElementById('ingredients').value
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean)
        .map(line => {
            const [name, ...quantity] = line.split('|');

            return {
                name: name.trim(),
                quantity: quantity.join('|').trim()
            };
        });

    const instructions = document.getElementById('instructions').value
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean);

    const dietaryTags = Array.from(
        document.querySelectorAll('input[name="dietaryTags"]:checked')
    ).map(input => input.value);

    const recipe = {
        title: document.getElementById('title').value.trim(),
        description: document.getElementById('description').value.trim(),
        cuisine: document.getElementById('cuisine').value,
        meal_type: document.getElementById('mealType').value,
        ingredients,
        instructions: instructions.join('\n'),
        cook_time_minutes: Number(
            document.getElementById('cookTime').value
        ),
        difficulty: document.getElementById('difficulty').value,
        servings: Number(
            document.getElementById('servings').value
        ),
        dietary_tags: dietaryTags,
        image_url: existingImage
    };

    if (!recipe.title || !recipe.description) {
        showStatus('Please enter a recipe name and description.', true);
        return;
    }

    if (!ingredients.length ||
        ingredients.some(item => !item.name) ||
        !instructions.length) {
        showStatus('Please enter valid ingredients and instructions.', true);
        return;
    }

    submitButton.disabled = true;

    showStatus(
        isEditing ? 'Saving changes...' : 'Publishing recipe...'
    );

    try {
        const accountResponse = await fetch('/api/auth/me');
        const account = await accountResponse.json();

        if (!accountResponse.ok || !account.user) {
            throw new Error('Please log in before submitting a recipe.');
        }

        const selectedPhoto = photoInput.files[0];

        if (selectedPhoto) {
            if (!['image/jpeg', 'image/png', 'image/webp'].includes(selectedPhoto.type)) {
                throw new Error('Invalid image type.');
            }

            if (selectedPhoto.size > 5 * 1024 * 1024) {
                throw new Error('Image must be under 5 MB.');
            }

            recipe.image_url = await readPhoto(selectedPhoto);
        }
        const endpoint = isEditing
            ? `/api/recipes/${editId}`
            : '/api/recipes';

        const response = await fetch(endpoint, {
            method: isEditing ? 'PUT' : 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'same-origin',
            body: JSON.stringify(recipe)
        });

        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
            if (isEditing && [404, 405].includes(response.status)) {
                throw new Error('Recipe saving is not available yet.');
            }

            throw new Error(
                result.error || 'Unable to save recipe.'
            );
        }

        if (isEditing) {
            location.href = `/recipe.html?id=${editId}`;
        } else {
            form.reset();
            showStatus('Your recipe was published successfully!');
        }

    } catch (error) {
        showStatus(error.message, true);
    } finally {
        submitButton.disabled = false;
    }
});

if (isEditing) {
    loadRecipe();
} else {
    fetch('/api/auth/me')
        .then(res => res.json())
        .then(data => {
            if (!data.user) {
                location.href = '/login.html';
            }
        });
}