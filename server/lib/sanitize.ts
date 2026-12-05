import sanitize from 'sanitize-html';

function clean(html: string, options: sanitize.IOptions): string {
  return sanitize(html, options).replaceAll('&amp;', '&');
}

export const stripHtml = (html: string) =>
  clean(html, { allowedTags: [], allowedAttributes: {} });

// The client renders the info as HTML, so only plain links are allowed
export const allowLinks = (html: string) =>
  clean(html, {
    allowedTags: ['a'],
    allowedAttributes: { a: ['href', 'target'] },
  });
