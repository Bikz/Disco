import { createHash } from 'node:crypto';
import type { ConvexHttpClient } from 'convex/browser';
import type { CloudSnapshot } from '../core/cloud-store';
import {
  buildHostedSurfaceModel,
  buildWidgetSurfaceModel,
} from '../core/output';
import type { PublicArtifactKind } from '../core/types';
import { buildPublishedFeed } from './api-security';
import { convexMutation, convexRefs } from './convex';

export async function syncPublicArtifacts(
  client: ConvexHttpClient,
  snapshot: CloudSnapshot,
  baseUrl: string,
) {
  const workspaceSlug = snapshot.viewer.workspace.slug;
  const projectSlug = snapshot.project.slug;
  const hostedChannel = snapshot.project.channels.find(
    (channel) => channel.kind === 'hosted-page',
  );
  const hostedHost =
    hostedChannel?.customDomain ||
    (hostedChannel?.subdomain
      ? `${hostedChannel.subdomain}.disco.page`
      : undefined);
  const publishedAt =
    snapshot.writeback?.publishedAt ??
    snapshot.feed.project.publishedAt ??
    new Date().toISOString();
  const updatedAt = new Date().toISOString();
  const artifacts = buildPublishedArtifactBodies(snapshot, baseUrl);

  await upsertArtifact(client, {
    workspaceId: snapshot.project.workspace.id,
    projectId: snapshot.project.id,
    kind: 'hosted-page',
    path: `/changelog/${workspaceSlug}/${projectSlug}`,
    contentType: 'text/html; charset=utf-8',
    body: artifacts.page.body,
    etag: artifacts.page.etag,
    publishedAt,
    updatedAt,
    host: hostedHost,
    customDomain: hostedChannel?.customDomain,
    domainStatus: hostedChannel?.domainStatus,
  });
  await upsertArtifact(client, {
    workspaceId: snapshot.project.workspace.id,
    projectId: snapshot.project.id,
    kind: 'feed-json',
    path: `/public/${workspaceSlug}/${projectSlug}/feed.json`,
    contentType: 'application/json; charset=utf-8',
    body: artifacts.feed.body,
    etag: artifacts.feed.etag,
    publishedAt,
    updatedAt,
    customDomain: hostedChannel?.customDomain,
    domainStatus: hostedChannel?.domainStatus,
  });
  await upsertArtifact(client, {
    workspaceId: snapshot.project.workspace.id,
    projectId: snapshot.project.id,
    kind: 'widget-json',
    path: `/public/${workspaceSlug}/${projectSlug}/widget.json`,
    contentType: 'application/json; charset=utf-8',
    body: artifacts.widget.body,
    etag: artifacts.widget.etag,
    publishedAt,
    updatedAt,
    customDomain: hostedChannel?.customDomain,
    domainStatus: hostedChannel?.domainStatus,
  });
  await upsertArtifact(client, {
    workspaceId: snapshot.project.workspace.id,
    projectId: snapshot.project.id,
    kind: 'widget-script',
    path: '/widget.js',
    contentType: 'application/javascript; charset=utf-8',
    body: artifacts.widgetScript.body,
    etag: artifacts.widgetScript.etag,
    publishedAt,
    updatedAt,
    customDomain: hostedChannel?.customDomain,
    domainStatus: hostedChannel?.domainStatus,
  });
}

export function buildPublishedArtifactBodies(
  snapshot: CloudSnapshot,
  baseUrl: string,
) {
  const workspaceSlug = snapshot.viewer.workspace.slug;
  const projectSlug = snapshot.project.slug;
  const publishedFeed = buildPublishedFeed(snapshot);
  const hostedChannel = snapshot.project.channels.find(
    (channel) => channel.kind === 'hosted-page',
  );
  const hosted = buildHostedSurfaceModel(
    publishedFeed,
    undefined,
    hostedChannel,
  );
  const feedPath = `/public/${workspaceSlug}/${projectSlug}/feed.json`;
  const pageBody = buildHostedPageHtml(
    publishedFeed,
    hosted.hero.title,
    hosted.hero.summary,
    feedPath,
  );
  const feedBody = JSON.stringify(publishedFeed);
  const widgetBody = JSON.stringify(buildWidgetSurfaceModel(publishedFeed));
  const widgetScriptBody = buildWidgetLoaderScript(baseUrl);

  return {
    page: createArtifactContent(pageBody),
    feed: createArtifactContent(feedBody),
    widget: createArtifactContent(widgetBody),
    widgetScript: createArtifactContent(widgetScriptBody),
  };
}

