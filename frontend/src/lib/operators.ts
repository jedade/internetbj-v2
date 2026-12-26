/**
 * Opérateurs et FAI béninois : reconnaissance à partir du nom de réseau renvoyé par la
 * géolocalisation IP (ipapi.co : champs isp / org), et indicateurs ARCEP correspondants.
 * Pour ajouter un FAI : une ligne ici, avec le code de son indicateur (catalogue v2).
 */
export type OperatorKind = 'mobile' | 'fixe';

export interface Operator {
  key: string;
  name: string;
  match: RegExp;
  kind: OperatorKind;
  /** abonnements de l'opérateur et total du marché correspondant */
  subs: string;
  total: string;
  /** trafic data de l'opérateur (opérateurs mobiles) */
  traffic?: string;
}

export const OPERATORS: Operator[] = [
  { key: 'mtn', name: 'MTN Bénin', match: /\bmtn\b|spacetel/i, kind: 'mobile', subs: 'mi_mtn', total: 'mi_total', traffic: 'td_mtn' },
  { key: 'moov', name: 'Moov Africa Bénin', match: /moov|etisalat|atlantique telecom/i, kind: 'mobile', subs: 'mi_moov', total: 'mi_total', traffic: 'td_moov' },
  { key: 'celtiis', name: 'Celtiis (SBIN)', match: /celtiis|\bsbin\b|soci[eé]t[eé] b[eé]ninoise d.infrastructures|b[eé]nin ?t[eé]l[eé]com/i, kind: 'mobile', subs: 'mi_celtiis', total: 'mi_total', traffic: 'td_celtiis' },
  { key: 'isocel', name: 'ISOCEL', match: /isocel/i, kind: 'fixe', subs: 'fai_isocel', total: 'fixe_total' },
  { key: 'starlink', name: 'Starlink', match: /starlink|spacex/i, kind: 'fixe', subs: 'fai_starlink', total: 'fixe_total' },
  { key: 'gva', name: 'GVA Bénin (CanalBox)', match: /\bgva\b|canalbox|vivendi africa/i, kind: 'fixe', subs: 'fai_gva_benin', total: 'fixe_total' },
  { key: 'oti', name: 'OTI', match: /\boti\b|open telecom/i, kind: 'fixe', subs: 'fai_oti', total: 'fixe_total' },
  { key: 'jeny', name: 'Jeny SAS', match: /\bjeny\b/i, kind: 'fixe', subs: 'fai_jeny_sas', total: 'fixe_total' },
  { key: 'euphorbia', name: 'Euphorbia', match: /euphorbia/i, kind: 'fixe', subs: 'fai_euphorbia', total: 'fixe_total' },
  { key: 'sudtel', name: 'Sud Telecoms', match: /sud ?telecom/i, kind: 'fixe', subs: 'fai_sud_telecoms', total: 'fixe_total' },
  { key: 'firstnet', name: 'FirstNet', match: /first ?net/i, kind: 'fixe', subs: 'fai_firstnet', total: 'fixe_total' },
  { key: 'adsolutions', name: 'AD Solutions', match: /ad ?solutions/i, kind: 'fixe', subs: 'fai_ad_solutions', total: 'fixe_total' },
  { key: 'sipi', name: 'SIPI-Bénin', match: /\bsipi\b/i, kind: 'fixe', subs: 'fai_sipi_benin', total: 'fixe_total' },
  { key: 'wura', name: 'Wura Plus', match: /wura/i, kind: 'fixe', subs: 'fai_wura_plus', total: 'fixe_total' },
  { key: 'dataneo', name: 'Dataneo', match: /dataneo/i, kind: 'fixe', subs: 'fai_dataneo', total: 'fixe_total' },
  { key: 'abc', name: 'ABC Corporation', match: /abc corp/i, kind: 'fixe', subs: 'fai_abc_corporation', total: 'fixe_total' },
];

export function detectOperator(...names: (string | undefined)[]): Operator | null {
  const text = names.filter(Boolean).join(' ');
  return OPERATORS.find((o) => o.match.test(text)) ?? null;
}
