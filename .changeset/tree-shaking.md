---
'preact-a11y': patch
---

Make the package side-effect free at import time, so bundlers drop everything you don't use. The CSS transition listeners used by `focusSafely` now start with the modality tracker instead of at import, and module-level contexts, sets and selectors are annotated or precomputed. Importing a single small hook such as `useId` now costs about 0.3 KB gzipped instead of about 2 KB.
