class CartRemoveButton extends HTMLElement {
  constructor() {
    super();

    this.addEventListener('click', (event) => {
      event.preventDefault();
      const cartItems = this.closest('cart-items') || this.closest('cart-drawer-items');
      cartItems.updateQuantity(this.dataset.index, 0, event);
    });
  }
}

customElements.define('cart-remove-button', CartRemoveButton);

class CartItems extends window.StandardEvents.createViewEventElement(HTMLElement) {
  constructor() {
    super();
    this.lineItemStatusElement =
      document.getElementById('shopping-cart-line-item-status') || document.getElementById('CartDrawer-LineItemStatus');

    const debouncedOnChange = debounce((event) => {
      this.onChange(event);
    }, ON_CHANGE_DEBOUNCE_TIMER);

    this.addEventListener('change', debouncedOnChange.bind(this));
  }

  cartUpdateUnsubscriber = undefined;

  static pendingCartDataPromise = null;

  connectedCallback() {
    // The factory base class auto-dispatches cart:view from the
    // `view-event-payload` attribute (Liquid filter output). The drawer
    // sets `view-event-trigger="manual"` to skip auto-dispatch.
    super.connectedCallback();

    this.cartUpdateUnsubscriber = subscribe(PUB_SUB_EVENTS.cartUpdate, (event) => {
      if (event.source === 'cart-items') return;
      return this.onCartUpdate();
    });
  }

  // Fetches the full cart shape (used to resolve the cart:lines-update event
  // promise after /cart/add.js, which only returns the added line — not the
  // post-mutation cart aggregates). De-duplicated across concurrent callers.
  static fetchCartData() {
    if (!CartItems.pendingCartDataPromise) {
      const pendingCartDataPromise = fetch(`${routes.cart_url}.json`)
        .then((response) => response.json())
        .catch(() => null)
        .finally(() => {
          if (CartItems.pendingCartDataPromise === pendingCartDataPromise) CartItems.pendingCartDataPromise = null;
        });

      CartItems.pendingCartDataPromise = pendingCartDataPromise;
    }
    return CartItems.pendingCartDataPromise;
  }

  disconnectedCallback() {
    if (this.cartUpdateUnsubscriber) {
      this.cartUpdateUnsubscriber();
    }
  }

  resetQuantityInput(id) {
    const input = this.querySelector(`#Quantity-${id}`);
    input.value = input.getAttribute('value');
    this.isEnterPressed = false;
  }

  setValidity(event, index, message) {
    event.target.setCustomValidity(message);
    event.target.reportValidity();
    this.resetQuantityInput(index);
    event.target.select();
  }

  validateQuantity(event) {
    const inputValue = parseInt(event.target.value);
    const index = event.target.dataset.index;
    let message = '';

    if (inputValue < event.target.dataset.min) {
      message = window.quickOrderListStrings.min_error.replace('[min]', event.target.dataset.min);
    } else if (inputValue > parseInt(event.target.max)) {
      message = window.quickOrderListStrings.max_error.replace('[max]', event.target.max);
    } else if (inputValue % parseInt(event.target.step) !== 0) {
      message = window.quickOrderListStrings.step_error.replace('[step]', event.target.step);
    }

    if (message) {
      this.setValidity(event, index, message);
    } else {
      event.target.setCustomValidity('');
      event.target.reportValidity();
      this.updateQuantity(
        index,
        inputValue,
        event,
        document.activeElement.getAttribute('name'),
        event.target.dataset.quantityVariantId
      );
    }
  }

  onChange(event) {
    const checkbox = event.target.closest('[data-gift-wrap-remove]');
    if (checkbox) return;
    const parent_ele = event.target.closest('[data-gift-wrap-edit-form]');
    if (parent_ele) return;
    
    this.validateQuantity(event);
  }

  onCartUpdate() {
    if (this.tagName === 'CART-DRAWER-ITEMS') {
      return fetch(`${routes.cart_url}?section_id=cart-drawer`)
        .then((response) => response.text())
        .then((responseText) => {
          const html = new DOMParser().parseFromString(responseText, 'text/html');
          const selectors = ['cart-drawer-items', '.cart-drawer__footer'];
          for (const selector of selectors) {
            const targetElement = document.querySelector(selector);
            const sourceElement = html.querySelector(selector);
            if (targetElement && sourceElement) {
              targetElement.replaceWith(sourceElement);
            }
          }
        })
        .catch((e) => {
          console.error(e);
        });
    } else {
      return fetch(`${routes.cart_url}?section_id=main-cart-items`)
        .then((response) => response.text())
        .then((responseText) => {
          const html = new DOMParser().parseFromString(responseText, 'text/html');
          const sourceQty = html.querySelector('cart-items');
          this.innerHTML = sourceQty.innerHTML;
        })
        .catch((e) => {
          console.error(e);
        });
    }
  }

