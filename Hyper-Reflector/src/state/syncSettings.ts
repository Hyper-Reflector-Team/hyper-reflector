import { useSettingsStore } from './store'

// Every window saves all the settings at once, so each has to pick up what the other one changed.
window.addEventListener('storage', ({ key }) => {
    if (key === useSettingsStore.persist.getOptions().name) void useSettingsStore.persist.rehydrate()
})
