# Privacy

- **Demo slice:** runs entirely in your browser with synthetic fixture data. No analytics, no
  account, no network calls beyond loading the app itself.
- **Production design intent:** no training on tenant content by default; explicit retention
  profiles (standard/strict/ephemeral); export and deletion workflows; data-region selection;
  model routing respects tenant sensitivity policy; logs redact raw code/prompts/tokens;
  secrets live in a managed vault, referenced — never copied into tables, prompts or receipts.
- **Data map:** see DATA_MAP.md (per-type tenant ownership, ACL semantics, retention, deletion,
  whether data enters model context or logs).
- **Deletion:** unlink → stop sync → tombstone → delete blobs/derived indexes/caches → retain
  only the lawful minimal audit event → verify async → replay tombstones after any restore.
- **Processors:** model, cloud, IdP and connector processors must be listed with regions before
  pilot; update this file per release. No continuous audio capture; any future voice feature is
  push-to-talk with visible state.
