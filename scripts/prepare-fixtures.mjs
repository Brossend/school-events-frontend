import { cp } from 'node:fs/promises'

// Keep generated identifiers from earlier steps in the same isolated run.
await cp('tests/fixtures', 'test-results', { recursive: true, force: false })
