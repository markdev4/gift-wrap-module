class GiftWrap {
  constructor(container) {
    this.container = container;

    this.toggle = container.querySelector('[data-gift-wrap-toggle]');
    this.content = container.querySelector('[data-gift-wrap-content]');
    this.idInput = container.querySelector('[data-gift-wrap-id]');

    this.fields = container.querySelectorAll('[data-gift-wrap-field]');

    this.variantId = container.dataset.giftWrapVariantId;

    if (!this.toggle || !this.content || !this.variantId) return;

    this.init();
  }

  init() {
    this.toggle.addEventListener('change', () => {
      this.handleToggle();
    });

    this.fields.forEach((field) => {
      field.addEventListener('input', () => {
        this.updateCounter(field);
      });

      this.updateCounter(field);
    });
  }

  handleToggle() {
    const isEnabled = this.toggle.checked;

    this.content.classList.toggle('hidden', !isEnabled);

    this.toggle.setAttribute(
      'aria-expanded',
      String(isEnabled)
    );

    this.content.setAttribute(
      'aria-hidden',
      String(!isEnabled)
    );

    if (isEnabled) {
      this.setGiftWrapId();
    } else {
      this.clearGiftWrapId();
      this.clearFields();
    }
  }

  setGiftWrapId() {
    if (!this.idInput) return;

    if (!this.idInput.value) {
      this.idInput.value = this.generateId();
    }
  }

  clearGiftWrapId() {
    if (!this.idInput) return;

    this.idInput.value = '';
  }

  clearFields() {
    this.fields.forEach((field) => {
      field.value = '';
      this.updateCounter(field);
    });
  }

  generateId() {
    if (window.crypto?.randomUUID) {
      return `GW-${window.crypto.randomUUID()}`;
    }

    return `GW-${Date.now()}-${Math.random()
      .toString(36)
      .substring(2, 10)}`;
  }

  updateCounter(field) {
    const fieldType = field.dataset.giftWrapField;

    const counter = this.container.querySelector(
      `[data-gift-wrap-count="${fieldType}"]`
    );

    if (!counter) return;

    counter.textContent = field.value.length;
  }

  isEnabled() {
    return this.toggle.checked;
  }

  getVariantId() {
    return this.variantId;
  }

  getGiftWrapId() {
    return this.idInput?.value || '';
  }

  getProperties() {
    if (!this.isEnabled()) {
      return {};
    }

    const properties = {};

    this.fields.forEach((field) => {
      const value = field.value.trim();

      if (!value) return;

      const propertyName = {
        recipient: 'Gift recipient',
        sender: 'Gift sender',
        message: 'Gift message',
      }[field.dataset.giftWrapField];

      if (propertyName) {
        properties[propertyName] = value;
      }
    });

    const giftWrapId = this.getGiftWrapId();

    if (giftWrapId) {
      properties['_gift_wrap_id'] = giftWrapId;
    }

    return properties;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document
    .querySelectorAll('[data-gift-wrap]')
    .forEach((container) => {
      const giftWrap = new GiftWrap(container);

      container.giftWrap = giftWrap;
    });
 document.addEventListener('click', function (event) {
  const button = event.target.closest(
    'product-component .product-form__buttons button[type="submit"]'
  );
  if (!button) return;
  const form = button.closest('form');
  if (!form) return;
  const giftWrapInput = form.querySelector('input[data-gift-wrap-id]');
  if (!giftWrapInput) return;
  const uniqueId ='gift-wrap-' + Date.now() +'-' + Math.random().toString(36).substring(2, 9);
  giftWrapInput.value = uniqueId;
  giftWrapInput.dispatchEvent(new Event('input', { bubbles: true }));
  giftWrapInput.dispatchEvent(new Event('change', { bubbles: true }));
});
});