/** Nothing else is opened: the system would start a program for a file or another scheme. */
export const isWebAddress = (url: unknown): url is string =>
  typeof url === 'string' && /^https?:\/\//i.test(url) && URL.canParse(url);
