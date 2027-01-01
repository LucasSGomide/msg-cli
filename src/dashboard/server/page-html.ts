/** `given` is the address of another device that the page may be opened at. */
export function pageHtml(token: string, serverCopies: boolean, given?: string): string {
  const content = given?.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="msg-homes-token" content="${token}">${serverCopies ? '\n<meta name="msg-homes-copy" content="server">' : ''}${content ? `\n<meta name="msg-homes-origin" content="${content}">` : ''}
<title>Msg homes</title>
<link rel="stylesheet" href="/page.css">
</head>
<body>
<main id="app"></main>
<script type="module" src="/page.js"></script>
</body>
</html>
`;
}