  getSectionsToRender() {
    return [
      {
        id: 'main-cart-items',
        section: document.getElementById('main-cart-items').dataset.id,
        selector: '.js-contents',
      },
      {
        id: 'cart-icon-bubble',
        section: 'cart-icon-bubble',
        selector: '.shopify-section',
      },
      {
        id: 'cart-live-region-text',
        section: 'cart-live-region-text',
        selector: '.shopify-section',
      },
      {
        id: 'main-cart-footer',
        section: document.getElementById('main-cart-footer').dataset.id,
        selector: '.js-contents',
      },
    ];
  }

  updateQuantity(line, quantity, event, name, variantId) {
if (quantity === 0) {
  fetch(`${routes.cart_url}.js`)
    .then((response) => response.json())
    .then((cart) => {
      const currentItem = cart.items[line - 1];

      const giftWrapId = currentItem?.properties?._gift_wrap_id;

      if (!giftWrapId) return;

      const giftWrapItem = cart.items.find(
        (item) =>
          item.properties?._gift_wrap_service === 'true' &&
          item.properties?._gift_wrap_id === giftWrapId
      );

      if (!giftWrapItem) return;

      // Use the same sections as your normal cart update
      const sections = [
        {
          section: 'cart-drawer',
          selector: '#CartDrawer',
        },
        {
          section: 'cart-icon-bubble',
          selector: '#cart-icon-bubble',
        },
      ];

      return fetch(routes.cart_change_url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          id: giftWrapItem.key,
          quantity: 0,
          sections: sections.map((section) => section.section),
          sections_url: window.location.pathname,
        }),
      });
    })
    .then((response) => {
      if (!response) return;

      return response.json();
    })
    .then((parsedState) => {
      if (!parsedState) return;

      const cartDrawer = document.querySelector('cart-drawer');
      if (cartDrawer) {
        cartDrawer.classList.toggle(
          'is-empty',
          parsedState.item_count === 0
        );
      }
      if (cartDrawer && typeof cartDrawer.renderContents === 'function') {
        cartDrawer.renderContents(parsedState);
      }
      const cartIconBubble = document.querySelector('#cart-icon-bubble');
      if (cartIconBubble && parsedState.sections?.['cart-icon-bubble']) {
        const html = new DOMParser().parseFromString(
          parsedState.sections['cart-icon-bubble'],
          'text/html'
        );
        const newBubble = html.querySelector('#cart-icon-bubble');
        if (newBubble) {
          cartIconBubble.replaceWith(newBubble);
        }
      }
    })
    .catch((error) => {
      console.error('Gift Wrap removal error:', error);
    });
}
    const eventTarget = event.currentTarget instanceof CartRemoveButton ? 'clear' : 'change';
    const cartPerformanceUpdateMarker = CartPerformance.createStartingMarker(`${eventTarget}:user-action`);

    this.enableLoading(line);

    const action = quantity === 0 ? 'remove' : 'update';
    const quantityInput = this.querySelector(`#Quantity-${line}`) || this.querySelector(`#Drawer-quantity-${line}`);
    const lineVariantId = variantId || quantityInput?.dataset.quantityVariantId;
    const lineKey = quantityInput?.dataset.quantityLineKey;
    const linesUpdateDeferred = this.createCartLinesUpdateEvent(action, lineVariantId, quantity, lineKey);

    // Cache sections before the fetch so we read dataset.id while elements still exist in the DOM
    const sectionsToRender = this.getSectionsToRender();

    const body = JSON.stringify({
      line,
      quantity,
      sections: sectionsToRender.map((section) => section.section),
      sections_url: window.location.pathname,
    });

    fetch(`${routes.cart_change_url}`, { ...fetchConfig(), ...{ body } })
      .then((response) => {
        return response.text();
      })
      .then((state) => {
        const parsedState = JSON.parse(state);

        if (parsedState.errors) {
          this.dispatchCartErrorEvent(parsedState.errors, 'INVALID');
          linesUpdateDeferred?.reject(new Error(parsedState.errors));
        } else {
          this.resolveCartLinesUpdate(linesUpdateDeferred, parsedState);
        }

        CartPerformance.measure(`${eventTarget}:paint-updated-sections`, () => {
          const quantityElement =
            document.getElementById(`Quantity-${line}`) || document.getElementById(`Drawer-quantity-${line}`);
          const items = document.querySelectorAll('.cart-item');

          if (parsedState.errors) {
            quantityElement.value = quantityElement.getAttribute('value');
            this.updateLiveRegions(line, parsedState.errors);
            return;
          }

          this.classList.toggle('is-empty', parsedState.item_count === 0);
          const cartDrawerWrapper = document.querySelector('cart-drawer');
          const cartFooter = document.getElementById('main-cart-footer');

          if (cartFooter) cartFooter.classList.toggle('is-empty', parsedState.item_count === 0);
          if (cartDrawerWrapper) cartDrawerWrapper.classList.toggle('is-empty', parsedState.item_count === 0);

          sectionsToRender.forEach((section) => {
            const elementToReplace =
              document.getElementById(section.id).querySelector(section.selector) ||
              document.getElementById(section.id);
            elementToReplace.innerHTML = this.getSectionInnerHTML(
              parsedState.sections[section.section],
              section.selector
            );
          });
          const updatedValue = parsedState.items[line - 1] ? parsedState.items[line - 1].quantity : undefined;
          let message = '';
          if (items.length === parsedState.items.length && updatedValue !== parseInt(quantityElement.value)) {
            if (typeof updatedValue === 'undefined') {
              message = window.cartStrings.error;
            } else {
              message = window.cartStrings.quantityError.replace('[quantity]', updatedValue);
            }
          }
          this.updateLiveRegions(line, message);

          const lineItem =
            document.getElementById(`CartItem-${line}`) || document.getElementById(`CartDrawer-Item-${line}`);
          if (lineItem && lineItem.querySelector(`[name="${name}"]`)) {
            cartDrawerWrapper
              ? trapFocus(cartDrawerWrapper, lineItem.querySelector(`[name="${name}"]`))
              : lineItem.querySelector(`[name="${name}"]`).focus();
          } else if (parsedState.item_count === 0 && cartDrawerWrapper?.querySelector('.drawer__inner-empty')) {
            trapFocus(cartDrawerWrapper.querySelector('.drawer__inner-empty'), cartDrawerWrapper.querySelector('a'));
          } else if (document.querySelector('.cart-item') && cartDrawerWrapper) {
            trapFocus(cartDrawerWrapper, document.querySelector('.cart-item__name'));
          }
        });

        publish(PUB_SUB_EVENTS.cartUpdate, { source: 'cart-items', cartData: parsedState, variantId: variantId });
      })
      .catch((e) => {
        this.querySelectorAll('.loading__spinner').forEach((overlay) => overlay.classList.add('hidden'));
        const errors = document.getElementById('cart-errors') || document.getElementById('CartDrawer-CartErrors');
        if (errors) errors.textContent = window.cartStrings.error;
        this.dispatchCartErrorEvent(window.cartStrings.error, 'SERVICE_UNAVAILABLE');
        linesUpdateDeferred?.reject(e);
      })
      .finally(() => {
        this.disableLoading(line);
        CartPerformance.measureFromMarker(`${eventTarget}:user-action`, cartPerformanceUpdateMarker);
      });
  }

  createCartLinesUpdateEvent(action, variantId, quantity, lineKey) {
    const { CartLinesUpdateEvent } = window.StandardEvents || {};
    if (!CartLinesUpdateEvent || !variantId) return null;
    // No AJAX line key on the row — likely cached HTML rendered before this
    // attribute landed. Skip dispatch rather than emit an event with id: ''.
    if (!lineKey) return null;

    const deferred = CartLinesUpdateEvent.createPromise();
    this.dispatchEvent(
      new CartLinesUpdateEvent({
        action,
        context: 'cart',
        lines: [{ id: lineKey, quantity }],
        promise: deferred.promise,
      })
    );
    return deferred;
  }

  resolveCartLinesUpdate(deferred, parsedState) {
    if (!deferred) return;
    const { CartLinesUpdateEvent } = window.StandardEvents || {};
    if (!CartLinesUpdateEvent) return;

    deferred.resolve({ cart: CartLinesUpdateEvent.createCartFromAjaxResponse(parsedState) });
  }

  dispatchCartErrorEvent(message, code) {
    const { CartErrorEvent } = window.StandardEvents || {};
    if (!CartErrorEvent) return;
    this.dispatchEvent(new CartErrorEvent({ error: message, code }));
  }

  updateLiveRegions(line, message) {
    const lineItemError =
      document.getElementById(`Line-item-error-${line}`) || document.getElementById(`CartDrawer-LineItemError-${line}`);
    if (lineItemError) lineItemError.querySelector('.cart-item__error-text').textContent = message;

    this.lineItemStatusElement.setAttribute('aria-hidden', true);

    const cartStatus =
      document.getElementById('cart-live-region-text') || document.getElementById('CartDrawer-LiveRegionText');
    cartStatus.setAttribute('aria-hidden', false);

    setTimeout(() => {
      cartStatus.setAttribute('aria-hidden', true);
    }, 1000);
  }

  getSectionInnerHTML(html, selector) {
    return new DOMParser().parseFromString(html, 'text/html').querySelector(selector).innerHTML;
  }

  enableLoading(line) {
    const mainCartItems = document.getElementById('main-cart-items') || document.getElementById('CartDrawer-CartItems');
    mainCartItems.classList.add('cart__items--disabled');

    const cartItemElements = this.querySelectorAll(`#CartItem-${line} .loading__spinner`);
    const cartDrawerItemElements = this.querySelectorAll(`#CartDrawer-Item-${line} .loading__spinner`);

    [...cartItemElements, ...cartDrawerItemElements].forEach((overlay) => overlay.classList.remove('hidden'));

    document.activeElement.blur();
    this.lineItemStatusElement.setAttribute('aria-hidden', false);
  }

  disableLoading(line) {
    const mainCartItems = document.getElementById('main-cart-items') || document.getElementById('CartDrawer-CartItems');
    mainCartItems.classList.remove('cart__items--disabled');

    const cartItemElements = this.querySelectorAll(`#CartItem-${line} .loading__spinner`);
    const cartDrawerItemElements = this.querySelectorAll(`#CartDrawer-Item-${line} .loading__spinner`);

    cartItemElements.forEach((overlay) => overlay.classList.add('hidden'));
    cartDrawerItemElements.forEach((overlay) => overlay.classList.add('hidden'));
  }
}

