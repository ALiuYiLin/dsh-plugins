# dsh-chat-devtools

## 0.2.1

### Patch Changes

- b28612a: Declare compatibility with DeepSeek Harness `^0.4.0-rc.2` so both bundles load again after the 0.4 runtime upgrade.

## 0.2.0

### Minor Changes

- b052d46: Add the independent Chat devtools bundle: `/chat-dev` replays Markdown fixtures from the package through the real chat-markdown-it preview renderer, one fixture at a time, without calling a model. Bundled `:::demo` fixtures provision static sites under the profile demo root and cover iframe assets, resize/theme messages and sandbox checks.
