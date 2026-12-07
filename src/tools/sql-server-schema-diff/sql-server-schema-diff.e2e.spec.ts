import { expect, test } from '@playwright/test';

test.describe('Tool - SQL Server schema diff', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/sql-server-schema-diff');
  });

  test('Has correct title', async ({ page }) => {
    await expect(page).toHaveTitle('SQL Server schema diff - IT Tools');
  });

  test('Reports identical scripts', async ({ page }) => {
    const script = 'CREATE TABLE [dbo].[T] ([Id] int NOT NULL)';
    await page.getByTestId('script-a').fill(script);
    await page.getByTestId('script-b').fill(script);

    await expect(page.getByText('The two scripts are identical (no schema differences detected).')).toBeVisible();
  });

  test('Uses the wide layout', async ({ page }) => {
    const width = await page.locator('.c-card').first().evaluate(element => element.getBoundingClientRect().width);

    expect(width).toBeGreaterThan(600);
  });

  test('Keeps both scripts after a reload', async ({ page }) => {
    await page.getByTestId('script-a').fill('CREATE TABLE [dbo].[A] ([Id] int)');
    await page.getByTestId('script-b').fill('CREATE TABLE [dbo].[B] ([Id] int)');

    await page.reload();

    await expect(page.getByTestId('script-a')).toHaveValue('CREATE TABLE [dbo].[A] ([Id] int)');
    await expect(page.getByTestId('script-b')).toHaveValue('CREATE TABLE [dbo].[B] ([Id] int)');
  });

  test('Compares two table scripts', async ({ page }) => {
    await page.getByTestId('script-a').fill('CREATE TABLE [dbo].[Users] ([Id] int NOT NULL, [Name] nvarchar(50) NULL)');
    await page.getByTestId('script-b').fill('CREATE TABLE [dbo].[Users] ([Id] int NOT NULL, [Name] nvarchar(100) NOT NULL, [Email] nvarchar(255) NULL)');

    await page.getByText('dbo.Users (3)').click();

    await expect(page.getByText('nvarchar(50)')).toBeVisible();
    await expect(page.getByText('nvarchar(100)')).toBeVisible();
    await expect(page.getByText('+ Email')).toBeVisible();
  });
});