customElements.define('cart-items', CartItems);

if (!customElements.get('cart-note')) {
  customElements.define(
    'cart-note',
    class CartNote extends HTMLElement {
      constructor() {
        super();

        this.addEventListener(
          'input',
          debounce((event) => {
            const newNote = event.target.value;
            const noteDeferred = this.dispatchNoteUpdateEvent(newNote);

            const body = JSON.stringify({ note: newNote });
            fetch(`${routes.cart_update_url}`, { ...fetchConfig(), ...{ body } })
              .then((r) => r.json())
              .then((cart) => {
                if (!cart || cart.errors) {
                  throw Object.assign(new Error(cart?.errors), { code: 'INVALID' });
                }

                if (noteDeferred) {
                  const { CartNoteUpdateEvent } = window.StandardEvents || {};
                  if (CartNoteUpdateEvent) {
                    noteDeferred.resolve({ cart: CartNoteUpdateEvent.createCartFromAjaxResponse(cart) });
                  }
                }
                CartPerformance.measureFromEvent('note-update:user-action', event);
              })
              .catch((e) => {
                noteDeferred?.reject(e);
                const { CartErrorEvent } = window.StandardEvents || {};
                if (CartErrorEvent) {
                  this.dispatchEvent(
                    new CartErrorEvent({
                      error: e.message || 'Note update failed',
                      code: e.code || 'SERVICE_UNAVAILABLE',
                    })
                  );
                }
              });
          }, ON_CHANGE_DEBOUNCE_TIMER)
        );
      }

      dispatchNoteUpdateEvent(newNote) {
        const { CartNoteUpdateEvent } = window.StandardEvents || {};
        if (!CartNoteUpdateEvent) return null;

        const context = this.closest('dialog') || this.closest('cart-drawer') ? 'dialog' : 'cart';
        const deferred = CartNoteUpdateEvent.createPromise();

        this.dispatchEvent(
          new CartNoteUpdateEvent({
            context,
            note: newNote,
            promise: deferred.promise,
          })
        );

        return deferred;
      }
    }
  );
}




