import { runConsumerSuites } from '../consumer-tests.mjs'

// A checkout contributes its own suite to Pro's regression run.
await runConsumerSuites('*.test.mjs')
