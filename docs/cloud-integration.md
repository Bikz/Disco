# Disco Cloud Integration

`Disco-Cloud` should consume Disco through published package versions, not by
copying engine code into the hosted repo.

## Intended contract

- `@disco/core`
  - changelog generation engine
  - config/schema contracts
  - feed/widget payload builders
  - local writeback helpers
- `disco`
  - CLI for local and CI generation workflows

## Recommended Disco Cloud dependency model

1. Pin `@disco/core` to a released version.
2. Update the version intentionally when new open-core functionality is needed.
3. Keep hosted-only concerns private:
   - auth and sessions
   - GitHub OAuth/App lifecycle
   - billing
   - jobs and workers
   - analytics and delivery logs
   - hosted changelog runtime

## Why this boundary matters

This keeps Disco Cloud honest about what is truly open-core and avoids
re-coupling the private hosted repo to the internal file structure of the OSS
repository.