document.addEventListener('click', async (event) => {
  const updateButton = event.target.closest('[data-gift-wrap-update]');

  if (!updateButton) return;

  const giftWrapContainer = updateButton.closest('[data-gift-wrap-cart]');

  if (!giftWrapContainer) return;

  const lineKey = updateButton.dataset.giftWrapLineKey;
  const giftWrapVariantId =
    updateButton.dataset.giftWrapLineVariantId;

  if (!lineKey) {
    console.error('Gift Wrap: Missing line key.');
    return;
  }

  if (!giftWrapVariantId) {
    console.error('Gift Wrap: Variant ID is missing.');
    return;
  }

  const recipientField = giftWrapContainer.querySelector(
    '[data-gift-wrap-field="recipient"]'
  );

  const senderField = giftWrapContainer.querySelector(
    '[data-gift-wrap-field="sender"]'
  );

  const messageField = giftWrapContainer.querySelector(
    '[data-gift-wrap-field="message"]'
  );

  if (!recipientField || !senderField || !messageField) {
    console.error('Gift Wrap: Required fields not found.');
    return;
  }

  const recipient = recipientField.value.trim();
  const sender = senderField.value.trim();
  const message = messageField.value.trim();

  const cartDrawer = document.querySelector('cart-drawer');

  if (updateButton.disabled) return;

  updateButton.disabled = true;
  updateButton.classList.add('loading');

  try {
    /*
     * ---------------------------------------------------------
     * 1. Get latest cart
     * ---------------------------------------------------------
     */
    const cartResponse = await fetch(`${routes.cart_url}.js`, {
      headers: {
        Accept: 'application/json',
      },
    });

    if (!cartResponse.ok) {
      throw new Error('Unable to load cart.');
    }

    const cart = await cartResponse.json();

    /*
     * ---------------------------------------------------------
     * 2. Find the main product
     * ---------------------------------------------------------
     */
    const mainProductLine = cart.items.find(
      (item) => item.key === lineKey
    );

    if (!mainProductLine) {
      throw new Error('Product line could not be found.');
    }

    /*
     * ---------------------------------------------------------
     * 3. Get existing Gift Wrap ID from main product
     * ---------------------------------------------------------
     */
    const existingGiftWrapId =
      mainProductLine.properties?._gift_wrap_id || '';

    /*
     * ---------------------------------------------------------
     * 4. Find existing Gift Wrap Service product
     *
     * We use BOTH:
     * - _gift_wrap_service === true
     * - _gift_wrap_id matches
     *
     * This prevents duplicate Gift Wrap products.
     * ---------------------------------------------------------
     */
    let giftWrapServiceLine = null;

    if (existingGiftWrapId) {
      giftWrapServiceLine = cart.items.find(
        (item) =>
          item.properties?._gift_wrap_service === 'true' &&
          item.properties?._gift_wrap_id === existingGiftWrapId
      );
    }

    /*
     * ---------------------------------------------------------
     * 5. Determine Gift Wrap ID
     *
     * Existing ID:
     *   Keep it.
     *
     * No existing ID:
     *   Generate a new one.
     * ---------------------------------------------------------
     */
    const giftWrapId =
      existingGiftWrapId ||
      `GW-${crypto.randomUUID()}`;

    /*
     * ---------------------------------------------------------
     * 6. Update main product properties
     * ---------------------------------------------------------
     */
    const updatedProperties = {
      ...mainProductLine.properties,

      'Gift recipient': recipient,
      'Gift sender': sender,
      'Gift message': message,

      '_gift_wrap_id': giftWrapId,
    };

    const sectionsToRender = cartDrawer
      ? cartDrawer.getSectionsToRender()
      : [];

    /*
     * ---------------------------------------------------------
     * 7. Update main product
     * ---------------------------------------------------------
     */
    const changeResponse = await fetch(
      routes.cart_change_url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          id: mainProductLine.key,
          quantity:mainProductLine.quantity,
          properties: updatedProperties,
          sections: sectionsToRender.map(
            (section) => section.id
          ),
          sections_url: window.location.pathname,
        }),
      }
    );

    const changeData = await changeResponse.json();

    if (!changeResponse.ok || changeData.status) {
      throw new Error(
        changeData.description ||
          'Unable to update gift wrapping.'
      );
    }

    /*
     * ---------------------------------------------------------
     * 8. If Gift Wrap Service already exists
     *
     * Update the existing Gift Wrap product properties.
     * DO NOT add another product.
     * ---------------------------------------------------------
     */
    if (giftWrapServiceLine) {
      const giftWrapProperties = {
        ...giftWrapServiceLine.properties,

        _gift_wrap_service: 'true',
        _gift_wrap_id: giftWrapId
      };

      const serviceUpdateResponse = await fetch(
        routes.cart_change_url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            id: giftWrapServiceLine.key,
            sections: sectionsToRender.map(
              (section) => section.id
            ),
            sections_url: window.location.pathname,
          }),
        }
      );

      const serviceUpdateData =
        await serviceUpdateResponse.json();

      if (
        !serviceUpdateResponse.ok ||
        serviceUpdateData.status
      ) {
        throw new Error(
          serviceUpdateData.description ||
            'Unable to update existing gift wrap service.'
        );
      }

      /*
       * Render updated cart.
       */
      if (
        cartDrawer &&
        serviceUpdateData.sections
      ) {
        cartDrawer.renderContents({
          ...serviceUpdateData,
          id: mainProductLine.product_id,
        });
      } else {
        await refreshCartDrawer();
      }

      console.log(
        'Gift Wrap updated successfully:',
        giftWrapId
      );

      return;
    }

    /*
     * ---------------------------------------------------------
     * 9. No Gift Wrap Service exists
     *
     * Add a NEW Gift Wrap product.
     * ---------------------------------------------------------
     */
    const addResponse = await fetch(
      routes.cart_add_url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          items: [
            {
              id: Number(giftWrapVariantId),
              quantity: 1,

              properties: {
                _gift_wrap_service: 'true',
                _gift_wrap_id: giftWrapId
              },
            },
          ],

          sections: sectionsToRender.map(
            (section) => section.id
          ),

          sections_url: window.location.pathname,
        }),
      }
    );

    const addData = await addResponse.json();

    if (!addResponse.ok || addData.status) {
      throw new Error(
        addData.description ||
          'Unable to add gift wrap service.'
      );
    }

    /*
     * ---------------------------------------------------------
     * 10. Render cart drawer after adding Gift Wrap
     * ---------------------------------------------------------
     */
    if (cartDrawer && addData.sections) {
      cartDrawer.renderContents({
        ...addData,
        id: mainProductLine.product_id,
      });
    } else {
      await refreshCartDrawer();
    }

    console.log(
      'New Gift Wrap added successfully:',
      giftWrapId
    );

  } catch (error) {
    console.error(
      'Gift Wrap Update Error:',
      error
    );

    const errorMessage =
      giftWrapContainer.querySelector(
        '[data-gift-wrap-error]'
      );

    if (errorMessage) {
      errorMessage.textContent =
        error.message ||
        'Unable to update gift wrapping.';

      errorMessage.hidden = false;
    }

  } finally {
    updateButton.disabled = false;
    updateButton.classList.remove('loading');
  }
});


