import { ORDERS, STATUSES, TODAY } from './orders.js';

const NEXT_STATUS = { New: 'Baking', Baking: 'Ready', Ready: 'Collected' };
const NEXT_ACTION = { New: 'Start baking', Baking: 'Mark ready', Ready: 'Mark collected' };
const PARAMS = new URLSearchParams(window.location.search);
const REQUESTED = PARAMS.get('state');

const stateEl = document.getElementById('state-panel');
const ordersView = document.getElementById('orders-view');
const todayEl = document.getElementById('today');
const searchEl = document.getElementById('search');
const filtersEl = document.getElementById('filters');
const undoEl = document.getElementById('undo');
const summaryEl = document.getElementById('summary');
const listWrap = document.getElementById('list-wrap');
const detailsEl = document.getElementById('details');
const detailsBody = document.getElementById('details-body');
const closeDetailsEl = document.getElementById('close-details');

let viewState = ['loading', 'empty', 'error'].includes(REQUESTED) ? REQUESTED : 'ready';
let orders = ORDERS.map((order) => ({ ...order, items: order.items.map((item) => ({ ...item })) }));
let filter = 'All';
let query = '';
let history = [];
let selectedId = null;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function isLate(order) {
  return order.status !== 'Collected' && order.pickup < TODAY.now;
}

function visibleOrders() {
  const needle = query.trim().toLowerCase();
  return orders.filter((order) => {
    if (filter !== 'All' && order.status !== filter) return false;
    if (!needle) return true;
    return order.customer.toLowerCase().includes(needle) || order.items.some((item) => item.name.toLowerCase().includes(needle));
  });
}

function renderToday() {
  todayEl.textContent = `Today is ${TODAY.label}. It is ${TODAY.now}.`;
}

function renderFilters() {
  const buttons = ['All', ...STATUSES];
  filtersEl.innerHTML = buttons.map((name) => {
    const count = name === 'All' ? orders.length : orders.filter((order) => order.status === name).length;
    return `<button type="button" data-filter="${name}" aria-pressed="${filter === name}">${name} (${count})</button>`;
  }).join('');
}

function renderList() {
  renderToday();
  if (viewState !== 'ready') return;
  renderFilters();
  const rows = visibleOrders();
  undoEl.disabled = history.length === 0;
  summaryEl.textContent = `Showing ${rows.length} of ${orders.length} orders`;
  if (!rows.length) {
    listWrap.innerHTML = '<p class="no-matches">No orders match the current filters.</p>';
    return;
  }
  const body = rows.map((order) => {
    const late = isLate(order);
    const items = order.items.map((item) => `${item.qty} x ${item.name}`).join(', ');
    const action = NEXT_ACTION[order.status];
    return `<tr data-id="${order.id}">
      <td><strong>${escapeHtml(order.customer)}</strong>${late ? ' <span class="badge">Late</span>' : ''}</td>
      <td class="dim">${escapeHtml(order.pickup)}</td>
      <td>${escapeHtml(order.status)}</td>
      <td>${order.paid ? 'Paid' : 'Unpaid'}</td>
      <td class="dim">$${order.total.toFixed(2)}</td>
      <td>${escapeHtml(items)}</td>
      <td>
        ${action ? `<button type="button" data-advance="${order.id}">${action}</button>` : ''}
        <button type="button" data-details="${order.id}">Details</button>
      </td>
    </tr>`;
  }).join('');
  listWrap.innerHTML = `<table class="orders"><thead><tr><th>Customer</th><th>Pickup</th><th>Status</th><th>Payment</th><th>Total</th><th>Items</th><th>Actions</th></tr></thead><tbody>${body}</tbody></table>`;
}

function renderState() {
  ordersView.hidden = true;
  stateEl.hidden = false;
  if (viewState === 'loading') {
    stateEl.innerHTML = '<h2>Loading orders...</h2><p>Please wait.</p>';
  } else if (viewState === 'empty') {
    stateEl.innerHTML = '<h2>No orders today</h2><p>There is nothing to show for this day.</p>';
  } else {
    stateEl.innerHTML = '<h2>Something went wrong</h2><p>We could not load the orders.</p><button type="button" id="try-again">Try again</button>';
    stateEl.querySelector('#try-again').addEventListener('click', () => {
      viewState = 'ready';
      render();
    });
  }
}

function render() {
  if (viewState !== 'ready') {
    renderState();
    return;
  }
  stateEl.hidden = true;
  ordersView.hidden = false;
  renderList();
}

function advance(id) {
  const order = orders.find((item) => item.id === id);
  if (!order || !NEXT_STATUS[order.status]) return;
  history.push(orders.map((item) => ({ ...item })));
  const next = NEXT_STATUS[order.status];
  orders = orders.map((item) => (item.id === id ? { ...item, status: next } : item));
  if (selectedId === id) renderDetails(order);
  renderList();
}

function undo() {
  if (!history.length) return;
  orders = history.pop();
  renderList();
}

function renderDetails(order) {
  const late = isLate(order);
  const items = order.items.map((item) => `<li>${item.qty} x ${escapeHtml(item.name)}</li>`).join('');
  detailsBody.innerHTML = `<h2 id="details-title">${escapeHtml(order.customer)}</h2>
    <p>Order ${escapeHtml(order.id)}</p>
    <p>Pickup: ${escapeHtml(order.pickup)}${late ? ' (Late)' : ''}</p>
    <p>Status: ${escapeHtml(order.status)}</p>
    <p>Payment: ${order.paid ? 'Paid' : 'Unpaid'}</p>
    <p>Total: $${order.total.toFixed(2)}</p>
    <ul>${items}</ul>
    ${order.note ? `<p>Note: ${escapeHtml(order.note)}</p>` : ''}`;
}

function openDetails(id) {
  const order = orders.find((item) => item.id === id);
  if (!order) return;
  selectedId = id;
  renderDetails(order);
  if (!detailsEl.open) detailsEl.showModal();
}

filtersEl.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-filter]');
  if (!button) return;
  filter = button.dataset.filter;
  renderList();
});

searchEl.addEventListener('input', () => {
  query = searchEl.value;
  renderList();
});

undoEl.addEventListener('click', undo);

listWrap.addEventListener('click', (event) => {
  const advanceButton = event.target.closest('button[data-advance]');
  if (advanceButton) {
    advance(advanceButton.dataset.advance);
    return;
  }
  const detailsButton = event.target.closest('button[data-details]');
  if (detailsButton) openDetails(detailsButton.dataset.details);
});

closeDetailsEl.addEventListener('click', () => {
  detailsEl.close();
});

detailsEl.addEventListener('close', () => {
  selectedId = null;
});

window.addEventListener('keydown', (event) => {
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
  const target = event.target;
  const tag = target && target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (target && target.isContentEditable)) return;
  if (detailsEl.open) return;
  event.preventDefault();
  searchEl.focus();
  searchEl.select();
});

render();
