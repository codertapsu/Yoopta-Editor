#!/usr/bin/env node
/**
 * Smoke test in emulated phones, before anyone picks up a real one.
 *
 * Chromium as a Pixel 7 drives IME composition through CDP the way Gboard
 * sends Telex: the composing word is replaced on every keystroke, then
 * committed. WebKit as an iPhone covers plain typing, the dock and taps.
 *
 * Emulation is not a phone: no on-screen keyboard, no real IME, no host app.
 * This catches breakage; the device script on the page is what decides.
 *
 * Usage: start `yarn workspace editor-playground dev`, then
 *        `yarn workspace editor-playground smoke [url]`
 */
import { chromium, devices, webkit } from 'playwright';

const url = process.argv[2] ?? 'http://localhost:5180/';
let failures = 0;

function check(name, ok, detail) {
  if (!ok) failures += 1;
  console.log(
    `${ok ? '  ok  ' : '  FAIL'} ${name}${ok || detail === undefined ? '' : ` — ${detail}`}`,
  );
}

/** Polls until `ok(value)` or the timeout; returns the last value read. */
async function settled(read, ok, timeout = 1500) {
  const end = Date.now() + timeout;
  let value = await read();
  while (!ok(value) && Date.now() < end) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    value = await read();
  }
  return value;
}

const missingBrowser = (error) => /Executable doesn't exist/.test(String(error));

/** Playwright's own build, else the installed Google Chrome for Chromium. */
async function launch(browserType) {
  try {
    return await browserType.launch();
  } catch (error) {
    if (browserType === chromium && missingBrowser(error))
      return chromium.launch({ channel: 'chrome' });
    throw error;
  }
}

async function open(browserType, device, initScript) {
  const browser = await launch(browserType);
  const context = await browser.newContext({ ...devices[device], locale: 'vi-VN' });
  if (initScript) await context.addInitScript(initScript);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  // Names the URL behind a "Failed to load resource" console error.
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  await page.goto(url);
  await page.locator('.zdoc').waitFor();
  return { browser, page, errors };
}

// Tiptap puts the editor on its root element, for tests.
const text = (page) => page.evaluate(() => document.querySelector('.zdoc').editor.getText());
const json = (page) => page.evaluate(() => document.querySelector('.zdoc').editor.getJSON());
const focused = (page) =>
  page.evaluate(() => document.activeElement === document.querySelector('.zdoc'));
const taskStates = (page) =>
  page.evaluate(() => {
    const states = [];
    document.querySelector('.zdoc').editor.state.doc.descendants((node) => {
      if (node.type.name === 'taskItem') states.push(node.attrs.checked);
    });
    return states;
  });
const button = (page, name) => page.getByRole('button', { name, exact: true });

async function sampleRenders(page) {
  const ok =
    (await page.locator('.zdoc h1').first().innerText()) === 'Kế hoạch tuần' &&
    (await page.locator('.zdoc .mention').count()) === 2 &&
    (await page.locator('.zdoc ul[data-type="taskList"] ul[data-type="taskList"]').count()) === 1;
  check('the converted Yoopta sample renders (heading, 2 mentions, nested to-do)', ok);
}

async function startEmpty(page) {
  await button(page, 'Xoá nội dung').tap();
  await page.locator('.zdoc p').first().tap();
}

async function checkboxDoesNotFocus(page) {
  await button(page, 'Tải mẫu Yoopta').tap();
  await page.evaluate(() => document.querySelector('.zdoc').blur());
  await page
    .locator('.zdoc ul[data-type="taskList"] ul[data-type="taskList"] input[type="checkbox"]')
    .tap();
  const states = await settled(
    () => taskStates(page),
    (value) => value.join() === 'true,true',
  );
  check('a checkbox tap toggles that to-do only', states.join() === 'true,true', states.join());
  check('…and does not focus the editor (no keyboard)', !(await focused(page)));
}