/*
 * ============================================================
 * REMOVE GIFT WRAP
 * ============================================================
 */

document.addEventListener('change', (event) => {
  const checkbox = event.target.closest(
    '[data-gift-wrap-remove]'
  );

  if (!checkbox) return;

  event.stopPropagation();

  const giftWrapContainer =
    checkbox.closest('[data-gift-wrap-cart]');

  if (!giftWrapContainer) return;

  const editForm =
    giftWrapContainer.querySelector(
      '[data-gift-wrap-edit-form]'
    );

  const editButton =
    giftWrapContainer.querySelector(
      '[data-gift-wrap-edit]'
    );

  /*
   * Checked:
   *
   * Do not add Gift Wrap here.
   * User needs to fill details and click Update.
   */
  if (checkbox.checked) {
    return;
  }

  /*
   * Unchecked:
   *
   * Remove Gift Wrap from the main product.
   */
  const lineKey =
    checkbox.dataset.giftWrapLineKey;

  const giftWrapId =
    checkbox.dataset.giftWrapId;

  if (!lineKey || !giftWrapId) {
    console.error(
      'Gift Wrap: Missing line key or gift wrap ID.'
    );

    checkbox.checked = true;

    return;
  }

  removeGiftWrap(
    lineKey,
    giftWrapId,
    giftWrapContainer,
    checkbox
  );
});


