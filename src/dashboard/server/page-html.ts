export function pageHtml(token: string, serverCopies: boolean): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="msg-homes-token" content="${token}">${serverCopies ? '\n<meta name="msg-homes-copy" content="server">' : ''}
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