async function chromiumPhone() {
  console.log('Chromium · Pixel 7');
  const { browser, page, errors } = await open(chromium, 'Pixel 7');
  const cdp = await page.context().newCDPSession(page);
  const compose = async (steps) => {
    for (const step of steps) {
      await cdp.send('Input.imeSetComposition', {
        text: step,
        selectionStart: step.length,
        selectionEnd: step.length,
      });
    }
    await cdp.send('Input.insertText', { text: steps.at(-1) });
  };
  const space = () => cdp.send('Input.insertText', { text: ' ' });

  await sampleRenders(page);
  const meta = await page.evaluate(() =>
    document.querySelector('meta[name=viewport]').getAttribute('content'),
  );
  check(
    'by default the keyboard resizes the page on Android (interactive-widget)',
    meta.includes('interactive-widget=resizes-content'),
    meta,
  );

  // Telex into an empty editor, placeholder showing: "Tieesng Vieejt cos daaus".
  await startEmpty(page);
  check(
    'the empty editor shows the placeholder',
    (await page.locator('.zdoc p.is-editor-empty[data-placeholder]').count()) === 1,
  );
  const words = [
    ['T', 'Ti', 'Tie', 'Tiê', 'Tiế', 'Tiến', 'Tiếng'],
    ['V', 'Vi', 'Vie', 'Viê', 'Việ', 'Việt'],
    ['c', 'co', 'có'],
    ['d', 'da', 'dâ', 'dâu', 'dấu'],
  ];
  for (const [index, word] of words.entries()) {
    if (index > 0) await space();
    await compose(word);
  }
  let value = await settled(
    () => text(page),
    (v) => v === 'Tiếng Việt có dấu',
  );
  check(
    'Telex composition: "Tiếng Việt có dấu"',
    value === 'Tiếng Việt có dấu',
    JSON.stringify(value),
  );

  // Bold from the dock, then compose "ddaamj": the word is bold, nothing doubled.
  await space();
  await button(page, 'In đậm').tap();
  check('a dock tap keeps the editor focused', await focused(page));
  await compose(['d', 'đ', 'đa', 'đâ', 'đâm', 'đậm']);
  value = await settled(
    () => text(page),
    (v) => v.endsWith('đậm'),
  );
  const bold = (await json(page)).content[0].content.find((node) =>
    node.marks?.some((mark) => mark.type === 'bold'),
  );
  check(
    'composition with bold pending',
    value === 'Tiếng Việt có dấu đậm' && bold?.text === 'đậm',
    `${JSON.stringify(value)} bold=${JSON.stringify(bold?.text)}`,
  );

  // Markdown shortcuts: "# " typed, then "- " committed by the IME.
  await page.keyboard.press('Enter');
  await page.keyboard.type('# ');
  await compose(['T', 'Ti', 'Tiê', 'Tiêu']);
  value = await settled(
    () => page.locator('.zdoc h1').count(),
    (count) => count === 1,
  );
  check(
    '"# " makes a heading, IME text goes in it',
    value === 1 && (await page.locator('.zdoc h1').innerText()) === 'Tiêu',
  );
  await page.keyboard.press('Enter');
  await compose(['-']);
  await space();
  value = await settled(
    () => page.locator('.zdoc ul:not([data-type]) > li').count(),
    (count) => count === 1,
  );
  check('"-" from the IME, then a space, makes a bullet list', value === 1);
  await compose(['v', 'vi', 'vie', 'viê', 'viêc', 'việc']);

  // @mentions: the query is read from the document, diacritics ignored.
  await space();
  await page.keyboard.type('@');
  await compose(['n', 'ng', 'ngu']);
  const an = page.getByRole('option', { name: 'Nguyễn Văn An' });
  await an.waitFor({ timeout: 2000 }).catch(() => {});
  check('"@ngu" lists Nguyễn Văn An', await an.isVisible());
  if (await an.isVisible()) {
    await an.getByRole('button').tap();
    value = await settled(
      () => page.locator('.zdoc .mention[data-mention-id="u-an"]').count(),
      (count) => count === 1,
    );
    check(
      'a tap inserts the mention chip in place of "@ngu"',
      value === 1 && !(await page.locator('.zdoc').innerText()).includes('@ngu'),
    );
    check('…and the editor keeps focus', await focused(page));
  }
  await page.keyboard.type('@');
  await compose(['d', 'du', 'duc']);
  const duc = page.getByRole('option', { name: 'Phạm Minh Đức' });
  await duc.waitFor({ timeout: 2000 }).catch(() => {});
  check('"@duc" finds Phạm Minh Đức (đ folds to d)', await duc.isVisible());
  await page.keyboard.press('Escape');

  // The "+" sheet: the editor gives up focus; a choice takes it back inside the tap.
  await page.evaluate(() => {
    window.addEventListener('click', () => {
      window.focusedAfterClick = document.activeElement === document.querySelector('.zdoc');
    });
  });
  await button(page, 'Chèn').tap();
  // Tiptap's blur() lands on the next animation frame.
  const blurred = await settled(
    () => focused(page),
    (value) => value === false,
  );
  check(
    'the "+" sheet opens with the editor blurred',
    (await page.getByRole('dialog', { name: 'Chèn' }).isVisible()) && blurred === false,
  );
  await page.getByRole('button', { name: /^Bảng 3×3/ }).tap();
  check(
    'a sheet choice focuses the editor inside the tap (iOS needs that)',
    await page.evaluate(() => window.focusedAfterClick === true),
  );
  check('…and inserts the table', (await page.locator('.zdoc table').count()) === 1);

  await checkboxDoesNotFocus(page);
  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}

