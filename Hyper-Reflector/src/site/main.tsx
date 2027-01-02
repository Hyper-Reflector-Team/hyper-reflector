import '../styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from '../locales/en.json'
import ja from '../locales/ja.json'
import { UiProvider } from '../ui'
import { isObsPage } from './address'
import { PoolsSite } from './PoolsSite'

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ja: { translation: ja } },
  lng: navigator.language.startsWith('ja') ? 'ja' : 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <UiProvider isClear={isObsPage}>
      <PoolsSite />
    </UiProvider>
  </StrictMode>,
)
