import { test, expect } from '@playwright/test';

test('unified glass surfaces preserve opaque privacy panels and legible actions', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const fixture = document.createElement('section');
    fixture.id = 'glass-regression';
    fixture.style.cssText = 'position:fixed; inset:16px; display:grid; gap:8px; z-index:99999; overflow:auto; background:#07110D; padding:16px';
    for (const name of ['glass', 'glass-liquid', 'glass-hero', 'glass-solid', 'pill-glass']) {
      const surface = document.createElement('div');
      surface.className = name;
      surface.textContent = name;
      fixture.append(surface);
    }
    const primary = document.createElement('button');
    primary.className = 'btn-primary';
    primary.textContent = 'Continue';
    fixture.append(primary);
    const disabled = document.createElement('button');
    disabled.className = 'btn-primary-glow';
    disabled.disabled = true;
    disabled.textContent = 'Unavailable';
    fixture.append(disabled);
    document.body.append(fixture);
  });
  const fixture = page.locator('#glass-regression');
  await expect(fixture.locator('.glass-solid')).toHaveCSS('background-color', 'rgb(7, 17, 13)');
  await expect(fixture.locator('.glass-solid')).toHaveCSS('backdrop-filter', 'none');
  await expect(fixture.locator('.btn-primary')).toHaveCSS('color', 'rgb(7, 17, 13)');
  await expect(fixture.locator('.btn-primary-glow')).toBeDisabled();
  const height = await fixture.locator('.btn-primary').evaluate(el => el.getBoundingClientRect().height);
  expect(height).toBeGreaterThanOrEqual(44);
  await test.info().attach('unified-glass-surfaces', { body: await fixture.screenshot(), contentType: 'image/png' });
});
