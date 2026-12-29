import { expect, it } from 'vitest';
import { NAVIGATION } from '@/lib/navigation';
import en from '@/messages/en.json';
import fr from '@/messages/fr.json';

const flat = (o: object, prefix = ''): Record<string, string> =>
  Object.entries(o).reduce((all, [k, v]) => ({ ...all, ...(v && typeof v === 'object' ? flat(v, `${prefix}${k}.`) : { [prefix + k]: String(v) }) }), {});
const F = flat(fr);
const E = flat(en);
// {nom} ou {nom, plural…}, mais pas le texte d'une branche de pluriel : « =0 {aucun} »
const params = (s: string) => [...new Set([...s.matchAll(/(?<!(?:=\d+|one|other)\s*)\{(\w+)\s*[,}]/g)].map((m) => m[1]))].sort();

it('mêmes textes dans les deux langues', () => expect(Object.keys(E).sort()).toEqual(Object.keys(F).sort()));
it('aucun texte vide', () => expect(Object.entries({ ...F, ...E }).filter(([, v]) => !v.trim())).toEqual([]));
it('mêmes variables dans les deux langues', () => {
  for (const k of Object.keys(F)) expect([k, params(E[k])]).toEqual([k, params(F[k])]);
});
it('chaque page du menu a un nom et un titre', () => {
  for (const { label, title } of NAVIGATION) {
    expect(F).toHaveProperty([`navigation.${label}`]);
    expect(F).toHaveProperty([title]);
  }
});