async function webkitPhone() {
  console.log('WebKit · iPhone 15');
  const { browser, page, errors } = await open(webkit, 'iPhone 15');

  await sampleRenders(page);
  await startEmpty(page);
  await page.keyboard.type('Xin chào các bạn');
  let value = await settled(
    () => text(page),
    (v) => v === 'Xin chào các bạn',
  );
  check('typing', value === 'Xin chào các bạn', JSON.stringify(value));

  await button(page, 'In đậm').tap();
  check('a dock tap keeps the editor focused', await focused(page));
  await page.keyboard.type(' đậm');
  value = await settled(
    () => text(page),
    (v) => v.endsWith('đậm'),
  );
  const bold = (await json(page)).content[0].content.find((node) =>
    node.marks?.some((mark) => mark.type === 'bold'),
  );
  check('typing with bold pending', bold?.text?.trim() === 'đậm', JSON.stringify(bold?.text));

  await checkboxDoesNotFocus(page);
  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}

/**
 * Runs in the page before the app: a visualViewport that reports what the test
 * sets — a keyboard of some height, a panned viewport — and otherwise passes
 * the real one through, events included.
 */
function stubVisualViewport() {
  const real = window.visualViewport;
  const fake = new EventTarget();
  let override = null;
  for (const key of ['width', 'offsetLeft', 'pageLeft', 'pageTop', 'scale']) {
    Object.defineProperty(fake, key, { get: () => real[key] });
  }
  Object.defineProperty(fake, 'height', { get: () => override?.height ?? real.height });
  Object.defineProperty(fake, 'offsetTop', { get: () => override?.offsetTop ?? real.offsetTop });
  for (const type of ['resize', 'scroll']) {
    real.addEventListener(type, () => fake.dispatchEvent(new Event(type)));
  }
  Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => fake });
  window.setKeyboard = (height, offsetTop = 0) => {
    override = height === null ? null : { height, offsetTop };
    fake.dispatchEvent(new Event('resize'));
  };
}

