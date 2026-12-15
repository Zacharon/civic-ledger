import { writeFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { type Comparison, expectComparison } from './support/metric-values';

// Build a comparison by browsing only: table â†’ profile â†’ compare â†’ table â†’ profile â†’ add,
// repeated, with no typing. The chosen members travel in the URL.

const members = (page: Page) => page.locator('thead th[scope="col"]');
const table = (page: Page) => page.getByRole('region', { name: /members of Congress/i });

async function openFromTable(page: Page, name: string) {
  await table(page).getByRole('link', { name, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(name);
}

test('add members to a comparison by browsing the table, without typing', async ({ page }) => {
  await page.goto('/explore?sort=name.asc');
  const names = await table(page).locator('tbody tr th a').allInnerTexts();
  expect(names.length).toBeGreaterThanOrEqual(5);
  const [a, b, c, d, e] = names as [string, string, string, string, string];

  // First member: start a comparison from the profile.
  await openFromTable(page, a);
  await page.getByRole('link', { name: 'Compare with others' }).click();
  await expect(page.getByRole('heading', { name: 'Add one more member to compare' })).toBeVisible();

  // Back to the table with the comparison kept, sorted differently on the way.
  await page.getByRole('link', { name: 'Browse the table' }).click();
  await expect(page).toHaveURL(/compare=/);
  const banner = page.getByRole('region', { name: 'Comparison in progress' });
  await expect(banner).toContainText(a);
  await expect(banner).toContainText('Comparing 1 of 4');

  // Second member: add from their profile.
  await openFromTable(page, b);
  await expect(page.getByText(`Comparing ${a}.`)).toBeVisible();
  await page.getByRole('link', { name: 'Add to comparison (2 of 4)' }).click();
  await expect(page.getByRole('columnheader', { name: new RegExp(a) })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: new RegExp(b) })).toBeVisible();

  // Third member: from the comparison, pick from the table again; sorting keeps the list.
  await page.getByRole('link', { name: 'pick from the table' }).click();
  await table(page)
    .getByRole('link', { name: /Name.*sort/ })
    .first()
    .click();
  await expect(page).toHaveURL(/compare=/);
  await expect(banner).toContainText('Comparing 2 of 4');
  await openFromTable(page, c);
  await page.getByRole('link', { name: 'Add to comparison (3 of 4)' }).click();
  await expect(members(page)).toHaveCount(3);

  // A member already chosen offers the way back instead of a duplicate.
  await page.getByRole('link', { name: 'pick from the table' }).click();
  await openFromTable(page, a);
  await page.getByRole('link', { name: 'Back to comparison' }).click();
  await expect(members(page)).toHaveCount(3);

  // Fourth member fills the comparison; a fifth profile says so.
  await page.getByRole('link', { name: 'pick from the table' }).click();
  await openFromTable(page, d);
  await page.getByRole('link', { name: 'Add to comparison (4 of 4)' }).click();
  await expect(members(page)).toHaveCount(4);
  await expect(page.getByRole('link', { name: 'pick from the table' })).toHaveCount(0);
  await page.getByRole('link', { name: new RegExp(`^${b}$`) }).click();
  await expect(page.getByRole('link', { name: 'Back to comparison' })).toBeVisible();
  await page.getByRole('link', { name: 'Find in table' }).click();
  await expect(banner).toContainText('The comparison is full');
  await page.getByRole('link', { name: 'Stop comparing' }).click();
  await expect(page).not.toHaveURL(/compare=/);
  await expect(banner).toHaveCount(0);
  await page.goto('/explore?sort=name.asc');
  await openFromTable(page, e);
  await expect(page.getByRole('link', { name: 'Compare with others' })).toBeVisible();
});

const four = ['avery-ashvale', 'blair-brindlemoor', 'cameron-corrowind', 'dana-dunmere'];
const three = ['avery-ashvale', 'cameron-corrowind', 'dana-dunmere'];

for (const width of [320, 390]) {
  test(`four members fit on a ${width} px screen with separate Remove targets and readable meters`, async ({
    page,
  }, info) => {
    const proof = info.project.name === 'compare-proof';
    await page.setViewportSize({ width, height: 780 });
    await page.goto(`/compare?ids=${four.join(',')}`);
    await page.evaluate(() => document.fonts.ready);

    const comparison = page.getByRole('region', { name: 'Comparison', exact: true });
    const removeLinks = comparison.getByRole('link', { name: /^Remove / });
    await expect(removeLinks).toHaveCount(4);
    const names = comparison.locator('ul li a');
    await expect(names).toHaveCount(4);
    // The clickable block can fit even while its text spills into the next member's name.
    const nameOverflow = await names.evaluateAll((links) =>
      links.map((link) => {
        const column = link.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(link);
        const text = range.getBoundingClientRect();
        return Math.max(0, column.left - text.left, text.right - column.right);
      }),
    );
    expect.soft(Math.max(...nameOverflow), 'Member names fit their columns').toBeLessThanOrEqual(1);
    // Reproduce the old negative margin without changing the application or its data.
    if (proof && width === 320 && process.env.COMPARE_NEGATIVE === '1') {
      await removeLinks.evaluateAll((links) => {
        for (const link of links) link.style.marginLeft = '-4px';
      });
    }
    const targets = await removeLinks.evaluateAll((links) =>
      links.map((link) => {
        const area = link.getBoundingClientRect();
        const column = link.parentElement?.getBoundingClientRect();
        if (!column) throw new Error('missing comparison column');
        return {
          left: area.left,
          right: area.right,
          height: area.height,
          overflow: Math.max(column.left - area.left, area.right - column.right, 44 - area.height),
        };
      }),
    );
    expect
      .soft(Math.max(...targets.map((t) => t.overflow)), 'Remove targets fit their columns')
      .toBeLessThanOrEqual(0);
    for (const [i, target] of targets.entries()) {
      expect.soft(target.right).toBeLessThanOrEqual(targets[i + 1]?.left ?? width);
    }
    const groupInsets = await comparison.evaluate((region) => {
      const left = region.getBoundingClientRect().left;
      return Array.from(region.querySelectorAll(':scope > div > p'), (p) => {
        const range = document.createRange();
        range.selectNodeContents(p);
        return range.getBoundingClientRect().left - left;
      });
    });
    expect(groupInsets.length).toBeGreaterThan(0);
    expect
      .soft(Math.max(...groupInsets.map(Math.abs)), 'group headings align to the gutter')
      .toBeLessThanOrEqual(1);

    const meter = comparison.locator('.cmp-value .share').first();
    await expect(meter).toBeVisible();
    const meterOverflow = await meter.evaluate((element) => {
      // Exercise the widest percentage label with the route's actual meter styles.
      const value = element.textContent;
      element.textContent = '100%';
      const bounds = element.getBoundingClientRect();
      const column = element.parentElement?.getBoundingClientRect();
      const overflow = Math.max(
        column ? bounds.right - column.right : Number.POSITIVE_INFINITY,
        element.scrollWidth - element.clientWidth,
      );
      element.textContent = value;
      return overflow;
    });
    expect.soft(meterOverflow, '100% meter').toBeLessThanOrEqual(0);
    const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect.soft(pageWidth).toBeLessThanOrEqual(width);
    if (proof) await page.screenshot({ path: info.outputPath('before.png'), fullPage: true });

    await comparison.getByRole('link', { name: 'Remove Blair Brindlemoor' }).click();
    await expect(removeLinks).toHaveCount(3);
    const ids = () => new URL(page.url()).searchParams.get('ids');
    expect(ids()).toBe(three.join(','));
    await page.reload();
    await expect(removeLinks).toHaveCount(3);
    expect(ids()).toBe(three.join(','));
    await expect(names).toHaveText(['Avery Ashvale', 'Cameron Corrowind', 'Dana Dunmere']);
    if (proof) await page.screenshot({ path: info.outputPath('after.png'), fullPage: true });

    await page.setViewportSize({ width: 1440, height: 900 });
    const table = page.getByRole('region', { name: 'Comparison table' });
    await expect(table).toBeVisible();
    const api = await page.request.get('/api/v1/people.compare', {
      params: { input: JSON.stringify({ slugs: three }) },
    });
    expect(api.status()).toBe(200);
    const payload: Comparison = await api.json();
    expect(payload.people.map((person) => person.slug)).toEqual(three);
    await expect(table.locator('thead th > a:first-child')).toHaveText(
      payload.people.map((person) => person.fullName),
    );
    const parity = await expectComparison(page, three, payload);
    if (proof) {
      await page.screenshot({ path: info.outputPath('desktop.png'), fullPage: true });
      await writeFile(
        info.outputPath('metrics.json'),
        JSON.stringify(
          {
            width,
            before: four,
            afterReload: ids()?.split(','),
            pageWidth,
            targets,
            nameOverflow,
            meterOverflow,
            groupInsets,
            desktopWidth: 1440,
            parity,
          },
          null,
          2,
        ),
      );
    }
  });
}
