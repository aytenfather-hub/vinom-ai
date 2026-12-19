import { test, expect, type Page, type Request } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Image → video: a file uploaded into "Start frame" shows its preview and is sent to the server as the library
 * reference `asset:<id>` — never as its (expiring) signed link. Same for reference images in the image studio.
 * The second case serves the upload the way the live site does (a signed Supabase link), which is what broke.
 */
const FIX = path.join(__dirname, '..', 'fixtures');
const JPG = path.join(FIX, 'start916.jpg');
const SIGNED = 'https://proj.supabase.co/storage/v1/object/sign/uploads/u1/2f5c.jpg?token=abc';
const REAL_ID = 'e233344b-566a-4e48-8c24-071a32d2df84';

async function login(page: Page) {
  await page.request.post('/api/auth/demo', { data: { as: 'pro' } });
}

/** Make uploads come back like the live site: a signed Storage link instead of a data URL. */
async function liveLikeUploads(page: Page) {
  await page.route('https://proj.supabase.co/**', (r) => r.fulfill({ status: 200, body: fs.readFileSync(JPG), headers: { 'content-type': 'image/jpeg' } }));
  await page.route(/\/api\/assets$/, (r) =>
    r.request().method() === 'POST'
      ? r.fulfill({ status: 201, json: { asset: { id: REAL_ID, userId: 'u_pro', kind: 'image', source: 'upload', name: 'start.jpg', url: SIGNED, thumbUrl: SIGNED, width: 1080, height: 1920, sizeBytes: 296084, favorite: false, createdAt: new Date().toISOString() } } })
      : r.continue(),
  );
}

/** Mobile keeps the studio settings in a bottom sheet. */
async function openPanel(page: Page) {
  const open = page.getByTestId('open-settings-sheet');
  if (await open.isVisible()) await open.click();
}
const slots = (page: Page) => page.getByTestId('frame-slots').locator('visible=true').first();

function captureGeneration(page: Page, fulfill: boolean) {
  return new Promise<Record<string, unknown>>((resolve) => {
    page.route(/\/api\/generations$/, async (route) => {
      const req: Request = route.request();
      if (req.method() !== 'POST') return route.continue();
      resolve(req.postDataJSON());
      return fulfill ? route.fulfill({ status: 400, json: { error: { code: 'test_stop', message: 'test stop' } } }) : route.continue();
    });
  });
}

async function expectPreviewLoaded(page: Page, scope: ReturnType<Page['getByTestId']>) {
  const img = scope.getByTestId('ref-preview').first();
  await expect(img).toHaveAttribute('data-state', 'ok', { timeout: 15_000 });
  const w = await img.locator('img:not([aria-hidden])').evaluate((el: HTMLImageElement) => el.naturalWidth);
  expect(w).toBeGreaterThan(0);
}

test('image → video: uploaded start frame previews and is sent as asset:<id> (demo upload)', async ({ page }) => {
  await login(page);
  await page.goto('/app/video');
  const uploaded = page.waitForResponse((r) => r.url().endsWith('/api/assets') && r.request().method() === 'POST');
  await openPanel(page);
  await slots(page).getByRole('button').first().click();
  await page.locator('input[type=file]').first().setInputFiles(JPG);
  const { asset } = await (await uploaded).json();
  await expectPreviewLoaded(page, slots(page));

  const body = captureGeneration(page, false);
  const created = page.waitForResponse((r) => r.url().endsWith('/api/generations') && r.request().method() === 'POST');
  await page.getByTestId('generate-btn').locator('visible=true').first().click({ force: true });
  const sent = await body;
  expect(sent.inputs).toEqual([expect.objectContaining({ kind: 'image', url: `asset:${asset.id}`, label: 'start' })]);
  const res = await created;
  expect(res.status(), await res.text()).toBeLessThan(300); // the server found the file: no "Input media not found"
});

test('image → video: a live-site upload (signed link) still previews and is sent as asset:<id>', async ({ page }) => {
  await login(page);
  await liveLikeUploads(page);
  await page.goto('/app/video');
  await openPanel(page);
  await slots(page).getByRole('button').first().click();
  await page.locator('input[type=file]').first().setInputFiles(JPG);
  await expectPreviewLoaded(page, slots(page));
  const body = captureGeneration(page, true);
  await page.getByTestId('generate-btn').locator('visible=true').first().click({ force: true });
  const sent = await body;
  expect(sent.inputs).toEqual([expect.objectContaining({ kind: 'image', url: `asset:${REAL_ID}`, label: 'start' })]);
});

test('image → video: a file that cannot be shown gets a clear fallback, not an empty box', async ({ page }) => {
  await login(page);
  await liveLikeUploads(page);
  await page.unroute('https://proj.supabase.co/**');
  await page.route('https://proj.supabase.co/**', (r) => r.fulfill({ status: 400, body: 'expired' }));
  await page.goto('/app/video');
  await openPanel(page);
  await slots(page).getByRole('button').first().click();
  await page.locator('input[type=file]').first().setInputFiles(JPG);
  await expect(slots(page).getByTestId('ref-preview-fallback')).toContainText('start.jpg');
});

test('image studio: reference images are sent as asset:<id>', async ({ page }) => {
  await login(page);
  await liveLikeUploads(page);
  await page.goto('/app/image');
  await openPanel(page);
  const add = page.getByTestId('add-reference').locator('visible=true').first();
  await expect(add).toBeVisible({ timeout: 15_000 });
  await add.click();
  await page.locator('input[type=file]').first().setInputFiles(JPG);
  await expectPreviewLoaded(page, page.getByTestId('reference-uploader').locator('visible=true').first());
  await page.getByRole('textbox').locator('visible=true').first().fill('a falcon over the dunes at sunset');
  const body = captureGeneration(page, true);
  await page.getByTestId('generate-btn').locator('visible=true').first().click({ force: true });
  const sent = await body;
  expect(sent.inputs).toEqual([expect.objectContaining({ kind: 'image', url: `asset:${REAL_ID}`, label: 'reference' })]);
});
