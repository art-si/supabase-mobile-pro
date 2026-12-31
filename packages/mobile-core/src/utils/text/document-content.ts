export interface MobileDocumentReference {
  label: string
  url: string
}

export interface MobileDocumentSection {
  title: string
  paragraphs: readonly string[]
  references?: readonly MobileDocumentReference[]
}
