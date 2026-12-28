// Report a bug: the toolbar's bug button is there at every width; the report carries what the
// dialog shows and is never lost. GD Studio has no report server of its own yet, so sending
// opens GitHub's own form on the GD Studio repository — it must never post the user's words
// and screenshot to the Synkopa demo server. No test ever files a real issue.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

type Mock = { windowShot: string | null; lastIssue: number | null; lastNewIssue: { title: string; body: string } | null; appInfo: () => Promise<unknown> };
const mock = <T>(page: Page, f: (m: Mock) => T) => page.evaluate(`(${f.toString()})(window.__waveMock)`) as Promise<T>;
const PIXEL = 'data:image/jpeg;base64,' + 'QUJD';

/** Counts any post to a report server: there must be none. */
async function reportPosts(page: Page) {
  const got: string[] = [];
  await page.route('**/report', r => { got.push(r.request().url()); return r.abort(); });
  return got;
}
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Report a bug' });
const button = (page: Page) => page.locator('.toolbar').getByRole('button', { name: 'Report bug' });

test('the button stays in view on every window width, clear of its neighbours', async ({ app }) => {
  for (const width of [1920, 1366, 1100, 900]) {
    await app.setViewportSize({ width, height: 768 });
    await expect(button(app)).toBeInViewport({ ratio: 1 });
    // what is under its middle is the button itself: nothing covers it
    await button(app).click({ trial: true });
  }
});

test('a report carries the words and the facts to the GD Studio GitHub form, posting nowhere', async ({ app }) => {
  const posts = await reportPosts(app);
  await app.evaluate(p => { (window as unknown as { __waveMock: Mock }).__waveMock.windowShot = p; }, PIXEL);
  await button(app).click();
  const d = dialog(app), send = d.getByRole('button', { name: 'Send report' });
  await expect(d.getByRole('textbox')).toBeFocused();
  await expect(send).toBeDisabled();
  await d.getByRole('textbox').fill('Electric Bass plays as a piano');
  await d.getByText('Technical details that will be sent').click();
  await expect(d.locator('pre')).toContainText('Engine answered in');
  const shown = await d.locator('pre').textContent();
  await send.click();
  await expect.poll(() => mock(app, m => m.lastNewIssue?.title)).toBe('Electric Bass plays as a piano');
  expect(await mock(app, m => m.lastNewIssue?.body)).toContain(shown!);
  expect(posts).toEqual([]);
});

test('what is unticked stays out, and Esc keeps what was written', async ({ app }) => {
  const posts = await reportPosts(app);
  await app.getByRole('menuitem', { name: 'Help', exact: true }).click();
  await app.getByText('Report a bug…').click();
  const d = dialog(app);
  await d.getByRole('textbox').fill('It hangs');
  await app.keyboard.press('Escape');
  await expect(d).toBeHidden();
  await button(app).click();
  await expect(d.getByRole('textbox')).toHaveValue('It hangs');
  await d.getByRole('checkbox', { name: 'System, audio and MIDI' }).uncheck();
  await d.getByRole('checkbox', { name: /^Project/ }).uncheck();
  await d.getByRole('textbox').press('Control+Enter');
  await expect.poll(() => mock(app, m => m.lastNewIssue?.title)).toBe('It hangs');
  expect(await mock(app, m => m.lastNewIssue?.body)).toBe('It hangs');
  expect(posts).toEqual([]);
});

test('with the engine stuck the report still goes out and says so', async ({ app }) => {
  await app.evaluate(() => {
    const m = (window as unknown as { __waveMock: Mock & { enginePing: () => Promise<never> } }).__waveMock;
    m.enginePing = () => new Promise<never>(() => {});
  });
  await button(app).click();
  const d = dialog(app);
  await d.getByRole('textbox').fill('Frozen');
  await d.getByRole('button', { name: 'Send report' }).click();
  await expect.poll(() => mock(app, m => m.lastNewIssue?.body)).toContain('The engine did not answer');
});

test('a pasted picture becomes the screenshot', async ({ app }) => {
  await button(app).click();
  const d = dialog(app);
  await d.getByRole('textbox').fill('Look');
  await d.getByRole('textbox').evaluate(async el => {
    const c = document.createElement('canvas');
    c.width = 3000; c.height = 1500;
    const png = await new Promise<Blob>(r => c.toBlob(b => r(b!), 'image/png'));
    const data = new DataTransfer();
    data.items.add(new File([png], 'shot.png', { type: 'image/png' }));
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(d.locator('.bugshot img')).toBeVisible();
  expect(await d.locator('.bugshot img').evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth))).toBe(1920);
  await d.getByRole('button', { name: 'Send report' }).click();
  await expect.poll(() => mock(app, m => m.lastNewIssue?.title)).toBe('Look');
});
