import { access, readFile } from 'node:fs/promises';
import path from 'node:path';

import { html, notFound } from './http';

const defaultDistDir = path.resolve(process.cwd(), 'dist');

export async function maybeServeStaticAsset(
  pathname: string,
  distDir = defaultDistDir,
) {
  const normalizedPath = normalizeStaticPath(pathname);
  if (!normalizedPath) {
    return null;
  }

  const absolutePath = path.resolve(distDir, `.${normalizedPath}`);
  if (!absolutePath.startsWith(path.resolve(distDir))) {
    return notFound();
  }

  if (!(await fileExists(absolutePath))) {
    return null;
  }

  const body = await readFile(absolutePath);
  return new Response(body, {
    headers: {
      'content-type': contentTypeForPath(absolutePath),
      'cache-control': normalizedPath.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=300',
    },
  });
}

export async function serveDashboardShell(distDir = defaultDistDir) {
  const indexPath = path.resolve(distDir, 'index.html');
  if (!(await fileExists(indexPath))) {
    return html(
      [
        '<h1>Disco dashboard bundle missing</h1>',
        '<p>The production API expected a built Vite app in <code>dist/</code>.</p>',
        '<p>Run <code>bun run build</code> before starting the Bun API.</p>',
      ].join(''),
      { status: 503 },
    );
  }

  return html(await readFile(indexPath, 'utf8'), {
    headers: {
      'cache-control': 'no-store',
    },
  });
}

export function shouldServeDashboardShell(pathname: string) {
  return !(
    pathname.startsWith('/api/') ||
    pathname.startsWith('/public/') ||
    pathname.startsWith('/changelog/') ||
    pathname === '/widget.js' ||
    hasStaticAssetExtension(pathname)
  );
}

function normalizeStaticPath(pathname: string) {
  if (!hasStaticAssetExtension(pathname) && !pathname.startsWith('/assets/')) {
    return null;
  }

  return pathname === '/' ? '/index.html' : pathname;
}

function hasStaticAssetExtension(pathname: string) {
  return /\.(?:css|js|mjs|map|json|svg|png|jpg|jpeg|webp|ico|woff2?|ttf)$/iu.test(
    pathname,
  );
}

function contentTypeForPath(filePath: string) {
  const extension = path.extname(filePath).toLowerCase();
  switch (extension) {
    case '.css':
      return 'text/css; charset=utf-8';
    case '.js':
    case '.mjs':
      return 'application/javascript; charset=utf-8';
    case '.map':
    case '.json':
      return 'application/json; charset=utf-8';
    case '.svg':
      return 'image/svg+xml';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.webp':
      return 'image/webp';
    case '.ico':
      return 'image/x-icon';
    case '.woff':
      return 'font/woff';
    case '.woff2':
      return 'font/woff2';
    case '.ttf':
      return 'font/ttf';
    default:
      return 'application/octet-stream';
  }
}

async function fileExists(filePath: string) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}
