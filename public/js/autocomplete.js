// Brenden Cabrera - Phase 2: accessible autocomplete (combobox + listbox) for text inputs.
// type: 'title' | 'ingredient'. With segment:true the suggestion applies to the text after the last comma.
import { el, getJson } from './common.js';

export function attachAutocomplete(input, { type, segment = false, onPick }) {
  const listId = `${input.id}-suggestions`;
  const list = el('ul', { class: 'suggestions', id: listId, role: 'listbox', hidden: true });
  input.after(list);
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', listId);
  input.setAttribute('aria-expanded', 'false');

  let items = [];
  let active = -1;
  let latest = 0;
  let timer;

  const currentTerm = () => (segment ? input.value.split(',').pop() : input.value).trim();

  function close() {
    list.hidden = true;
    active = -1;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }
  function setActive(index) {
    active = index;
    [...list.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === index)));
    if (index >= 0) input.setAttribute('aria-activedescendant', `${listId}-${index}`);
    else input.removeAttribute('aria-activedescendant');
  }
  function pick(text) {
    if (segment) {
      const parts = input.value.split(',').map((s) => s.trim());
      parts[parts.length - 1] = text;
      input.value = `${parts.filter(Boolean).join(', ')}, `;   // trailing comma: ready for the next ingredient
    } else {
      input.value = text;
    }
    close();
    if (onPick) onPick();
  }
  function show(suggestions) {
    items = suggestions;
    if (items.length === 0) return close();
    list.replaceChildren(...items.map((text, i) => {
      const li = el('li', { role: 'option', id: `${listId}-${i}`, 'aria-selected': 'false' }, text);
      li.addEventListener('click', () => pick(text));
      return li;
    }));
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    setActive(-1);
  }
  async function refresh() {
    const term = currentTerm();
    if (term.length < 2) return close();
    const mine = ++latest;                                        // ignore out-of-order responses
    try {
      const data = await getJson(`/api/search/suggest?type=${type}&q=${encodeURIComponent(term)}`);
      if (mine === latest) show(data.suggestions);
    } catch {
      close();                                                    // autocomplete is optional; searching still works
    }
  }

  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(refresh, 200); });
  input.addEventListener('keydown', (e) => {
    if (list.hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((active + 1) % items.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((active - 1 + items.length) % items.length); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(items[active]); }
    else if (e.key === 'Escape') close();
  });
  list.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus in the input while clicking an option
  input.addEventListener('blur', close);
}
