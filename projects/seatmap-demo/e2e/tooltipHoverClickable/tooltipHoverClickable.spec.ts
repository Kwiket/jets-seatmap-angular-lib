/**
 * In `tooltipOnHover` mode on a desktop browser the tooltip works like the
 * React lib:
 *   - it opens on hover and shows no Cancel / Select buttons (a click on the
 *     seat selects it instead) and no close (x) button;
 *   - moving the cursor from the seat into the tooltip keeps it open;
 *   - it closes at once when the cursor leaves it.
 *
 * Video is recorded for the whole spec so the behaviour can be reviewed visually.
 */
import { expect, test } from '../fixtures';
import { applyConfigAndReady } from '../helpers/demo';

// Record video for both the pass case and any future regressions. Lives in
// `test-results/` next to traces by default.
test.use({ video: 'on' });

test.describe('tooltip hover clickable', () => {
  test('hover tooltip has no buttons and closes at once when the cursor leaves it', async ({ page }) => {
    await page.goto('/');
    await applyConfigAndReady(page, {
      builtInTooltip: true,
      tooltipOnHover: true,
    });

    // Pick the first interactive seat — its exact label doesn't matter, we
    // just need *something* that opens a tooltip.
    const interactiveSeatSelector =
      '.jets-seat.jets-seat--available, ' +
      '.jets-seat.jets-seat--selected, ' +
      '.jets-seat.jets-seat--preferred, ' +
      '.jets-seat.jets-seat--extra';
    const seat = page.locator(interactiveSeatSelector).first();
    await seat.waitFor({ state: 'visible', timeout: 25_000 });
    await seat.scrollIntoViewIfNeeded();
    await seat.hover({ timeout: 5_000 });

    // Hover-open: tooltip must appear, without any buttons.
    const tooltip = page.locator('.jets-tooltip');
    await expect(tooltip).toBeVisible({ timeout: 5_000 });
    await expect(tooltip.locator('button')).toHaveCount(0);

    // Cursor moves from the seat into the tooltip: it stays open.
    await tooltip.hover({ timeout: 5_000 });
    await expect(tooltip).toBeVisible();

    // Cursor leaves the tooltip: it closes at once (no delay).
    await page.mouse.move(5, 5);
    await expect(tooltip).toBeHidden({ timeout: 200 });
  });

  test('moving back to the seat from the tooltip keeps it open', async ({ page }) => {
    // Companion case: after the hover -> tooltip -> seat round-trip the
    // tooltip is open again (leaving the tooltip closes it, entering the
    // seat opens it).
    await page.goto('/');
    await applyConfigAndReady(page, {
      builtInTooltip: true,
      tooltipOnHover: true,
    });

    const interactiveSeatSelector =
      '.jets-seat.jets-seat--available, ' +
      '.jets-seat.jets-seat--selected, ' +
      '.jets-seat.jets-seat--preferred, ' +
      '.jets-seat.jets-seat--extra';
    const seat = page.locator(interactiveSeatSelector).first();
    await seat.waitFor({ state: 'visible', timeout: 25_000 });
    await seat.scrollIntoViewIfNeeded();
    await seat.hover({ timeout: 5_000 });

    const tooltip = page.locator('.jets-tooltip');
    await expect(tooltip).toBeVisible({ timeout: 5_000 });

    // Hover the tooltip body, then bounce back to the seat.
    await tooltip.hover({ timeout: 5_000 });
    await seat.hover({ timeout: 5_000 });
    await page.waitForTimeout(200);
    await expect(tooltip).toBeVisible();
  });
});
