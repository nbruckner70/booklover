// "Lesen" (reading) view: log pages read (from–to) per day and see them in a month calendar.
// The second tab "Jahre" shows the books read per year (see years.js).
import { $, $$, toast } from '../ui.js';
import { store, addReading, deleteReading } from '../store.js';
import { isoDay, pagesByDay, monthGrid, readingStreak, lastLoggedBook } from '../logic.js';
import { calendar, readingStats, dayEntries, longDay, monthTitle, pickedBook, bookHits } from '../templates.js';
import { initYears, renderYears } from './years.js';

let tab = 'log'; // 'log' or 'years'

let year = new Date().getFullYear(), month = new Date().getMonth(); // month shown
let selected = isoDay();  // tapped day
let chosenBook = null;    // null = nothing chosen yet, '' = deliberately without a book, otherwise book ID

const findBook = id => store.db.books.find(b => b.id === id);
const bookTitle = id => (findBook(id) || {}).title || '';
const byTitle = (a, b) => a.title.localeCompare(b.title, 'de');
const readingNow = () => store.db.books.filter(b => b.status === 'reading').sort(byTitle);

// Without an explicit choice, the book currently being read whose progress was logged last is preselected.
// If none of them has an entry yet: the first book currently being read.
function currentBook() {
  if (chosenBook === null) {
    const now = readingNow();
    return lastLoggedBook(store.db.reading, now) || now[0] || null;
  }
  return chosenBook ? findBook(chosenBook) || null : null;
}

// Search by title, author or series; all words entered must match.
// Books currently being read and titles with a matching start come first.
function searchBooks(query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = b => [b.title, b.authors.join(' '), b.series ? b.series.name : ''].join(' ').toLowerCase();
  const starts = b => b.title.toLowerCase().startsWith(words[0]);
  return store.db.books.filter(b => words.every(w => hay(b).includes(w)))
    .sort((a, b) => (b.status === 'reading') - (a.status === 'reading') || starts(b) - starts(a) || byTitle(a, b))
    .slice(0, 8);
}

// Show the chosen book, otherwise the search field with hits (without a search term: the books currently being read)
function renderBookPick() {
  const book = currentBook();
  const q = $('#logBookQ');
  const query = q.value.trim();
  $('#logBookChosen').innerHTML = book ? pickedBook(book) : '';
  q.hidden = !!book;
  $('#logBookHits').innerHTML = book ? ''
    : query ? bookHits(searchBooks(query), '', 'Kein passendes Buch gefunden.')
    : bookHits(readingNow(), 'Lese gerade', '');
}

// Suggestion for "Von Seite": the page after the book's last logged "Bis Seite"
function nextPage(book) {
  if (!book) return '';
  const last = Math.max(0, ...store.db.reading.filter(e => e.book === book.id && e.to).map(e => e.to));
  return last ? last + 1 : '';
}

const fillFrom = () => { $('#logFrom').value = nextPage(currentBook()); };

function pickBook(id) {
  chosenBook = id;
  $('#logBookQ').value = '';
  renderBookPick();
  fillFrom();
}

export function renderReading() {
  $$('#readTabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === tab));
  $('#readLog').hidden = tab !== 'log';
  $('#yearShelves').hidden = tab !== 'years';
  $('#count').textContent = ''; // the years tab sets its own counter
  if (tab === 'years') { renderYears(); return; }

  const today = isoDay();
  const entries = store.db.reading;
  const byDay = pagesByDay(entries);
  const days = monthGrid(year, month);
  const inMonth = days.filter(d => d && byDay[d]);

  renderBookPick();
  if (!$('#logFrom').value) fillFrom();
  $('#logDate').max = today;
  if (!$('#logDate').value) $('#logDate').value = selected;

  $('#logStats').innerHTML = readingStats(inMonth.reduce((s, d) => s + byDay[d], 0), inMonth.length, readingStreak(byDay));
  $('#calTitle').textContent = monthTitle(year, month);
  const now = new Date();
  $('#calNext').disabled = year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth());
  $('#cal').innerHTML = calendar(days, byDay, selected, today);
  $('#dayDetail').innerHTML = dayEntries(selected, entries.filter(e => e.date === selected), bookTitle);
}

function shiftMonth(step) {
  const d = new Date(year, month + step, 1);
  year = d.getFullYear();
  month = d.getMonth();
  renderReading();
}

function selectDay(day) {
  selected = day;
  $('#logDate').value = day;
  const d = new Date(day + 'T00:00');
  year = d.getFullYear();
  month = d.getMonth();
  renderReading();
}

function submit(e) {
  e.preventDefault();
  const from = parseInt($('#logFrom').value);
  const to = parseInt($('#logTo').value);
  const date = $('#logDate').value;
  if (!(from > 0)) { toast('Bitte die erste gelesene Seite eintragen.'); $('#logFrom').focus(); return; }
  if (!(to > 0)) { toast('Bitte die letzte gelesene Seite eintragen.'); $('#logTo').focus(); return; }
  if (to < from) { toast('„Bis Seite“ darf nicht kleiner sein als „Von Seite“.'); $('#logTo').focus(); return; }
  if (!date || date > isoDay()) { toast('Bitte einen Tag bis heute wählen.'); return; }
  addReading(date, from, to, (currentBook() || {}).id || '');
  const pages = to - from + 1;
  $('#logFrom').value = to + 1; // next time continues on the following page
  $('#logTo').value = '';
  $('#logTo').blur();
  toast(`S. ${from}–${to} (${pages} ${pages === 1 ? 'Seite' : 'Seiten'}) am ${longDay(date)} eingetragen`);
  selectDay(date);
}

export function initReading() {
  initYears();
  $('#readTabs').addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    tab = btn.dataset.tab;
    renderReading();
  });
  $('#logForm').addEventListener('submit', submit);
  $('#logBookQ').addEventListener('input', renderBookPick);
  $('#logBookQ').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault(); // Enter picks the first hit instead of submitting the form
    const first = $('#logBookHits [data-pick]');
    if (first) pickBook(first.dataset.pick);
  });
  $('#logBookHits').addEventListener('click', e => {
    const hit = e.target.closest('[data-pick]');
    if (hit) pickBook(hit.dataset.pick);
  });
  $('#logBookChosen').addEventListener('click', e => {
    if (!e.target.closest('[data-clear]')) return;
    pickBook('');
    $('#logBookQ').focus();
  });
  $('#calPrev').addEventListener('click', () => shiftMonth(-1));
  $('#calNext').addEventListener('click', () => shiftMonth(1));
  $('#cal').addEventListener('click', e => {
    const day = e.target.closest('[data-day]');
    if (day) selectDay(day.dataset.day);
  });
  $('#dayDetail').addEventListener('click', e => {
    const btn = e.target.closest('[data-delete]');
    if (!btn || !confirm('Diesen Eintrag löschen?')) return;
    deleteReading(btn.dataset.delete);
    toast('Eintrag gelöscht');
    renderReading();
  });
}