export function buildWidgetLoaderScript(baseUrl: string) {
  return `(function(){const script=document.currentScript;const workspace=script?.dataset?.discoWorkspace;const project=script?.dataset?.discoProject;const combined=project&&!workspace?project.split('/'):null;const workspaceSlug=workspace||combined?.[0];const projectSlug=workspace?project:combined?.[1];if(!workspaceSlug||!projectSlug)return;const target=document.createElement('div');target.className='disco-widget';script.parentNode?.insertBefore(target,script);const card=document.createElement('div');card.style.fontFamily='ui-sans-serif,system-ui';card.style.padding='16px';card.style.border='1px solid #dce7ef';card.style.borderRadius='16px';card.style.background='#fff';card.style.color='#0b1b24';target.appendChild(card);fetch('${baseUrl}/public/'+workspaceSlug+'/'+projectSlug+'/widget.json').then(function(r){return r.json()}).then(function(payload){card.replaceChildren();const title=document.createElement('strong');title.textContent=payload.project+' updates';card.appendChild(title);const subtitle=document.createElement('p');subtitle.style.margin='8px 0 0';subtitle.textContent=payload.latest?.[0]?.summary||('Latest '+payload.count+' changelog entries are available.');card.appendChild(subtitle);if(Array.isArray(payload.latest)&&payload.latest.length>0){const list=document.createElement('ul');list.style.margin='12px 0 0';list.style.padding='0 0 0 18px';payload.latest.slice(0,3).forEach(function(entry){const item=document.createElement('li');item.textContent=entry.title;list.appendChild(item)});card.appendChild(list)}}).catch(function(){card.replaceChildren('Unable to load Disco widget.')})})();`;
}

export function buildHostedPageHtml(
  feed: CloudSnapshot['feed'],
  title: string,
  summary: string,
  feedUrl: string,
) {
  const entriesMarkup =
    feed.entries.length > 0
      ? feed.entries
          .slice(0, 20)
          .map(
            (entry) => `<article class="entry">
        <div class="entry__meta">${escapeHtml(entry.dayTitle ?? entry.shippedAt.slice(0, 10))}</div>
        <h2>${escapeHtml(entry.title)}</h2>
        <p>${escapeHtml(entry.summary)}</p>
      </article>`,
          )
          .join('\n')
      : '<div class="card"><strong>No published updates yet.</strong><p>This changelog will populate after the first approved Disco publish.</p></div>';
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)} · ${escapeHtml(feed.project.name)}</title>
    <meta name="description" content="${escapeHtml(summary)}" />
    <style>
      body { font-family: ui-sans-serif, system-ui, sans-serif; background: #08141b; color: #f5fbff; margin: 0; padding: 48px 24px; }
      main { max-width: 880px; margin: 0 auto; }
      a { color: #7fe7ff; }
      .eyebrow { text-transform: uppercase; letter-spacing: 0.12em; font-size: 12px; opacity: 0.7; }
      .card { background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.08); border-radius: 20px; padding: 24px; margin-top: 24px; }
      .entries { display: grid; gap: 16px; margin-top: 24px; }
      .entry { background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); border-radius: 18px; padding: 20px; }
      .entry__meta { font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.7; margin-bottom: 8px; }
      h2 { margin: 0 0 10px; font-size: 20px; }
      p { line-height: 1.6; }
    </style>
  </head>
  <body>
    <main>
      <div class="eyebrow">Disco hosted changelog</div>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(summary)}</p>
      <div class="card">
        <strong>Public feed</strong>
        <p><a href="${feedUrl}">${feedUrl}</a></p>
      </div>
      <section class="entries">${entriesMarkup}</section>
    </main>
  </body>
</html>`;
}

function createArtifactContent(body: string) {
  return {
    body,
    etag: createHash('sha256').update(body).digest('hex'),
  };
}

async function upsertArtifact(
  client: ConvexHttpClient,
  input: {
    workspaceId: string;
    projectId: string;
    kind: PublicArtifactKind;
    path: string;
    contentType: string;
    body: string;
    etag: string;
    publishedAt: string;
    updatedAt: string;
    host?: string;
    customDomain?: string;
    domainStatus?: CloudSnapshot['project']['channels'][number]['domainStatus'];
  },
) {
  await convexMutation(client, convexRefs.upsertPublicArtifact, input);
}

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
