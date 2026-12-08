import { defineTool } from '../tool';
import { translate } from '@/plugins/i18n.plugin';
import LanguageCSharpIcon from '~icons/mdi/language-csharp';

export const tool = defineTool({
  name: translate('tools.csharp-code-formatter.title'),
  path: '/csharp-code-formatter',
  description: translate('tools.csharp-code-formatter.description'),
  keywords: ['c#', 'csharp', 'dotnet', '.net', 'code', 'formatter', 'beautify', 'minify', 'comments', 'region', 'clean', 'indent'],
  component: () => import('./csharp-code-formatter.vue'),
  icon: LanguageCSharpIcon,
  createdAt: new Date('2026-12-07'),
});