/*
 * ============================================================
 * REMOVE GIFT WRAP FUNCTION
 * ============================================================
 */

async function removeGiftWrap(
  lineKey,
  giftWrapId,
  giftWrapContainer,
  checkbox
) {
  if (checkbox.disabled) return;

  const cartDrawer =
    document.querySelector('cart-drawer');

  checkbox.disabled = true;

  try {
    /*
     * ---------------------------------------------------------
     * 1. Get latest cart
     * ---------------------------------------------------------
     */
    const cartResponse = await fetch(
      `${routes.cart_url}.js`,
      {
        headers: {
          Accept: 'application/json',
        },
      }
    );

    if (!cartResponse.ok) {
      throw new Error(
        'Unable to load cart.'
      );
    }

    const cart =
      await cartResponse.json();

    /*
     * ---------------------------------------------------------
     * 2. Find main product
     * ---------------------------------------------------------
     */
    const mainProductLine =
      cart.items.find(
        (item) =>
          item.key === lineKey &&
          item.properties?._gift_wrap_id ===
            giftWrapId
      );

    if (!mainProductLine) {
      throw new Error(
        'Gift wrapped product could not be found.'
      );
    }

    /*
     * ---------------------------------------------------------
     * 3. Remove Gift Wrap properties
     *
     * Keep unrelated properties.
     * ---------------------------------------------------------
     */
    const updatedProperties = {
      ...mainProductLine.properties,

      'Gift recipient': '',
      'Gift sender': '',
      'Gift message': '',

      '_gift_wrap_id': '',
    };

    /*
     * ---------------------------------------------------------
     * 4. Update main product
     * ---------------------------------------------------------
     */
    const sectionsToRender = cartDrawer
      ? cartDrawer.getSectionsToRender()
      : [];

    const propertiesResponse =
      await fetch(
        routes.cart_change_url,
        {
          method: 'POST',
          headers: {
            'Content-Type':
              'application/json',

            Accept:
              'application/json',
          },

          body: JSON.stringify({
            id: mainProductLine.key,
            quantity:mainProductLine.quantity,
            properties:
              updatedProperties,
            sections:
              sectionsToRender.map(
                (section) =>
                  section.id
              ),

            sections_url:
              window.location.pathname,
          }),
        }
      );
    
    const propertiesData =
      await propertiesResponse.json();

    if (
      !propertiesResponse.ok ||
      propertiesData.status
    ) {
      throw new Error(
        propertiesData.description ||
          'Unable to remove gift wrap information.'
      );
    }

    /*
     * ---------------------------------------------------------
     * 5. Get latest cart again
     * ---------------------------------------------------------
     */
    const updatedCartResponse =
      await fetch(
        `${routes.cart_url}.js`,
        {
          headers: {
            Accept:
              'application/json',
          },
        }
      );

    if (!updatedCartResponse.ok) {
      throw new Error(
        'Unable to refresh cart.'
      );
    }

    const updatedCart =
      await updatedCartResponse.json();

    /*
     * ---------------------------------------------------------
     * 6. Find Gift Wrap Service product
     * ---------------------------------------------------------
     */
    const giftWrapServiceLine =
      updatedCart.items.find(
        (item) =>
          item.properties?._gift_wrap_service ===
            'true' &&
          item.properties?._gift_wrap_id ===
            giftWrapId
      );

    /*
     * ---------------------------------------------------------
     * 7. Remove Gift Wrap Service product
     * ---------------------------------------------------------
     */
    if (giftWrapServiceLine) {
      const serviceResponse =
        await fetch(
          routes.cart_change_url,
          {
            method: 'POST',

            headers: {
              'Content-Type':
                'application/json',

              Accept:
                'application/json',
            },

            body: JSON.stringify({
              id:
                giftWrapServiceLine.key,

              quantity: 0,

              sections:
                sectionsToRender.map(
                  (section) =>
                    section.id
                ),

              sections_url:
                window.location.pathname,
            }),
          }
        );

      const serviceData =
        await serviceResponse.json();

      if (
        !serviceResponse.ok ||
        serviceData.status
      ) {
        throw new Error(
          serviceData.description ||
            'Unable to remove gift wrap service.'
        );
      }

      /*
       * Render updated drawer.
       */
      if (
        cartDrawer &&
        serviceData.sections
      ) {
        cartDrawer.renderContents(
          serviceData
        );
      } else {
        await refreshCartDrawer();
      }

    } else {
      /*
       * No service product found.
       * Main product properties were already updated.
       */
      await refreshCartDrawer();
    }

    /*
     * Checkbox stays unchecked.
     */
    checkbox.checked = false;

  } catch (error) {
    console.error(
      'Gift Wrap Remove Error:',
      error
    );

    checkbox.checked = true;

    const errorMessage =
      giftWrapContainer.querySelector(
        '[data-gift-wrap-error]'
      );

    if (errorMessage) {
      errorMessage.textContent =
        error.message ||
        'Unable to remove gift wrap.';

      errorMessage.hidden = false;
    }

  } finally {
    checkbox.disabled = false;
  }
}


