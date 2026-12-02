import { expect, test, type Page } from '@playwright/test';

async function ready(page: Page, scenario = '') {
  await page.goto(`/${scenario}`);
  await expect(page.locator('.tile').first()).toBeVisible();
}
async function addCoffee(page: Page) {
  await page
    .getByRole('button', { name: 'Kaffee hinzufügen', exact: false })
    .tap();
}
async function expand(page: Page) {
  await page.getByRole('button', { name: /Warenkorb öffnen/ }).tap();
  await expect(
    page.getByRole('dialog', { name: 'Warenkorb', exact: true }),
  ).toBeVisible();
}
async function noOverflow(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.documentElement.scrollHeight <= innerHeight + 1,
      ),
    )
    .toBe(true);
}

test('collapsed cart keeps selection, badges, quantity and exact total synchronized', async ({
  page,
}) => {
  await ready(page);
  await addCoffee(page);
  await addCoffee(page);
  await expect(
    page.getByRole('button', { name: 'Warenkorb öffnen, 2 Artikel, CHF 7.00' }),
  ).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByLabel('2 im Warenkorb', { exact: true })).toHaveText('2');
  await expect(page.locator('.cart-panel')).toHaveCount(0);
  await expand(page);
  await page.getByRole('button', { name: 'Kaffee erhöhen' }).tap();
  await expect(page.getByLabel('Kaffee Anzahl', { exact: true })).toHaveText(
    '3',
  );
  await expect(page.locator('.cart-checkout .total-row')).toContainText(
    'CHF 10.50',
  );
  await page.getByRole('button', { name: 'Warenkorb einklappen' }).tap();
  await expect(
    page.getByRole('button', {
      name: 'Warenkorb öffnen, 3 Artikel, CHF 10.50',
    }),
  ).toBeVisible();
  await expect(page.getByLabel('3 im Warenkorb', { exact: true })).toHaveText('3');
  await noOverflow(page);
});

