import { expect, test } from '@playwright/test';

test.describe('Tool - C# code formatter', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/csharp-code-formatter');
  });

  test('Has correct title', async ({ page }) => {
    await expect(page).toHaveTitle('C# code formatter - IT Tools');
  });

  test('Beautifies C# code by default', async ({ page }) => {
    await page.getByTestId('csharp-input').fill('class A {\nvoid M() {\nint a = 1;\n}\n}');

    await expect(page.getByTestId('csharp-output')).toHaveValue('class A {\n    void M() {\n        int a = 1;\n    }\n}');
  });

  test('Minifies C# code', async ({ page }) => {
    await page.getByTestId('csharp-input').fill('class A {\nvoid M() {\nint a = 1;\n}\n}');
    await page.getByRole('button', { name: 'Minify' }).click();

    await expect(page.getByTestId('csharp-output')).toHaveValue('class A{void M(){int a=1;}}');
  });

  test('Removes comments', async ({ page }) => {
    await page.getByTestId('csharp-input').fill('int a = 1; // comment');
    await page.getByTestId('remove-comments').click();

    await expect(page.getByTestId('csharp-output')).toHaveValue('int a = 1;');
  });

  test('Keeps the input after a reload', async ({ page }) => {
    await page.getByTestId('csharp-input').fill('int a = 1;');

    await page.reload();

    await expect(page.getByTestId('csharp-input')).toHaveValue('int a = 1;');
  });
});
