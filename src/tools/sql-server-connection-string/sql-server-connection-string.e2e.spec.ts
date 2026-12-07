import { expect, test } from '@playwright/test';

test.describe('Tool - SQL Server connection string', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/sql-server-connection-string');
  });

  test('Has correct title', async ({ page }) => {
    await expect(page).toHaveTitle('SQL Server connection string - IT Tools');
  });

  test('Uses Windows authentication by default', async ({ page }) => {
    await expect(page.getByTestId('connection-string')).toHaveValue(/Integrated Security=True/);
    await expect(page.getByTestId('user-id')).toHaveCount(0);
    await expect(page.getByTestId('password')).toHaveCount(0);
  });

  test('Switches to SQL authentication and exposes credentials', async ({ page }) => {
    await page.getByRole('button', { name: 'SQL login' }).click();
    await page.getByTestId('user-id').fill('sa');
    await page.getByTestId('password').fill('secret');

    const connectionString = page.getByTestId('connection-string');
    await expect(connectionString).toHaveValue(/User ID=sa/);
    await expect(connectionString).toHaveValue(/Password=secret/);
    await expect(connectionString).not.toHaveValue(/Integrated Security/);
  });

  test('Decodes a connection string', async ({ page }) => {
    await page.getByTestId('decode-input').fill('Server=db;Database=shop;Trusted_Connection=yes');

    await expect(page.getByText('Data Source', { exact: true })).toBeVisible();
    await expect(page.getByText('Windows (Integrated Security)')).toBeVisible();
  });
});
