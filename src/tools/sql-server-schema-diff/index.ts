import { defineTool } from '../tool';
import { translate } from '@/plugins/i18n.plugin';
import TableIcon from '~icons/mdi/table';

export const tool = defineTool({
  name: translate('tools.sql-server-schema-diff.title'),
  path: '/sql-server-schema-diff',
  description: translate('tools.sql-server-schema-diff.description'),
  keywords: ['sql', 'server', 'schema', 'diff', 'compare', 'table', 'columns', 'index', 'constraint', 'ssms', 'create', 'migration', 'database'],
  component: () => import('./sql-server-schema-diff.vue'),
  icon: TableIcon,
  maxWidth: 1200,
  createdAt: new Date('2026-12-07'),
});
