import { describe, expect, it } from 'vitest';
import { compareSchemas, parseSqlServerSchema } from './sql-server-schema-diff.service';

function parse(script: string) {
  return parseSqlServerSchema(script);
}

function findTable(script: string, name: string) {
  const { tables } = parse(script);
  return tables.find(table => table.name.toLowerCase() === name.toLowerCase());
}

const usersScript = `
USE [MyDb]
GO
/****** Object:  Table [dbo].[Users]    Script Date: 01/12/2026 10:00:00 ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE TABLE [dbo].[Users](
  [Id] [int] IDENTITY(1,1) NOT NULL,
  [Name] [nvarchar](100) NOT NULL,
  [Email] [nvarchar](255) NULL,
  [CreatedAt] [datetime2](7) NOT NULL CONSTRAINT [DF_Users_CreatedAt] DEFAULT (getdate()),
  [Status] [tinyint] NOT NULL CONSTRAINT [DF_Users_Status] DEFAULT ((0)),
 CONSTRAINT [PK_Users] PRIMARY KEY CLUSTERED 
(
  [Id] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF) ON [PRIMARY]
) ON [PRIMARY]
GO
ALTER TABLE [dbo].[Users] ADD CONSTRAINT [DF_Users_Status] DEFAULT ((0)) FOR [Status]
GO
CREATE NONCLUSTERED INDEX [IX_Users_Email] ON [dbo].[Users] ([Email] ASC) INCLUDE ([Name]) WHERE [Email] IS NOT NULL
GO
`;

