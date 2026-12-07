/** Light/dark theme: 'auto' follows the system; otherwise data-theme on <html> forces the CSS color-scheme. */
export type Tema = 'auto' | 'claro' | 'oscuro'

/** The browser bar takes the background colour of the active theme. */
function syncThemeColor() {
  const background = getComputedStyle(document.body).backgroundColor
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background)
}

export function applyTheme(tema: Tema) {
  const root = document.documentElement
  if (tema === 'auto') delete root.dataset.theme
  else root.dataset.theme = tema === 'oscuro' ? 'dark' : 'light'
  syncThemeColor()
}

window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncThemeColor)
