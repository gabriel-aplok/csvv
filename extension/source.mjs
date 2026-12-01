export const FILE_SCHEME = 'file';
export const CSV_SUFFIX = /\.csv$/i;

export function localCsv(value) {
  const url = URL.parse(value);
  if (url?.protocol !== `${FILE_SCHEME}:`) return null;

  const encodedName = url.pathname.split('/').at(-1);
  if (!CSV_SUFFIX.test(encodedName)) return null;

  url.hash = '';
  url.search = '';
  let name;
  try {
    name = decodeURIComponent(encodedName);
  } catch (error) {
    if (!(error instanceof URIError)) throw error;
    name = encodedName;
  }
  return { url: url.href, name };
}
