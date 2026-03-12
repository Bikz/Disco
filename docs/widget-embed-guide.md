# Widget and Embed Guide

Disco exposes two public integration surfaces:

- feed JSON
- widget payload JSON

## Feed JSON

The default artifact is `src/data/generated-updates.json`.

Use it directly in your own frontend, or transform it into whatever changelog UI
your product needs.

## Widget Payload

`buildWidgetSurfaceModel()` returns a compact payload:

- `project`
- `count`
- `latest[]`

This keeps embeds small and stable.

## Local Snippet Pattern

```html
<script async src="/widget.js" data-disco-project="acme"></script>
```

Managed hosted widget delivery belongs to Disco Cloud, but the widget contract
itself is public and stable.