test('cart sheet traps focus, locks background scrolling and restores keyboard focus', async ({
  page,
}) => {
  await ready(page);
  await addCoffee(page);
  const opener = page.getByRole('button', { name: /Warenkorb öffnen/ });
  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Warenkorb', exact: true });
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    expect(
      await page.evaluate(
        () => document.activeElement?.closest('dialog') !== null,
      ),
    ).toBe(true);
  }
  const before = await page
    .locator('.catalog-scroll')
    .evaluate((element) => element.scrollTop);
  await page.mouse.move(30, 40);
  await page.mouse.wheel(0, 400);
  expect(
    await page
      .locator('.catalog-scroll')
      .evaluate((element) => element.scrollTop),
  ).toBe(before);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('landscape uses a real split view with independently scrolling products and cart', async ({
  page,
}) => {
  await page.setViewportSize({ width: 974, height: 448 });
  await ready(page, '?scenario=many-lines');
  await expect(page.locator('.selling > .cart-panel')).toBeVisible();
  const catalog = page.locator('.catalog-scroll'),
    cart = page.getByLabel('Warenkorbpositionen scrollen');
  await expect
    .poll(() => catalog.evaluate((el) => el.scrollHeight > el.clientHeight))
    .toBe(true);
  await expect
    .poll(() => cart.evaluate((el) => el.scrollHeight > el.clientHeight))
    .toBe(true);
  const productBox = await page.locator('.catalog-panel').boundingBox(),
    cartBox = await page.locator('.cart-panel').boundingBox();
  expect(cartBox!.x).toBeGreaterThanOrEqual(productBox!.x + productBox!.width);
  expect(cartBox!.width).toBeGreaterThan(280);
  const checkout = page.getByRole('button', {
    name: 'Bar bezahlen',
    exact: false,
  });
  const before = await checkout.boundingBox();
  await cart.evaluate((el) => {
    el.scrollTop = 300;
  });
  await expect
    .poll(() => cart.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  expect(await catalog.evaluate((el) => el.scrollTop)).toBe(0);
  await catalog.evaluate((el) => {
    el.scrollTop = 200;
  });
  expect(await cart.evaluate((el) => el.scrollTop)).toBe(300);
  expect((await checkout.boundingBox())!.y).toBe(before!.y);
  await expect(checkout).toBeInViewport();
  await noOverflow(page);
});

test('rotating an expanded cart and an in-progress cash dialog preserves state and received amount', async ({
  page,
}) => {
  await ready(page);
  await addCoffee(page);
  await addCoffee(page);
  await expand(page);
  await page.setViewportSize({ width: 974, height: 448 });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByLabel('Kaffee Anzahl', { exact: true })).toHaveText(
    '2',
  );
  await page.setViewportSize({ width: 412, height: 915 });
  await expect(
    page.getByRole('dialog', { name: 'Warenkorb', exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('Kaffee Anzahl', { exact: true })).toHaveText(
    '2',
  );
  await page.getByRole('button', { name: 'Bar bezahlen', exact: false }).tap();
  const checkout = page.getByRole('dialog', {
    name: 'Bar bezahlen',
    exact: true,
  });
  await checkout.getByRole('textbox').fill('10.00');
  await page.setViewportSize({ width: 974, height: 448 });
  await expect(checkout.getByRole('textbox')).toHaveValue('10.00');
  await expect(checkout.getByText('CHF 3.00', { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 412, height: 915 });
  await expect(checkout.getByRole('textbox')).toHaveValue('10.00');
  await checkout
    .getByRole('button', { name: 'Kein Bargeld erhalten · Abbrechen' })
    .tap();
  await expect(
    page.getByRole('button', { name: 'Warenkorb öffnen, 2 Artikel, CHF 7.00' }),
  ).toBeVisible();
});

test('reduced motion keeps opening and closing available without animation', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(page);
  await expand(page);
  expect(
    await page
      .getByRole('dialog')
      .evaluate((el) => getComputedStyle(el).animationName),
  ).toBe('none');
  await page.getByRole('button', { name: 'Warenkorb einklappen' }).tap();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('draft storage failure is recoverable inside the expanded cart without false success', async ({
  page,
}) => {
  await ready(page);
  await addCoffee(page);
  await expand(page);
  await page.evaluate(() => {
    window.mercuriusTest.failure = 'draft';
  });
  await page.getByRole('button', { name: 'Kaffee erhöhen' }).tap();
  const dialog = page.getByRole('dialog', { name: 'Warenkorb', exact: true });
  await expect(dialog.getByRole('alert')).toContainText('ungewiss');
  await expect(
    dialog.getByRole('button', { name: 'Gespeicherten Status prüfen' }),
  ).toBeVisible();
  await page.evaluate(() => {
    window.mercuriusTest.failure = null;
  });
  await dialog
    .getByRole('button', { name: 'Gespeicherten Status prüfen' })
    .tap();
  await expect(page.getByLabel('Kaffee Anzahl', { exact: true })).toHaveText(
    '1',
  );
  await expect(
    dialog.getByRole('button', { name: 'Bar bezahlen', exact: false }),
  ).toBeEnabled();
  await expect(
    page.getByRole('dialog', { name: 'Verkauf gespeichert', exact: true }),
  ).toHaveCount(0);
});

test('cash dialog explains underpayment and invalid input while keeping confirmation reachable', async ({
  page,
}) => {
  await ready(page);
  await addCoffee(page);
  await page.getByRole('button', { name: 'Bar bezahlen', exact: false }).tap();
  const dialog = page.getByRole('dialog');
  const amount = dialog.getByRole('textbox');
  await amount.fill('3.49');
  await expect(dialog.getByRole('status')).toContainText('Es fehlen CHF 0.01');
  await expect(amount).toHaveAttribute('aria-invalid', 'true');
  await amount.fill('1e2');
  await expect(dialog.getByRole('status')).toContainText('Gültigen CHF-Betrag');
  await amount.fill('5');
  await expect(dialog.getByText('CHF 1.50', { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 412, height: 340 });
  await expect(
    dialog.getByRole('button', { name: 'Bargeld erhalten · Verkauf buchen' }),
  ).toBeInViewport();
});

for (const viewport of [
  { width: 320, height: 568 },
  { width: 448, height: 998 },
  { width: 672, height: 360 },
  { width: 974, height: 448 },
]) {
  test(`small view, long names, large text and safe insets at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await ready(page);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '24px';
      document.documentElement.style.setProperty(
        '--safe-area-inset-left',
        '16px',
      );
      document.documentElement.style.setProperty(
        '--safe-area-inset-right',
        '16px',
      );
      document.documentElement.style.setProperty(
        '--safe-area-inset-bottom',
        '24px',
      );
    });
    await page.getByRole('button', { name: 'Produkte', exact: true }).tap();
    await page.locator('.product-edit').first().tap();
    await page
      .getByLabel('Name', { exact: true })
      .fill(
        'Ein sehr ausführlicher Produktname für das Schweizer Sortiment '.repeat(
          3,
        ),
      );
    await page.getByRole('button', { name: 'Produkt speichern' }).tap();
    await page.getByRole('button', { name: 'Verkaufen', exact: true }).tap();
    await page.locator('.tile').first().tap();
    await noOverflow(page);
    await expect(
      page.getByRole('button', { name: 'Bar bezahlen', exact: false }),
    ).toBeInViewport();
    const badge = page.locator('.badge').first();
    await expect(badge).toHaveText('1');
    await expand(page);
    await expect(
      page
        .getByRole('dialog')
        .getByRole('button', { name: 'Bar bezahlen', exact: false }),
    ).toBeInViewport();
  });
}

test('portrait and landscape screenshots record the representative phone layout', async ({
  page,
}) => {
  await page.setViewportSize({ width: 448, height: 974 });
  await ready(page);
  await addCoffee(page);
  await addCoffee(page);
  await page
    .getByRole('button', { name: 'Gipfeli hinzufügen', exact: false })
    .tap();
  await expect(
    page.getByRole('button', { name: 'Warenkorb öffnen, 3 Artikel, CHF 9.20' }),
  ).toBeVisible();
  await page.screenshot({
    path: 'docs/assets/mercurius-0.2-portrait.png',
    animations: 'disabled',
  });
  await expand(page);
  await page.screenshot({
    path: 'docs/assets/mercurius-0.2-cart.png',
    animations: 'disabled',
  });
  await page.setViewportSize({ width: 974, height: 448 });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.selling > .cart-panel')).toBeVisible();
  await page.screenshot({
    path: 'docs/assets/mercurius-0.2-landscape.png',
    animations: 'disabled',
  });
});
