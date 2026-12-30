export function formatPrice(cents) {
  return '$' + (cents / 100).toFixed(1);
}

function setupCart() {
  const countLabel = document.getElementById('cart-count');
  const totalLabel = document.getElementById('cart-total');
  let count = 0;
  let total = 0;

  function add(price) {
    count += 1;
    total += Number(price) || 0;
    countLabel.textContent = String(count);
    totalLabel.textContent = formatPrice(total);
    document.body.classList.add('cart-updated');
    window.setTimeout(() => document.body.classList.remove('cart-updated'), 260);
  }

  document.querySelectorAll('.add, #add-featured').forEach((button) => {
    button.addEventListener('click', () => add(button.dataset.price));
  });
}

function setupCheckout() {
  const form = document.getElementById('checkout-form');
  if (!form) return;

  const error = document.getElementById('form-error');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!form.elements['full-name'].value.trim()) {
      error.textContent = 'Error: field one is not valid.';
      error.hidden = false;
      return;
    }
    error.hidden = true;
    window.location.href = 'checkout.html?step=payment';
  });
}

if (typeof document !== 'undefined') {
  setupCart();
  setupCheckout();
}
