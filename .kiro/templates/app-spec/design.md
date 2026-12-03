# <App name>: Design
Composition root only: registry + camera config + kit bricks + handlers.
```ts
const t = await createTangible({ registry, camera, source })
t.on('<event>', handler)
```
Sections: data schema, handlers table (event -> reaction), kit bricks used, UI/accessibility notes, failure behaviour when tracking is lost.
