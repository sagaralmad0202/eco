import { configure } from '@testing-library/react'
import { afterEach } from 'vitest'

// Pages load their code while a test runs. On a small or busy computer, such as
// the ones GitHub runs the tests on, that takes longer than the usual second.
configure({ asyncUtilTimeout: 10_000 })

// Every test starts as in a new browser. Node 26 has no storage here, Node 22 does.
afterEach(() => globalThis.localStorage?.clear())
