import type { en } from './en';
import { pl as a } from './part-a-pl';
import { pl as b } from './part-b-pl';
import { pl as c } from './part-c-pl';
import { pl as d } from './part-d-pl';

export const pl: Record<keyof typeof en, string> = {
  'settings.language': 'Język',
  'settings.english': 'English',
  'settings.polish': 'Polski',
  'startup.failed': 'GD Studio: nie udało się uruchomić UI\n{error}',
  ...a, ...b, ...c, ...d,
};
