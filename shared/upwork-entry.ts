export const UPWORK_FIELDS = [
  ['job_post_link', 'Job Post Link'], ['job_post_title', 'Job Post Title'],
  ['payment_model', 'Payment model'],
  ['rate', 'Rate($)'], ['profile', 'Profile'], ['boost', 'Boost'],
  ['connects', 'Connects'], ['country', 'Country'], ['cover_letter', 'Cover Letter'],
  ['view', 'View'], ['view_date', 'View Date'], ['lead', 'Lead'],
  ['meeting_date', 'Meeting Date'], ['comments', 'Comments']
] as const;
export type UpworkEntry = {
  job_post_link: string; job_post_title: string; rate: number | null;
  payment_model: '' | 'fixed' | 'hourly';
  profile: string; boost: number | null; connects: number | null;
  country: string; cover_letter: string; view: '' | 'yes' | 'no';
  view_date: string; lead: '' | 'yes' | 'no'; meeting_date: string; comments: string;
};
export const isUpwork = (category: string) => /\bupwork\b/i.test(category);
export function readUpworkEntry(value: unknown): UpworkEntry {
  const empty: UpworkEntry = { job_post_link: '', job_post_title: '', payment_model: '', rate: null, profile: '', boost: null, connects: null, country: '', cover_letter: '', view: '', view_date: '', lead: '', meeting_date: '', comments: '' };
  try { return { ...empty, ...(typeof value === 'string' ? JSON.parse(value || '{}') : value || {}) }; }
  catch { return empty; }
}
export function upworkExportValues(value: unknown) {
  const entry = readUpworkEntry(value);
  return UPWORK_FIELDS.map(([key]) => key === 'payment_model' ? entry[key] === 'fixed' ? 'Fixed payment' : entry[key] === 'hourly' ? 'Hourly payment' : '' : entry[key] === 'yes' ? 'Yes' : entry[key] === 'no' ? 'No' : entry[key] ?? '');
}
export function upworkSummary(value: unknown) {
  const values = upworkExportValues(value);
  return UPWORK_FIELDS.flatMap(([, label], i) => values[i] !== '' ? [`${label}: ${values[i]}`] : []).join('; ');
}
