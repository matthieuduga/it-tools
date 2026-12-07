import { defineTool } from '../tool';
import { translate } from '@/plugins/i18n.plugin';
import DatabaseIcon from '~icons/mdi/database';

export const tool = defineTool({
  name: translate('tools.sql-server-connection-string.title'),
  path: '/sql-server-connection-string',
  description: translate('tools.sql-server-connection-string.description'),
  keywords: ['sql', 'server', 'connection', 'string', 'mssql', 'database', 'entity', 'framework', 'ef', 'ado.net', 'sqlclient', 'integrated', 'security', 'windows', 'authentication', 'entra', 'azure', 'active', 'directory', 'password', 'trusted'],
  component: () => import('./sql-server-connection-string.vue'),
  icon: DatabaseIcon,
  createdAt: new Date('2026-12-07'),
});
