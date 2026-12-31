export interface ModuleRequest {
  kind: 'query' | 'staff'
  source: string
  key: string
}

const prefix = 'mobilepro://module/'
const syntax = /^mobilepro:\/\/module\/(query|staff)\/([a-z]{1,24})\/([A-Za-z0-9]{1,128})\/([0-9]{13})$/

// Open a public directory item by name, independent of changes to its position.
// The receiver must find the same key in its own directory before using a label.
export function moduleFeatureKey(name: string): string {
  let key = ''
  for (let i = 0; i < name.length; i++) key += name.charCodeAt(i).toString(16).padStart(4, '0')
  return key
}

export function moduleUri(request: ModuleRequest): string {
  const uri = prefix + request.kind + '/' + request.source + '/' + request.key + '/' + Date.now()
  return syntax.test(uri) ? uri : ''
}

// This is an untrusted navigation hint. Only the receiving app can select a
// local page and authorize its own current user. Never persist a pending entry.
export function createModuleInbox(resolve: (input: ModuleRequest) => string) {
  let last = ''
  let pending = ''
  let expires = 0
  function receive() {
    const entry = uni.getEnterOptionsSync() as { appScheme?: string }
    const uri = entry.appScheme || ''
    if (!uri.startsWith(prefix) || uri === last) return
    last = uri
    pending = ''
    const match = syntax.exec(uri)
    if (!match) return
    const now = Date.now()
    const age = now - Number(match[4])
    if (age < 0 || age > 60000) return
    const kind = match[1] === 'query' ? 'query' : 'staff'
    const page = resolve({ kind, source: match[2], key: match[3] })
    if (!page.startsWith('/pages/')) return
    pending = page
    expires = now + 5 * 60000
  }
  function take() {
    const page = pending
    pending = ''
    return Date.now() <= expires ? page : ''
  }
  return { receive, take }
}
