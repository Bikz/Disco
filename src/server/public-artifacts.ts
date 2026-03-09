import { createHash } from 'node:crypto';
import type { ConvexHttpClient } from 'convex/browser';
import type { CloudSnapshot } from '../core/cloud-store';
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
  const widgetScriptEtag = createHash('sha256')
    .update(buildWidgetLoaderScript(baseUrl))
    .digest('hex');

  await convexMutation(client, convexRefs.upsertPublicArtifact, {
    workspaceId: snapshot.project.workspace.id,
    projectId: snapshot.project.id,
    kind: 'hosted-page',
    path: `/changelog/${workspaceSlug}/${projectSlug}`,
    contentType: 'text/html; charset=utf-8',
    publishedAt,
    updatedAt,
    host: hostedHost,
    customDomain: hostedChannel?.customDomain,
    domainStatus: hostedChannel?.domainStatus,
  });
  await convexMutation(client, convexRefs.upsertPublicArtifact, {
    workspaceId: snapshot.project.workspace.id,
    projectId: snapshot.project.id,
    kind: 'feed-json',
    path: `/public/${workspaceSlug}/${projectSlug}/feed.json`,
    contentType: 'application/json; charset=utf-8',
    publishedAt,
    updatedAt,
    customDomain: hostedChannel?.customDomain,
    domainStatus: hostedChannel?.domainStatus,
  });
  await convexMutation(client, convexRefs.upsertPublicArtifact, {
    workspaceId: snapshot.project.workspace.id,
    projectId: snapshot.project.id,
    kind: 'widget-json',
    path: `/public/${workspaceSlug}/${projectSlug}/widget.json`,
    contentType: 'application/json; charset=utf-8',
    publishedAt,
    updatedAt,
    customDomain: hostedChannel?.customDomain,
    domainStatus: hostedChannel?.domainStatus,
  });
  await convexMutation(client, convexRefs.upsertPublicArtifact, {
    workspaceId: snapshot.project.workspace.id,
    projectId: snapshot.project.id,
    kind: 'widget-script',
    path: '/widget.js',
    contentType: 'application/javascript; charset=utf-8',
    etag: widgetScriptEtag,
    publishedAt,
    updatedAt,
    customDomain: hostedChannel?.customDomain,
    domainStatus: hostedChannel?.domainStatus,
  });
}

export function buildWidgetLoaderScript(baseUrl: string) {
  return `(function(){const script=document.currentScript;const workspace=script?.dataset?.discoWorkspace;const project=script?.dataset?.discoProject;const combined=project&&!workspace?project.split('/'):null;const workspaceSlug=workspace||combined?.[0];const projectSlug=workspace?project:combined?.[1];if(!workspaceSlug||!projectSlug)return;const target=document.createElement('div');target.className='disco-widget';script.parentNode?.insertBefore(target,script);fetch('${baseUrl}/public/'+workspaceSlug+'/'+projectSlug+'/widget.json').then(function(r){return r.json()}).then(function(payload){target.innerHTML='<div style="font-family:ui-sans-serif,system-ui;padding:16px;border:1px solid #dce7ef;border-radius:16px;background:#fff;color:#0b1b24"><strong>'+payload.title+'</strong><p style="margin:8px 0 0">'+payload.subtitle+'</p></div>'}).catch(function(){target.innerHTML='<div style="font-family:ui-sans-serif,system-ui;padding:16px;border:1px solid #dce7ef;border-radius:16px;background:#fff;color:#0b1b24">Unable to load Disco widget.</div>'})})();`;
}
