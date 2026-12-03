import { useLayoutEffect, useState } from 'react'

export type Theme = 'light' | 'dark'

const KEY = 'kindling:theme'

export const themeScript = `(function(){try{var t=localStorage.getItem('${KEY}');if(!t)t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.classList.toggle('dark',t==='dark');document.documentElement.style.colorScheme=t}catch(e){}})()`

function current(): Theme {
  if (typeof document === 'undefined') return 'light'
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>('light')

  useLayoutEffect(() => {
    setThemeState(current())
    const observer = new MutationObserver(() => setThemeState(current()))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  function setTheme(next: Theme) {
    document.documentElement.classList.toggle('dark', next === 'dark')
    document.documentElement.style.colorScheme = next
    try {
      localStorage.setItem(KEY, next)
    } catch {}
  }

  return { theme, setTheme }
}
