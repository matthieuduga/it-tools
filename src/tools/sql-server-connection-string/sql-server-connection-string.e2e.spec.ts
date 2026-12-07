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

  test('Switches to Entra ID and hides credentials', async ({ page }) => {
    await page.getByRole('button', { name: 'Entra ID' }).click();

    await expect(page.getByTestId('connection-string')).toHaveValue(/Authentication=Active Directory Default/);
    await expect(page.getByTestId('user-id')).toHaveCount(0);
    await expect(page.getByTestId('password')).toHaveCount(0);
  });

  test('Updates the form when the connection string is edited', async ({ page }) => {
    await page.getByTestId('connection-string').fill('Server=db;Database=shop;Trusted_Connection=yes');

    await expect(page.getByTestId('data-source')).toHaveValue('db');
    await expect(page.getByTestId('initial-catalog')).toHaveValue('shop');
  });

  test('Updates the connection string when the form is edited', async ({ page }) => {
    await page.getByTestId('data-source').fill('other');

    await expect(page.getByTestId('connection-string')).toHaveValue(/Data Source=other/);
  });
});
