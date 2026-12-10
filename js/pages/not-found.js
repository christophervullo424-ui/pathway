/* Not-found page: logo, icons and the disclaimer. */
import { $$ } from '../ui/dom.js';
import { disclaimer } from '../ui/parts.js';
import { startPublicPage } from '../ui/shell.js';

startPublicPage();
for (const el of $$('[data-disclaimer]')) el.replaceWith(disclaimer());