/*
 * ============================================================
 * REFRESH CART DRAWER
 * ============================================================
 */

async function refreshCartDrawer() {
  const cartDrawer =
    document.querySelector(
      'cart-drawer'
    );

  if (!cartDrawer) return;
  const sectionsToRender =
  cartDrawer.getSectionsToRender();
  const response =
    await fetch(
      `${routes.cart_url}?sections=${sectionsToRender
        .map(
          (section) =>
            section.id
        )
        .join(',')}&sections_url=${encodeURIComponent(
        window.location.pathname
      )}`,
      {
        headers: {
          Accept:
            'application/json',
        },
      }
    );
  if (!response.ok) {
    throw new Error(
      'Unable to refresh cart drawer.'
    );
  }
  const data =
    await response.json();

  if (data.sections) {
    cartDrawer.renderContents(
      data
    );
  }
}

document.addEventListener('change', (event) => {
  const checkbox = event.target.closest('[data-gift-wrap-remove]');
  if (!checkbox) return;
  event.stopPropagation();
  const giftWrapContainer = checkbox.closest('[data-gift-wrap-cart]');
  if (!giftWrapContainer) return;
  const editForm = giftWrapContainer.querySelector(
    '[data-gift-wrap-edit-form]'
  );
  const editButton = giftWrapContainer.querySelector(
    '[data-gift-wrap-edit]'
  );
  /*
   * Checked:
   * Do NOT add gift wrap service here.
   * User must fill the gift details and click Update.
   */
  if (checkbox.checked) {
    return;
  }

  /*
   * Unchecked:
   * Remove gift wrap from the existing item.
   * No service product is added here.
   */

  const lineKey = checkbox.dataset.giftWrapLineKey;
  const giftWrapId = checkbox.dataset.giftWrapId;

  if (!lineKey || !giftWrapId) {
    console.error('Gift Wrap: Missing line key or gift wrap ID.');
    checkbox.checked = true;
    return;
  }

  /*
   * Trigger the existing remove logic.
   */
  removeGiftWrap(lineKey, giftWrapId, giftWrapContainer, checkbox);
});

