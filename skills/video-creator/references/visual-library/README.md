# Generic source assembly and native adapter

Despite the historical directory name, this branch contains no bundled production objects, characters, environments or finished topic artwork here. The only module is paper-scene.mjs, a generic adapter that accepts the agent's independently authored SVG drawer functions and shared scene state. It provides no visual assets. See ../executable-scene.md and ../original-svg-craftsmanship.md.

For new productions author each topic-specific SVG factory in the current project's visual source. Keep local origins, geometry, independent contact anchors and materials explicit. Reuse those functions inside this project only. scripts/assemble-topic.mjs can combine the new project-local factories and native topic with pinned SHA-256 inputs; it checks source syntax and integrity, not artistic quality. Existing source registries remain available for legacy project reconstruction but are not a production artwork source on this branch. No downloading, copying or recolouring pre-existing assets. Historical examples remain in Git history at de84681e3308af5ad15f4e53b0b666937406b3c2.

The same original construction principle applies to all nine styles. The Paper adapter is not a universal 3D or all-style renderer.
