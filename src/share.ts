/** Hosted links can follow the controls. An offline file cannot safely
 * rewrite its query in every browser, so leave the address alone there. */
export function shareParameter(key: string, value: string | null) {
  if (!/^https?:$/.test(location.protocol) || window.origin === "null") return;
  const url = new URL(location.href);
  if (value === null) url.searchParams.delete(key);
  else url.searchParams.set(key, value);
  history.replaceState(history.state, "", url);
}
