/** The name a report is saved under (PDF and Excel): contractor, then project, then the document's own name. */
export function reportFileName(document: string, contractor = '', project = '') {
  const rest = contractor ? document.replace(` ${contractor}`, '') : document
  return [contractor, project, rest]
    .filter(Boolean)
    .join(' - ')
    .replace(/[\\/:*?"<>|]/g, '-')
}

/** Prints with `name` as the suggested PDF file name (browsers take it from the page title). */
export function printAs(name: string) {
  const before = window.document.title
  window.document.title = name
  window.addEventListener('afterprint', () => (window.document.title = before), { once: true })
  window.print()
}