async function removeGiftWrap(
  lineKey,
  giftWrapId,
  giftWrapContainer,
  checkbox
) {
  if (checkbox.disabled) return;

  const cartDrawer = document.querySelector('cart-drawer');

  checkbox.disabled = true;

  try {
    const cartResponse = await fetch(`${routes.cart_url}.js`, {
      headers: {
        Accept: 'application/json',
      },
    });

    if (!cartResponse.ok) {
      throw new Error('Unable to load cart.');
    }

    const cart = await cartResponse.json();

    const mainProductLine = cart.items.find(
      (item) =>
        item.key === lineKey &&
        item.properties?._gift_wrap_id === giftWrapId
    );
    if (!mainProductLine) {
      throw new Error('Gift wrapped product could not be found.');
    }

    /*
     * Keep all unrelated properties.
     * Remove only Gift Wrap properties.
     */
const updatedProperties = {
  ...mainProductLine.properties,

  'Gift recipient': '',
  'Gift sender': '',
  'Gift message': '',
  '_gift_wrap_id': '',
};

    /*
     * 1. Remove Gift Wrap properties
     */
    const propertiesResponse = await fetch(
      routes.cart_change_url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          id: mainProductLine.key,
          quantity:mainProductLine.quantity,
          properties: updatedProperties,
        }),
      }
    );

    const propertiesData = await propertiesResponse.json();

    if (!propertiesResponse.ok || propertiesData.status) {
      throw new Error(
        propertiesData.description ||
          'Unable to remove gift wrap information.'
      );
    }

    /*
     * 2. Find Gift Wrap Service line AFTER property update
     */
    const updatedCartResponse = await fetch(
      `${routes.cart_url}.js`,
      {
        headers: {
          Accept: 'application/json',
        },
      }
    );

    const updatedCart = await updatedCartResponse.json();

    const giftWrapServiceLine = updatedCart.items.find(
      (item) =>
        item.properties?._gift_wrap_service === 'true' &&
        item.properties?._gift_wrap_id === giftWrapId
    );

    /*
     * 3. Remove Gift Wrap Service product
     */
    if (giftWrapServiceLine) {
      const sectionsToRender = cartDrawer
        ? cartDrawer.getSectionsToRender()
        : [];

      const serviceResponse = await fetch(
        routes.cart_change_url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            id: giftWrapServiceLine.key,
            quantity: 0,
            sections: sectionsToRender.map(
              (section) => section.id
            ),
            sections_url: window.location.pathname,
          }),
        }
      );

      const serviceData = await serviceResponse.json();

      if (!serviceResponse.ok || serviceData.status) {
        throw new Error(
          serviceData.description ||
            'Unable to remove gift wrap service.'
        );
      }

      if (cartDrawer && serviceData.sections) {
        cartDrawer.renderContents(serviceData);
      }
    } else {
      /*
       * No service line.
       * Refresh drawer because properties changed.
       */
      refreshCartDrawer();
    }

    /*
     * Checkbox stays visible and unchecked.
     */
    checkbox.checked = false;
  } catch (error) {
    console.error('Gift Wrap Remove Error:', error);

    checkbox.checked = true;

    const errorMessage = giftWrapContainer.querySelector(
      '[data-gift-wrap-error]'
    );

    if (errorMessage) {
      errorMessage.textContent = error.message;
      errorMessage.hidden = false;
    }
  } finally {
    checkbox.disabled = false;
  }
}


async function refreshCartDrawer() {
  const cartDrawer = document.querySelector('cart-drawer');

  if (!cartDrawer) return;

  const sectionsToRender = cartDrawer.getSectionsToRender();

  const response = await fetch(
    `${routes.cart_url}?sections=${sectionsToRender
      .map((section) => section.id)
      .join(',')}&sections_url=${encodeURIComponent(
      window.location.pathname
    )}`,
    {
      headers: {
        Accept: 'application/json',
      },
    }
  );

  const data = await response.json();

  if (data.sections) {
    cartDrawer.renderContents(data);
  }
}