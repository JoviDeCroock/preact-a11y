import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/demo/');
});

test('touch interactions preserve semantics and mobile accessibility', async ({
  page,
}, testInfo) => {
  test.skip(!testInfo.project.use.hasTouch, 'requires a touch-enabled browser context');

  const increment = page.getByRole('button', { name: 'Increment', exact: true });
  const incrementBounds = await increment.boundingBox();
  if (!incrementBounds) throw new Error('Increment button has no layout bounds.');
  await page.touchscreen.tap(
    incrementBounds.x + incrementBounds.width / 2,
    incrementBounds.y + incrementBounds.height / 2,
  );
  await expect(page.getByText(/^Count:/)).toHaveText('Count: 1');

  const checkbox = page.getByRole('checkbox', { name: 'Accept terms' });
  await checkbox.scrollIntoViewIfNeeded();
  const checkboxBounds = await checkbox.boundingBox();
  if (!checkboxBounds) throw new Error('Checkbox has no layout bounds.');
  await page.touchscreen.tap(
    checkboxBounds.x + checkboxBounds.width / 2,
    checkboxBounds.y + checkboxBounds.height / 2,
  );
  await expect(checkbox).toBeChecked();

  const colorTrack = page.locator('.color-track');
  await colorTrack.scrollIntoViewIfNeeded();
  const colorBounds = await colorTrack.boundingBox();
  if (!colorBounds) throw new Error('Color track has no layout bounds.');
  await page.touchscreen.tap(
    colorBounds.x + colorBounds.width * 0.25,
    colorBounds.y + colorBounds.height / 2,
  );
  await expect(page.getByText(/^Selected hue:/)).not.toHaveText('Selected hue: 180');

  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('components support pointer and keyboard interaction', async ({ page }) => {
  const main = page.getByRole('main', { name: 'Component demo' });
  await page.keyboard.press('F6');
  await expect(main).toBeFocused();

  const button = page.getByRole('button', { name: 'Increment', exact: true });
  const output = page.getByText(/^Count:/);

  await button.click();
  await expect(output).toHaveText('Count: 1');
  await button.press('Enter');
  await expect(output).toHaveText('Count: 2');

  const composedButton = page.getByRole('button', { name: 'Composed increment' });
  await composedButton.press('Enter');
  await expect(page.getByText(/^Composed count:/)).toHaveText('Composed count: 1');

  const focusRingButton = page.getByRole('button', { name: 'Focus ring example' });
  await page.keyboard.down('Tab');
  await focusRingButton.focus();
  await page.keyboard.up('Tab');
  await expect(focusRingButton).toHaveClass(/focus-ring/);
  await focusRingButton.click();
  await expect(focusRingButton).not.toHaveClass(/focus-ring/);

  const clipboard = page.getByRole('textbox', { name: 'Clipboard workspace' });
  await clipboard.focus();
  const copied = await clipboard.evaluate((element) => {
    const transfer = new DataTransfer();
    const event = new Event('copy', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: transfer });
    element.dispatchEvent(event);
    return transfer.getData('text/plain');
  });
  expect(copied).toBe('Preact A11y copy');
  await expect(clipboard).toContainText('Clipboard status: Copied');
  await clipboard.evaluate((element) => {
    const transfer = new DataTransfer();
    transfer.setData('text/plain', 'Browser paste');
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: transfer });
    element.dispatchEvent(event);
  });
  await expect(clipboard).toContainText('Clipboard status: Pasted: Browser paste');

  const dragSource = page.getByRole('button', { name: 'Preact card' });
  const backlogDrop = page.getByRole('region', { name: 'Backlog drop zone' });
  const archiveDrop = page.getByRole('region', { name: 'Archive drop zone' });
  await dragSource.focus();
  await dragSource.press('Enter');
  await expect(backlogDrop).toBeFocused();
  await expect(backlogDrop).toHaveAttribute('data-drop-target');
  await backlogDrop.press('ArrowRight');
  await expect(archiveDrop).toBeFocused();
  await archiveDrop.press('Enter');
  await expect(page.getByText(/^Drag status:/)).toHaveText(
    'Drag status: Dropped on Archive drop zone: Preact card',
  );
  await expect(dragSource).toBeFocused();
  await dragSource.dragTo(backlogDrop);
  await expect(page.getByText(/^Drag status:/)).toHaveText(
    'Drag status: Dropped on Backlog drop zone: Preact card',
  );

  const collectionSource = page.getByRole('button', { name: 'Alpha collection card' });
  const collectionTarget = page.getByRole('listitem', { name: 'Beta collection card' });
  await collectionSource.focus();
  await collectionSource.press('Enter');
  const collectionIndicator = page.getByRole('button', { name: 'Drop after beta' });
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(collectionIndicator).toBeFocused();
  await expect(collectionTarget).toHaveAttribute('data-drop-target');
  await collectionIndicator.press('Enter');
  await expect(page.getByText(/^Collection order:/)).toHaveText('Collection order: beta, alpha');
  await expect(collectionSource).toBeFocused();

  const bold = page.getByRole('button', { name: 'Bold' });
  await bold.focus();
  await bold.press('ArrowRight');
  await expect(page.getByRole('button', { name: 'Italic' })).toBeFocused();

  const checkbox = page.getByRole('checkbox', { name: 'Accept terms' });
  await checkbox.press('Space');
  await expect(checkbox).toBeChecked();

  const readProjects = page.getByRole('checkbox', { name: 'Read projects' });
  await readProjects.check();
  await expect(readProjects).toBeChecked();

  const toggle = page.getByRole('switch', { name: 'Enable notifications' });
  await toggle.press('Space');
  await expect(toggle).toBeChecked();

  const darkTheme = page.getByRole('radio', { name: 'Dark' });
  await darkTheme.check();
  await expect(darkTheme).toBeChecked();

  const email = page.getByRole('textbox', { name: 'Email' });
  await email.fill('person@example.com');
  await expect(email).toHaveValue('person@example.com');

  const tokenField = page.getByRole('textbox', { name: 'Topics token field' });
  const inserted = await tokenField.evaluate((element) => {
    const first = element.querySelector('[data-preact-a11y-text]');
    if (!first) return false;
    const selection = window.getSelection();
    const range = document.createRange();
    range.setStart(first, 0);
    range.collapse(true);
    selection?.removeAllRanges();
    selection?.addRange(range);
    return element.dispatchEvent(
      new InputEvent('beforeinput', {
        bubbles: true,
        cancelable: true,
        data: 'Accessible ',
        inputType: 'insertText',
      }),
    );
  });
  expect(inserted).toBe(false);
  await expect(page.getByText(/^Token field status:/)).toContainText(
    'value: Accessible Preact aria',
  );
  await tokenField.press('Enter');
  await expect(page.getByText(/^Token field status:/)).toContainText('Submitted');

  const primitiveFinder = page.getByRole('combobox', { name: 'Primitive finder' });
  await primitiveFinder.fill('');
  await primitiveFinder.pressSequentially('o');
  await expect(primitiveFinder).toHaveAttribute('aria-activedescendant', 'primitive-Button');
  await primitiveFinder.press('ArrowDown');
  await expect(primitiveFinder).toHaveAttribute('aria-activedescendant', 'primitive-Collection');
  await primitiveFinder.press('Enter');
  await expect(page.getByText(/^Autocomplete status:/)).toHaveText(
    'Autocomplete status: Collection selected',
  );

  const calendarDay = page.getByRole('button', { name: 'August 12, 2026' });
  await calendarDay.focus();
  await calendarDay.press('ArrowRight');
  const nextCalendarDay = page.getByRole('button', { name: 'August 13, 2026' });
  await expect(nextCalendarDay).toBeFocused();
  await nextCalendarDay.press('Enter');
  await expect(page.getByText(/^Calendar selection:/)).toHaveText('Calendar selection: 13');

  const launchMonth = page.getByRole('spinbutton', { name: 'month' });
  await launchMonth.focus();
  await launchMonth.press('ArrowUp');
  await expect(launchMonth).toHaveText('9');

  const hue = page.getByRole('slider', { name: 'Hue selector' });
  await hue.focus();
  await hue.press('ArrowRight');
  await expect(page.getByText(/^Selected hue:/)).toHaveText('Selected hue: 181');
  const colorTrack = page.locator('.color-track');
  const colorBounds = await colorTrack.boundingBox();
  if (!colorBounds) throw new Error('Color slider track has no layout bounds.');
  await colorTrack.click({ position: { x: colorBounds.width * 0.75, y: colorBounds.height / 2 } });
  await expect(page.getByText(/^Selected hue:/)).toHaveText('Selected hue: 270');
  await expect(page.getByRole('img', { name: 'Selected color' })).toBeVisible();

  const search = page.getByRole('searchbox', { name: 'Search docs' });
  await search.fill('keyboard');
  await search.press('Escape');
  await expect(search).toHaveValue('');

  const seats = page.getByRole('spinbutton', { name: 'Seats' });
  await seats.press('ArrowUp');
  await expect(seats).toHaveValue('3');

  const volume = page.getByRole('slider', { name: 'Volume' });
  await volume.focus();
  await volume.press('ArrowRight');
  await expect(volume).toHaveValue('30');
  const volumeTrack = page.locator('[data-slider-track]').first();
  const trackBounds = await volumeTrack.boundingBox();
  if (!trackBounds) throw new Error('Volume slider track has no layout bounds.');
  await volumeTrack.click({ position: { x: trackBounds.width * 0.75, y: trackBounds.height / 2 } });
  await expect(volume).toHaveValue('75');

  const minimumPrice = page.getByRole('slider', { name: 'Minimum Price range' });
  await minimumPrice.focus();
  await minimumPrice.press('End');
  await expect(minimumPrice).toHaveValue('80');

  const selectTrigger = page.getByRole('button', { name: /Favorite animal/ });
  await selectTrigger.press('ArrowDown');
  const animalList = page.getByRole('listbox', { name: 'Favorite animal' });
  await expect(animalList).toBeFocused();
  await animalList.press('End');
  await animalList.press('Enter');
  await expect(selectTrigger).toContainText('Kangaroo');

  const framework = page.getByRole('combobox', { name: 'Favorite framework' });
  await framework.fill('pre');
  await expect(framework).toHaveAttribute('aria-activedescendant', /preact/);
  await framework.press('Enter');
  await expect(framework).toHaveValue('Preact');

  const toggleButton = page.getByRole('button', { name: 'Pin sidebar' });
  await toggleButton.press('Space');
  await expect(toggleButton).toHaveAttribute('aria-pressed', 'true');

  // Single-selection toggle button groups are radio groups, matching React Aria.
  await expect(page.getByRole('radiogroup', { name: 'Text alignment' })).toBeVisible();
  const alignLeft = page.getByRole('radio', { name: 'Align left' });
  await alignLeft.focus();
  await alignLeft.press('ArrowRight');
  const alignCenter = page.getByRole('radio', { name: 'Align center' });
  await expect(alignCenter).toBeFocused();
  await alignCenter.press('Space');
  await expect(alignLeft).toHaveAttribute('aria-checked', 'false');
  await expect(alignCenter).toHaveAttribute('aria-checked', 'true');

  const tooltipTrigger = page.getByRole('button', { name: 'Copy share link' });
  await tooltipTrigger.focus();
  let tooltip = page.getByRole('tooltip');
  await expect(tooltip).toBeVisible();
  const tooltipId = await tooltip.getAttribute('id');
  if (!tooltipId) throw new Error('Tooltip has no id.');
  await expect(tooltipTrigger).toHaveAttribute('aria-describedby', tooltipId);
  await tooltipTrigger.press('Escape');
  await expect(tooltip).toBeHidden();

  await tooltipTrigger.hover();
  tooltip = page.getByRole('tooltip');
  await expect(tooltip).toBeVisible();
  await tooltip.hover();
  await page.waitForTimeout(150);
  await expect(tooltip).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(tooltip).toBeHidden();

  const showNotification = page.getByRole('button', { name: 'Show notification' });
  await showNotification.click();
  const toast = page.getByRole('alertdialog', { name: 'Settings saved' });
  await expect(toast).toBeVisible();
  await toast.getByRole('button', { name: 'Close notification' }).click();
  await expect(toast).toBeHidden();
  await expect(showNotification).toBeFocused();

  const popoverTrigger = page.getByRole('button', { name: 'Open account help' });
  await popoverTrigger.click();
  let popover = page.getByRole('dialog', { name: 'Account help' });
  await expect(popover).toBeVisible();
  await expect(page.getByRole('button', { name: 'Read guide' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(popover).toBeHidden();
  await expect(popoverTrigger).toBeFocused();

  await popoverTrigger.click();
  popover = page.getByRole('dialog', { name: 'Account help' });
  // The underlay is inert while the modal popover is open; click through it at the page corner.
  await page.mouse.click(5, 5);
  await expect(popover).toBeHidden();

  const link = page.getByRole('link', { name: 'Learn more' });
  await link.focus();
  await link.press('Space');
  await expect(page).not.toHaveURL(/#learn-more$/);
  await link.press('Enter');
  await expect(page).toHaveURL(/#learn-more$/);

  const clientLink = page.getByRole('link', { name: 'Client-routed settings' });
  await clientLink.click();
  await expect(page).toHaveURL(/\/client-settings$/);

  const disclosure = page.getByRole('button', { name: 'Keyboard help' });
  await disclosure.click();
  await expect(page.getByRole('region', { name: 'Keyboard help' })).toBeVisible();

  const profileTab = page.getByRole('tab', { name: 'Profile' });
  await profileTab.focus();
  await profileTab.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Security' })).toBeFocused();
  await expect(page.getByRole('tabpanel', { name: 'Security' })).toBeVisible();

  const cities = page.getByRole('listbox', { name: 'Favorite city' });
  await cities.focus();
  await cities.press('End');
  await cities.press('Enter');
  await expect(page.getByRole('option', { name: 'Ghent' })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  const environments = page.getByRole('grid', { name: 'Deployment environments' });
  await environments.focus();
  await environments.press('ArrowDown');
  await expect(environments).toHaveAttribute('aria-activedescendant', /preview/);
  await environments.press('Space');
  await expect(page.getByRole('row', { name: /Preview/ })).toHaveAttribute('aria-selected', 'true');
  await environments.press('ArrowRight');
  const previewCheckbox = page.getByRole('checkbox', { name: 'Select Preview' });
  await expect(previewCheckbox).toBeFocused();
  await expect(previewCheckbox).toHaveAttribute('tabindex', '-1');
  await previewCheckbox.press('ArrowRight');
  await expect(page.getByRole('button', { name: 'Deploy preview' })).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(previewCheckbox).toBeFocused();

  const fileTree = page.getByRole('treegrid', { name: 'File browser' });
  await fileTree.focus();
  await fileTree.press('ArrowRight');
  await expect(fileTree).toHaveAttribute('aria-activedescendant', /package/);
  await fileTree.press('F2');
  const openPackage = page.getByRole('button', { name: 'Open package.json' });
  await expect(openPackage).toBeFocused();
  await openPackage.press('Escape');
  await expect(fileTree).toBeFocused();
  await fileTree.press('ArrowLeft');
  await expect(fileTree).toHaveAttribute('aria-activedescendant', /workspace/);
  await fileTree.press('ArrowLeft');
  await expect(page.getByRole('row', { name: 'Workspace' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await expect(page.getByRole('button', { name: 'Open package.json' })).toBeHidden();

  const topics = page.getByRole('grid', { name: 'Topics' });
  await topics.focus();
  await topics.press('ArrowRight');
  await expect(topics).toHaveAttribute('aria-activedescendant', /accessibility/);
  await topics.press('Space');
  await expect(page.getByRole('row', { name: /Accessibility/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await topics.press('Delete');
  await expect(page.getByRole('row', { name: /Accessibility/ })).toBeHidden();
  await expect(topics).toHaveAttribute('aria-activedescendant', /vdom/);

  const contributors = page.getByRole('grid', { name: 'Contributors' });
  await contributors.focus();
  // Focus starts on the first body cell (as in React Aria); move to the Name column header.
  await expect(contributors).toHaveAttribute('aria-activedescendant', /ada/);
  await contributors.press('ArrowRight');
  await contributors.press('ArrowUp');
  await contributors.press('Enter');
  const nameHeader = page.getByRole('columnheader', { name: /Name/ });
  await expect(nameHeader).toHaveAttribute('aria-sort', 'ascending');
  await contributors.press('F2');
  const nameResizer = page.getByRole('slider', { name: 'Resize Name column' });
  await expect(nameResizer).toBeFocused();
  await nameResizer.press('ArrowRight');
  await expect(nameHeader).toHaveCSS('width', '130px');
  await nameResizer.press('Escape');
  await expect(contributors).toBeFocused();
  await contributors.press('ArrowDown');
  await contributors.press('Space');
  await expect(page.getByRole('row', { name: /Ada Lovelace/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await contributors.press('ArrowDown');
  await expect(contributors).toHaveAttribute('aria-activedescendant', /margaret-name/);
  await contributors.press('ArrowRight');
  await contributors.press('F2');
  await expect(page.getByRole('button', { name: 'Open Margaret' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(contributors).toBeFocused();

  const menuTrigger = page.getByRole('button', { name: 'More actions' });
  await menuTrigger.focus();
  await menuTrigger.press('ArrowDown');
  const menu = page.getByRole('menu', { name: 'More actions' });
  await expect(menu).toBeFocused();
  await expect(menu).toHaveAttribute('aria-activedescendant', /rename/);
  await menu.press('ArrowDown');
  await expect(menu).toHaveAttribute('aria-activedescendant', /archive/);
  await menu.press('Escape');
  await expect(menu).toBeHidden();
  await expect(menuTrigger).toBeFocused();

  const submenuTrigger = page.getByRole('menuitem', { name: 'Export submenu' });
  await submenuTrigger.focus();
  await submenuTrigger.press('ArrowRight');
  const submenu = page.getByRole('menu', { name: 'Export submenu' });
  await expect(submenu).toBeVisible();
  await expect(submenu).toBeFocused();
  await submenu.press('ArrowLeft');
  await expect(submenu).toBeHidden();
  await expect(submenuTrigger).toBeFocused();

  const previewTrigger = page.getByRole('link', { name: 'Preview article' });
  await previewTrigger.hover();
  const preview = page.getByRole('dialog', { name: 'Article preview' });
  await expect(preview).toBeVisible();
  await preview.hover();
  await page.waitForTimeout(150);
  await expect(preview).toBeVisible();
  await previewTrigger.focus();
  await previewTrigger.press('Tab');
  const previewAction = page.getByRole('button', { name: 'Read article preview' });
  await expect(previewAction).toBeFocused();
  await previewAction.press('Escape');
  await expect(preview).toBeHidden();
  await expect(previewTrigger).toBeFocused();
});

test('fixture has no automatically detectable accessibility violations', async ({ page }) => {
  test.setTimeout(60_000);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'More actions' }).click();
  expect((await new AxeBuilder({ page }).include('[role="menu"]').analyze()).violations).toEqual(
    [],
  );
  await page.keyboard.press('Escape');

  const tooltipTrigger = page.getByRole('button', { name: 'Copy share link' });
  await tooltipTrigger.focus();
  await expect(page.getByRole('tooltip')).toBeVisible();
  expect((await new AxeBuilder({ page }).include('[role="tooltip"]').analyze()).violations).toEqual(
    [],
  );
  await tooltipTrigger.press('Escape');

  const previewTrigger = page.getByRole('link', { name: 'Preview article' });
  await previewTrigger.hover();
  const preview = page.getByRole('dialog', { name: 'Article preview' });
  await expect(preview).toBeVisible();
  expect((await new AxeBuilder({ page }).include('.preview').analyze()).violations).toEqual([]);
  await previewTrigger.focus();
  await previewTrigger.press('Escape');

  const showNotification = page.getByRole('button', { name: 'Show notification' });
  await showNotification.click();
  const toastRegion = page.getByRole('region', { name: /Notifications/ });
  expect((await new AxeBuilder({ page }).include('.toast-region').analyze()).violations).toEqual(
    [],
  );
  await toastRegion.getByRole('button', { name: 'Close notification' }).click();

  const popoverTrigger = page.getByRole('button', { name: 'Open account help' });
  await popoverTrigger.click();
  const popover = page.getByRole('dialog', { name: 'Account help' });
  await expect(popover).toBeVisible();
  expect((await new AxeBuilder({ page }).include('.popover').analyze()).violations).toEqual([]);
  await page.keyboard.press('Escape');

  const trigger = page.getByRole('button', { name: 'Open preferences' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Preferences' });
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Display name' })).toBeFocused();
  expect((await new AxeBuilder({ page }).include('[role="dialog"]').analyze()).violations).toEqual(
    [],
  );

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();

  const portalTrigger = page.getByRole('button', { name: 'Open portal modal' });
  await portalTrigger.click();
  const portalDialog = page.getByRole('dialog', { name: 'Portal preferences' });
  await expect(portalDialog).toBeVisible();
  await expect(page.locator('[data-overlay-container]').first()).toHaveAttribute(
    'aria-hidden',
    'true',
  );
  expect(
    (await new AxeBuilder({ page }).include('[aria-label="Portal preferences"]').analyze())
      .violations,
  ).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(portalDialog).toBeHidden();
  await expect(portalTrigger).toBeFocused();
});