describe('sql-server-schema-diff', () => {
  describe('parseSqlServerSchema', () => {
    it('parses columns, defaults, primary key and indexes from an SSMS script', () => {
      const table = findTable(usersScript, 'dbo.Users');

      expect(table).toBeDefined();
      expect(table?.columns.map(column => column.name)).toEqual(['Id', 'Name', 'Email', 'CreatedAt', 'Status']);

      const id = table?.columns.find(column => column.name === 'Id');
      expect(id).toMatchObject({ type: 'int', isNullable: false, identity: '1,1' });

      const email = table?.columns.find(column => column.name === 'Email');
      expect(email).toMatchObject({ type: 'nvarchar(255)', isNullable: true });

      const createdAt = table?.columns.find(column => column.name === 'CreatedAt');
      expect(createdAt?.defaultExpression).toBe('(getdate())');
      expect(createdAt?.defaultConstraintName).toBe('DF_Users_CreatedAt');

      const primaryKey = table?.constraints.find(constraint => constraint.name === 'PK_Users');
      expect(primaryKey?.kind).toBe('PRIMARY KEY');
      expect(primaryKey?.definition).toContain('PRIMARY KEY CLUSTERED');
      expect(primaryKey?.definition).toContain('[Id] ASC');

      const index = table?.indexes.find(item => item.name === 'IX_Users_Email');
      expect(index?.definition).toBe('NONCLUSTERED (Email ASC) INCLUDE (Name) WHERE [Email] IS NOT NULL');
    });

    it('parses multiple tables, schema-less names, quoted identifiers and column collation', () => {
      const script = `
CREATE TABLE [dbo].[My Table] (
  [My Column] [nvarchar](50) COLLATE [Latin1_General_CI_AS] NULL
);
CREATE TABLE Tasks ([Id] int NOT NULL);
`;
      const { tables } = parse(script);

      expect(tables).toHaveLength(2);
      expect(tables[0].name).toBe('dbo.My Table');
      expect(tables[0].columns[0].name).toBe('My Column');
      expect(tables[0].columns[0].collation).toBe('Latin1_General_CI_AS');
      expect(tables[1].name).toBe('Tasks');
    });

    it('ignores comments and keeps keyword-like text inside string literals', () => {
      const script = `
-- CREATE TABLE [dbo].[Fake] ([Id] int);
/* ALTER TABLE [dbo].[Fake] ADD CONSTRAINT [X] PRIMARY KEY ([Id]); */
CREATE TABLE [dbo].[Real] (
  [Text] [nvarchar](100) DEFAULT ('-- not a comment; CREATE TABLE x'),
  [Note] [nvarchar](50) DEFAULT ('GO')
);
`;
      const { tables } = parse(script);

      expect(tables).toHaveLength(1);
      expect(tables[0].name).toBe('dbo.Real');
      expect(tables[0].columns[0].defaultExpression).toBe('(\'-- not a comment; CREATE TABLE x\')');
      expect(tables[0].columns[1].defaultExpression).toBe('(\'GO\')');
    });

    it('parses ALTER TABLE constraints with WITH CHECK', () => {
      const script = `
CREATE TABLE [dbo].[Child] ([Id] int NOT NULL, [ParentId] int NULL);
ALTER TABLE [dbo].[Child] WITH CHECK ADD CONSTRAINT [FK_Child_Parent] FOREIGN KEY([ParentId])
REFERENCES [dbo].[Parent] ([Id])
`;
      const table = findTable(script, 'dbo.Child');
      const foreignKey = table?.constraints.find(constraint => constraint.name === 'FK_Child_Parent');

      expect(foreignKey?.kind).toBe('FOREIGN KEY');
      expect(foreignKey?.definition).toContain('FOREIGN KEY([ParentId])');
    });

    it('parses computed columns and inline primary keys', () => {
      const script = `
CREATE TABLE [dbo].[People] (
  [First] [nvarchar](50) NULL,
  [Last] [nvarchar](50) NULL,
  [FullName] AS (concat([First], ' ', [Last])) PERSISTED,
  [Id] [int] IDENTITY(1,1) NOT NULL PRIMARY KEY
);
`;
      const table = findTable(script, 'dbo.People');

      expect(table?.columns.find(column => column.name === 'FullName')).toMatchObject({
        computedExpression: '(concat([First], \' \', [Last]))',
        isPersisted: true,
      });
      expect(table?.constraints.some(constraint => constraint.kind === 'PRIMARY KEY')).toBe(true);
    });
  });

  describe('compareSchemas', () => {
    it('reports no difference for identical scripts', () => {
      const comparison = compareSchemas(parse(usersScript), parse(usersScript));

      expect(comparison.differenceCount).toBe(0);
      expect(comparison.tableCount).toBe(1);
    });

    it('reports columns added, removed and changed', () => {
      const a = 'CREATE TABLE [dbo].[T] ([Id] int NOT NULL, [Name] nvarchar(50) NULL, [Age] int NULL, [Code] varchar(10) NOT NULL DEFAULT (\'x\'))';
      const b = 'CREATE TABLE [dbo].[T] ([Id] bigint NOT NULL, [Name] nvarchar(100) NOT NULL, [Code] varchar(10) NOT NULL DEFAULT ((\'x\')), [Email] nvarchar(255) NULL)';
      const comparison = compareSchemas(parse(a), parse(b));
      const table = comparison.tables[0];

      expect(table.columnsOnlyInA.map(column => column.name)).toEqual(['Age']);
      expect(table.columnsOnlyInB.map(column => column.name)).toEqual(['Email']);

      const idChange = table.changedColumns.find(column => column.name === 'Id');
      expect(idChange?.changes.map(change => change.property)).toEqual(['type']);
      expect(idChange?.changes[0]).toMatchObject({ valueA: 'int', valueB: 'bigint' });

      const nameChange = table.changedColumns.find(column => column.name === 'Name');
      expect(nameChange?.changes.map(change => change.property)).toEqual(['type', 'nullability']);

      // DEFAULT ('x') and DEFAULT (('x')) are equivalent
      expect(table.changedColumns.find(column => column.name === 'Code')).toBeUndefined();
    });

    it('reports changed default constraint names', () => {
      const a = 'CREATE TABLE [dbo].[T] ([Status] int NOT NULL CONSTRAINT [DF_A] DEFAULT ((0)))';
      const b = 'CREATE TABLE [dbo].[T] ([Status] int NOT NULL CONSTRAINT [DF_B] DEFAULT ((0)))';
      const table = compareSchemas(parse(a), parse(b)).tables[0];
      const changes = table.changedColumns[0].changes;

      expect(changes.map(change => change.property)).toEqual(['defaultConstraint']);
      expect(changes[0]).toMatchObject({ valueA: 'DF_A', valueB: 'DF_B' });
    });

    it('reports changed indexes', () => {
      const a = 'CREATE TABLE [dbo].[T] ([Id] int NOT NULL, [Email] nvarchar(100) NULL); CREATE INDEX [IX_T_Email] ON [dbo].[T] ([Email] ASC)';
      const b = 'CREATE TABLE [dbo].[T] ([Id] int NOT NULL, [Email] nvarchar(100) NULL); CREATE NONCLUSTERED INDEX [IX_T_Email] ON [dbo].[T] ([Email] DESC) INCLUDE ([Id])';
      const table = compareSchemas(parse(a), parse(b)).tables[0];

      expect(table.indexes).toHaveLength(1);
      expect(table.indexes[0].changed).toBe(true);
      expect(table.indexes[0].a?.definition).toBe('(Email ASC)');
      expect(table.indexes[0].b?.definition).toBe('NONCLUSTERED (Email DESC) INCLUDE (Id)');
    });

    it('reports tables only in one script', () => {
      const a = 'CREATE TABLE [dbo].[T1] ([Id] int); CREATE TABLE [dbo].[T2] ([Id] int);';
      const b = 'CREATE TABLE [dbo].[T2] ([Id] int); CREATE TABLE [dbo].[T3] ([Id] int);';
      const comparison = compareSchemas(parse(a), parse(b));

      expect(comparison.tablesOnlyInA.map(table => table.name)).toEqual(['dbo.T1']);
      expect(comparison.tablesOnlyInB.map(table => table.name)).toEqual(['dbo.T3']);
      expect(comparison.tables.map(table => table.name)).toEqual(['dbo.T2']);
    });

    it('matches tables by short name when the schema is omitted', () => {
      const a = 'CREATE TABLE [dbo].[Tasks] ([Id] int NOT NULL)';
      const b = 'CREATE TABLE Tasks ([Id] bigint NOT NULL)';
      const comparison = compareSchemas(parse(a), parse(b));

      expect(comparison.tablesOnlyInA).toHaveLength(0);
      expect(comparison.tablesOnlyInB).toHaveLength(0);
      expect(comparison.tables).toHaveLength(1);
      expect(comparison.tables[0].name).toBe('dbo.Tasks ↔ Tasks');
      expect(comparison.tables[0].changedColumns[0].changes[0].property).toBe('type');
    });
  });
});
