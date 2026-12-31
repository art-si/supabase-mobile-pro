import { runConsumerSuites } from './consumer-tests.mjs'
import './tests/usage-guide-placement.test.mjs'

await runConsumerSuites('*-guide.test.mjs')
