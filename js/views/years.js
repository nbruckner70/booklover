// "Jahre" tab of the reading view: one bookshelf per year with all books read in it.
import { $ } from '../ui.js';
import { store } from '../store.js';
import { booksByYear } from '../logic.js';
import { yearShelf, emptyState } from '../templates.js';
import { openEdit } from '../dialogs/edit.js';

export function renderYears() {
  const { years, unknown } = booksByYear(store.db.books, store.db.reading);
  const total = years.reduce((n, y) => n + y.books.length, unknown.length);
  $('#count').textContent = total ? `${total} gelesen` : '';
  if (!total) {
    $('#yearShelves').innerHTML = emptyState('Hier entsteht dein Leseregal', 'Sobald du ein Buch auf „Gelesen“ stellst, steht es hier im Regal.');
    return;
  }
  // The current year always gets a shelf, even while it is still empty
  const now = new Date().getFullYear();
  if (!years.some(y => y.year === now)) years.unshift({ year: now, books: [] });

  $('#yearShelves').innerHTML = years.map(y => yearShelf(y.year, y.books, 'Hier ist noch Platz für dein erstes Buch.')).join('') +
    (unknown.length ? yearShelf('Ohne Jahr', unknown, '', 'Tippe ein Buch an und trage unter „Gelesen bis“ ein, wann du es gelesen hast.') : '');
}

export function initYears() {
  $('#yearShelves').addEventListener('click', e => {
    const spine = e.target.closest('[data-id]');
    if (spine) openEdit(spine.dataset.id);
  });
}