async function keyboardDock() {
  console.log('Chromium · Pixel 7 · the dock on the keyboard (stubbed visual viewport)');
  const { browser, page, errors } = await open(chromium, 'Pixel 7', stubVisualViewport);

  // Raise a keyboard of `keyboard` px with the view panned by `pan`, and read
  // the bar back in the same task: it must already be in place, unrounded.
  const raise = (keyboard, pan = 0) =>
    page.evaluate(
      ([height, offsetTop]) => {
        window.setKeyboard(height === null ? null : innerHeight - height, offsetTop);
        const dock = document.querySelector('.dock--keyboard');
        const viewport = window.visualViewport;
        return {
          bottom: dock ? dock.getBoundingClientRect().bottom : null,
          keyboardTop: viewport.offsetTop + viewport.height,
          state: dock?.dataset.keyboard ?? null,
        };
      },
      [keyboard, pan],
    );
  const flush = (r) => r.bottom !== null && Math.abs(r.bottom - r.keyboardTop) < 0.01;

  await page.locator('.zdoc p').first().tap();
  await page.locator('.dock--keyboard').waitFor();

  let r = await raise(300.4);
  check(
    'the bar sits on the keyboard in the same frame, to the fraction of a pixel',
    flush(r) && r.state === 'open',
    JSON.stringify(r),
  );
  r = await raise(300, 120);
  check(
    '…and stays on it when the view is panned',
    flush(r) && r.state === 'open',
    JSON.stringify(r),
  );
  r = await raise(null);
  check(
    'keyboard down: the bar rests at the bottom',
    flush(r) && r.state === 'closed',
    JSON.stringify(r),
  );

  await raise(300);
  await page.keyboard.type(' @');
  await page
    .locator('.suggest')
    .waitFor({ timeout: 2000 })
    .catch(() => {});
  const listGap = () =>
    page.evaluate(() => {
      const list = document.querySelector('.suggest')?.getBoundingClientRect();
      const dock = document.querySelector('.dock--keyboard')?.getBoundingClientRect();
      return list && dock ? dock.top - list.bottom : null;
    });
  let gap = await listGap();
  check('the @ list sits just above the bar', gap !== null && gap >= 0 && gap <= 10, String(gap));
  await raise(250);
  const moved = await listGap();
  check(
    '…and moves with the keyboard in the same frame',
    moved !== null && Math.abs(moved - gap) < 0.01,
    `${gap} → ${moved}`,
  );
  await page.keyboard.press('Escape');

  // A tap near the bottom while typing used to land 56px off: the page shrank
  // when the bar hid, between the press and the click.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.locator('details.panel summary', { hasText: 'Gỡ lỗi' }).tap();
  const opened = await settled(
    () => page.evaluate(() => document.querySelectorAll('details.panel')[1].open),
    (value) => value === true,
  );
  check('a tap at the bottom of the page while typing lands where it was aimed', opened === true);

  await page
    .locator('.debug__log')
    .waitFor({ timeout: 2000 })
    .catch(() => {});
  const log = await page
    .locator('.debug__log')
    .innerText()
    .catch(() => '');
  const metrics = await page
    .locator('.debug__metrics')
    .innerText()
    .catch(() => '');
  check(
    'the trace measured the bar against the keyboard, and logged no gap',
    /worst/.test(metrics) && !log.includes('dock-gap'),
    metrics.split('\n').slice(-2).join(' '),
  );

  // A host that shrinks the LAYOUT viewport (Android WebViews, resizes-content).
  // The summary tap above blurred the editor, which hid the bar: focus again.
  await page.locator('.zdoc p').first().tap();
  await page.locator('.dock--keyboard').waitFor();
  await raise(null);
  const size = page.viewportSize();
  await page.setViewportSize({ width: size.width, height: size.height - 300 });
  const shrunk = await settled(
    () =>
      page.evaluate(() => {
        const dock = document.querySelector('.dock--keyboard');
        return {
          state: dock?.dataset.keyboard ?? null,
          bottom: dock?.getBoundingClientRect().bottom ?? 0,
          innerHeight,
        };
      }),
    (value) => value.state === 'open',
  );
  check(
    'a shrunken layout viewport counts as keyboard up, with no lift needed',
    shrunk.state === 'open' && Math.abs(shrunk.bottom - shrunk.innerHeight) < 0.01,
    JSON.stringify(shrunk),
  );
  await page.setViewportSize(size);

  // Android reloads a page when you switch apps: the session must survive it.
  await page.locator('.zdoc p').first().tap();
  await page.keyboard.type('xyz');
  await page.locator('.checks li').first().getByRole('button', { name: 'Đạt' }).tap();
  await page.reload();
  await page.locator('.zdoc').waitFor();
  await page.evaluate(() => {
    document.querySelectorAll('details.panel')[1].open = true;
  });
  await page
    .locator('.debug__log')
    .waitFor({ timeout: 2000 })
    .catch(() => {});
  const after = await page
    .locator('.debug__log')
    .innerText()
    .catch(() => '');
  const kept = await page.locator('.checks li').first().getAttribute('data-result');
  check(
    'the log and the marks survive a reload, which the log records',
    after.includes('key="x"') && /page\s+reload/.test(after) && kept === 'pass',
    `marks: ${kept}`,
  );

  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}

await chromiumPhone();
await keyboardDock();
await webkitPhone().catch((error) => {
  if (!missingBrowser(error)) throw error;
  console.log('  SKIP WebKit is not installed: yarn playwright install webkit');
});
console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
