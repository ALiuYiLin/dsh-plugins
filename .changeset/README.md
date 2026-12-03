# Changesets

This repository uses [changesets](https://github.com/changesets/changesets) to
version and publish `dsh-chat-markdown-it`.

## Release flow

1. After a change that should ship, run `pnpm changeset` and commit the generated
   file under `.changeset/`.
2. Push to `master`. The Release workflow opens or updates a **Version Packages**
   pull request that bumps versions, updates `CHANGELOG.md`, and removes the
   consumed changesets.
3. Merge that pull request. The same workflow then builds, tests, packs, and
   publishes the new version to npm, and pushes the git tag and GitHub Release.

A push without a pending changeset publishes the current version if npm does not
have it yet, and otherwise does nothing.

## Trusted publishing (OIDC)

The publish job uses npm Trusted Publishing, so no `NPM_TOKEN` secret is
required. The workflow asks for `id-token: write`, and npm verifies the GitHub
OIDC identity against the trusted publisher configured on the package.

Configure it once on <https://www.npmjs.com> → the `dsh-chat-markdown-it`
package → **Settings → Trusted Publisher → GitHub Actions**:

| Field | Value |
| --- | --- |
| Organization or user | `ALiuYiLin` |
| Repository | `dsh-plugins` |
| Workflow filename | `release.yml` |
| Environment | leave empty unless you add `environment:` to the publish job |

`@changesets/cli` must be recent enough for OIDC publishing; the repository pins
`^3.1.0`, which uses the npm CLI's token-less Trusted Publishing flow.

### First publish

npm only lets you configure a trusted publisher for a package that already
exists. For the very first version, create the package once with a one-time
credential (for example `npm publish` from a maintainer machine with
`npm login`), then configure the trusted publisher above. Every later release
runs through the workflow with OIDC only.

A local publish must not request provenance: npm reports
`Automatic provenance generation not supported for provider: null` when
`publishConfig.provenance` is set outside a supported CI provider. The manifest
therefore keeps only `publishConfig.access`, and the release workflow sets
`NPM_CONFIG_PROVENANCE=true` on its publish step, where GitHub OIDC supplies the
provider. If a manifest still requests provenance, publish once with
`npm publish --provenance=false`.

If the trusted publisher is configured with an **Environment**, add the same
name to the publish job:

```yaml
publish:
  environment: npm-publish
```
