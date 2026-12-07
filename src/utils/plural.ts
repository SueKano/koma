/** «1 título», «3 títulos»: enough for the regular Spanish plurals the UI uses. */
export function plural(cantidad: number, palabra: string): string {
  return `${cantidad} ${palabra}${cantidad === 1 ? '' : 's'}`
}
