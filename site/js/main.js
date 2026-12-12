import { DEFAULTS } from './config.js';
import { fromInputValues, toDateValue, toTimeValue } from './datetime.js';
import { createPlan } from './engine/planner.js';
import { render } from './view.js';

const $ = (id) => document.getElementById(id);
const NUMERIC = Object.keys(DEFAULTS);
const PERSISTED = [...NUMERIC, 'startDate', 'startTime'];
const STORAGE_KEY = 'ev-charge-walk-planner:form';
const presets = [...document.querySelectorAll('[data-min]')];

function readInput() {
  const input = { start: fromInputValues($('startDate').value, $('startTime').value) };
  for (const id of NUMERIC) input[id] = $(id).value === '' ? NaN : Number($(id).value);
  return input;
}

function update() {
  const input = readInput();
  if (Number.isFinite(input.currentSoc)) $('currentSocSlider').value = input.currentSoc;
  for (const button of presets) {
    const active = input.minSoc === Number(button.dataset.min) && input.maxSoc === Number(button.dataset.max);
    button.setAttribute('aria-pressed', String(active));
  }
  render(createPlan(input), new Date());
}

/**
 * Phones discard background tabs. Without this, coming back to the page hours
 * later would silently restart the plan from the current time.
 * It lasts only as long as the tab; a new visit starts from the defaults.
 */
function save() {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(PERSISTED.map((id) => [id, $(id).value]))));
  } catch { /* storage may be blocked; the planner works without it */ }
}

function restore() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
    for (const id of PERSISTED) if (typeof saved?.[id] === 'string') $(id).value = saved[id];
  } catch { /* ignore unreadable data */ }
}

function changed() {
  update();
  save();
}

function setStartToNow() {
  const now = new Date();
  $('startDate').value = toDateValue(now);
  $('startTime').value = toTimeValue(now);
}

function setDefaults() {
  for (const id of NUMERIC) $(id).value = DEFAULTS[id];
  setStartToNow();
}

$('planner-form').addEventListener('input', (event) => {
  if (event.target.id === 'currentSocSlider') $('currentSoc').value = event.target.value;
  changed();
});
$('planner-form').addEventListener('submit', (event) => event.preventDefault());
$('use-now').addEventListener('click', () => { setStartToNow(); changed(); });
$('reset').addEventListener('click', () => { setDefaults(); changed(); });
for (const button of presets) {
  button.addEventListener('click', () => {
    $('minSoc').value = button.dataset.min;
    $('maxSoc').value = button.dataset.max;
    changed();
  });
}

setDefaults();
restore();
changed();

// Keep the countdown and "Now" marker current, and redraw the timeline to fit.
setInterval(update, 15_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) update(); });
let lastWidth = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === lastWidth) return; // mobile address bar or keyboard
  lastWidth = window.innerWidth;
  update();
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => { /* offline support is optional */ });
}
