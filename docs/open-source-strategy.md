# Disco Open-Source Strategy

## Summary

Disco is an open-core product.

The public repo contains the changelog engine, schemas, and CLI that teams can
run locally or in CI. Disco Cloud stays private and contains the hosted review,
publish, auth, billing, analytics, and delivery runtime.

## Public

- deterministic changelog generation
- config validation and schema types
- CLI workflows
- provider contracts and generic normalization
- feed and widget payload contracts
- examples and migration docs

## Private

- hosted dashboard
- API and worker runtime
- multi-tenant auth and billing
- secure credential storage
- hosted publish orchestration
- analytics and delivery logs

## Why This Boundary

Keeping the engine open improves trust, adoption, and contribution.

Keeping the hosted runtime private protects the workflow, operations, and
monetization layer customers actually pay for.
