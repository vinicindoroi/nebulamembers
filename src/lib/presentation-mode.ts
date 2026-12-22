/** Visual privacy only: data and permissions are never changed by this flag. */
export function presentationSearch(search: Record<string, unknown>): { apresentationmode?: true } {
  const value = search["apresentationmode"];
  return Object.prototype.hasOwnProperty.call(search, "apresentationmode") &&
    (value === "" || value === true || value === 1 || value === "1" || value === "true")
    ? { apresentationmode: true }
    : {};
}

export function isPresentationMode(searchStr: string): boolean {
  const params = new URLSearchParams(searchStr);
  return presentationSearch(Object.fromEntries(params)).apresentationmode === true;
}