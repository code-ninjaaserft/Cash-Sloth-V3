import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByRole('button', { name: 'Kaffee hinzufügen', exact: false }),
  ).toBeVisible();
});
test('repeated product taps and quantity controls preserve every input', async ({
  page,
}) => {
  await page.evaluate(() => {
    window.mercuriusTest.delay = 50;
    const tile = document.querySelector<HTMLButtonElement>('.tile')!;
    for (let i = 0; i < 10; i++) tile.click();
  });
  await expect(page.locator('.badge').first()).toHaveText('10');
  await page.getByRole('button', { name: /Warenkorb öffnen/ }).tap();
  await expect(page.getByLabel('Kaffee Anzahl', { exact: true })).toHaveText(
    '10',
  );
  await page.getByRole('button', { name: 'Kaffee erhöhen' }).tap();
  await expect(page.getByLabel('Kaffee Anzahl', { exact: true })).toHaveText(
    '11',
  );
  await page.getByRole('button', { name: 'Kaffee verringern' }).tap();
  await expect(page.getByLabel('Kaffee Anzahl', { exact: true })).toHaveText(
    '10',
  );
  await page.getByRole('button', { name: 'Kaffee entfernen' }).tap();
  await expect(
    page.getByRole('button', { name: 'Bar bezahlen', exact: false }),
  ).toBeDisabled();
});
test('cash checkout rejects underpayment and reports committed change', async ({
  page,
}) => {
  await page
    .getByRole('button', { name: 'Kaffee hinzufügen', exact: false })
    .tap();
  await page.getByRole('button', { name: 'Bar bezahlen', exact: false }).tap();
  const dialog = page.getByRole('dialog', {
    name: 'Bar bezahlen',
    exact: true,
  });
  await dialog.getByRole('textbox').fill('3.49');
  await expect(
    dialog.getByRole('button', {
      name: 'Bargeld erhalten · Verkauf buchen',
      exact: true,
    }),
  ).toBeDisabled();
  await dialog.getByRole('textbox').fill('5');
  await expect(dialog.getByText('CHF 1.50')).toBeVisible();
  await dialog
    .getByRole('button', {
      name: 'Bargeld erhalten · Verkauf buchen',
      exact: true,
    })
    .tap();
  await expect(
    page.getByRole('dialog', { name: 'Verkauf gespeichert', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('CHF 1.50')).toBeVisible();
  await page
    .getByRole('button', { name: 'Nächster Verkauf', exact: false })
    .tap();
  await expect(
    page.getByRole('button', { name: 'Bar bezahlen', exact: false }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Verkäufe', exact: true }).tap();
  await expect(page.locator('.sale-row')).toHaveCount(1);
});
test('failure preserves cash assertion and allows deliberate recovery', async ({
  page,
}) => {
  await page
    .getByRole('button', { name: 'Kaffee hinzufügen', exact: false })
    .tap();
  await page.getByRole('button', { name: 'Bar bezahlen', exact: false }).tap();
  await page.evaluate(() => {
    window.mercuriusTest.failure = 'rollback';
  });
  await page
    .getByRole('button', {
      name: 'Bargeld erhalten · Verkauf buchen',
      exact: true,
    })
    .tap();
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('button', { name: 'Gespeicherten Status prüfen' }),
  ).toBeVisible();
  await dialog
    .getByRole('button', { name: 'Gespeicherten Status prüfen' })
    .tap();
  await expect(
    page.getByRole('dialog', { name: 'Bargeld bestätigt', exact: true }),
  ).toBeVisible();
  await page.evaluate(() => {
    window.mercuriusTest.failure = null;
  });
  await page.getByRole('button', { name: 'Diesen Verkauf abschliessen' }).tap();
  await expect(
    page.getByRole('dialog', { name: 'Verkauf gespeichert', exact: true }),
  ).toBeVisible();
});
test('lost commit reply recovers receipt without a second sale', async ({
  page,
}) => {
  await page
    .getByRole('button', { name: 'Kaffee hinzufügen', exact: false })
    .tap();
  await page.getByRole('button', { name: 'Bar bezahlen', exact: false }).tap();
  await page.evaluate(() => {
    window.mercuriusTest.failure = 'lost-reply';
  });
  await page
    .getByRole('button', {
      name: 'Bargeld erhalten · Verkauf buchen',
      exact: true,
    })
    .tap();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Gespeicherten Status prüfen' })
    .tap();
  await expect(
    page.getByRole('dialog', { name: 'Verkauf gespeichert', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Nächster Verkauf', exact: false })
    .tap();
  await page.getByRole('button', { name: 'Verkäufe', exact: true }).tap();
  await expect(page.locator('.sale-row')).toHaveCount(1);
});
test('catalog edits, color and deactivation retain six editable slots', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Produkte', exact: true }).tap();
  await page.locator('.product-edit').first().tap();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name', { exact: true }).fill('Espresso');
  await dialog.getByLabel('Preis in CHF').fill('4.03');
  await dialog.getByLabel('Farbe').selectOption('gold');
  await dialog.getByRole('button', { name: 'Produkt speichern' }).tap();
  await expect(page.locator('.product-edit')).toHaveCount(6);
  await page.getByRole('button', { name: 'Verkaufen', exact: true }).tap();
  await page
    .getByRole('button', { name: 'Espresso hinzufügen', exact: false })
    .tap();
  await page.getByRole('button', { name: 'Bar bezahlen', exact: false }).tap();
  await expect(
    page.getByRole('dialog').getByText('CHF 4.05', { exact: true }),
  ).toBeVisible();
});
for (const viewport of [
  { width: 320, height: 568 },
  { width: 412, height: 915 },
  { width: 915, height: 412 },
]) {
  test(`layout stays within ${viewport.width}×${viewport.height} at large text`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '24px';
    });
    await page.getByRole('button', { name: 'Produkte', exact: true }).tap();
    await page.locator('.product-edit').first().tap();
    await page
      .getByLabel('Name', { exact: true })
      .fill(
        'Sehr langes Produkt mit ausgesprochen ausführlichem Namen '.repeat(3),
      );
    await page.getByRole('button', { name: 'Produkt speichern' }).tap();
    await page.getByRole('button', { name: 'Verkaufen', exact: true }).tap();
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      )
      .toBe(true);
    const checkout = page.getByRole('button', {
      name: 'Bar bezahlen',
      exact: false,
    });
    await expect(checkout).toBeInViewport();
    await page.locator('.tile').first().tap();
    await checkout.tap();
    await page.getByRole('dialog').getByRole('textbox').focus();
    await page.setViewportSize({ width: viewport.width, height: 300 });
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      )
      .toBe(true);
    await expect(
      page.getByRole('button', {
        name: 'Bargeld erhalten · Verkauf buchen',
        exact: true,
      }),
    ).toBeVisible();
  });
}
test('clear cart requires deliberate confirmation and buttons are accessible touch targets', async ({
  page,
}) => {
  await page
    .getByRole('button', { name: 'Kaffee hinzufügen', exact: false })
    .tap();
  await page.getByRole('button', { name: /Warenkorb öffnen/ }).tap();
  await page.getByRole('button', { name: 'Leeren', exact: true }).tap();
  await expect(
    page.getByRole('dialog', { name: 'Warenkorb leeren?' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Schliessen' }).tap();
  await expect(page.getByLabel('Kaffee Anzahl', { exact: true })).toHaveText(
    '1',
  );
  const tile = await page.locator('.tile').first().boundingBox();
  expect(tile!.height).toBeGreaterThanOrEqual(48);
  expect(tile!.width).toBeGreaterThanOrEqual(48);
  await page.getByRole('button', { name: 'Leeren', exact: true }).tap();
  await page.getByRole('button', { name: 'Ja, Warenkorb leeren' }).tap();
  await expect(
    page.getByRole('button', { name: 'Bar bezahlen', exact: false }),
  ).toBeDisabled();
});
