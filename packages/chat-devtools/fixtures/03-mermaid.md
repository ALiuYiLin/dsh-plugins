:::mermaid
flowchart LR
  A[fixture.md] --> B[markdown-it]
  B --> C{render}
  C -->|ok| D[preview]
:::
