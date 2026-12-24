import type {Browser, BrowserContextOptions} from 'playwright';
export type Check = (name: string, pass: unknown, detail?: unknown) => void;

/** Runs inside locator.evaluate, including on controls hidden for an unobstructed shot. */
export function activate(button: Element) {
  if (!(button instanceof HTMLElement)) throw new Error('Expected an HTML control');
  button.click();
}

export function selectLight(button: Element) {
  if (!(button instanceof HTMLElement)) throw new Error('Expected a light button');
  if (button.getAttribute('aria-pressed') !== 'true') button.click();
}

/** Resolve a required feature in the page itself, after a visit has loaded it.
 * Playwright serializes evaluate callbacks without their module imports. */
export function installFeatureCheck() {
  window.requireValue = (value, description) => {
    if (value == null) throw new Error('Missing ' + description);
    return value;
  };
  window.reviewCanvas = () => {
    const {canvas} = window.__space;
    if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Missing rendered canvas');
    return canvas;
  };
  window.isReviewMesh = (object): object is import('three').Mesh => !!object && 'isMesh' in object && object.isMesh === true;
  window.spaceFeature = key => {
    const value = window.__space[key];
    if (value == null) throw new Error('Missing SpaceView feature ' + key);
    return value;
  };
}

/** Start a disposable visitor page with the same assertions available after reloads. */
export async function reviewPage(browser: Browser, options?: BrowserContextOptions) {
  const page = await browser.newPage(options);
  await page.addInitScript(installFeatureCheck);
  return page;
}
