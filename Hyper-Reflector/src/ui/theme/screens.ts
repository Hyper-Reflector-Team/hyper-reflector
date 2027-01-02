/** Styles for a screen as narrow as a phone. */
export const PHONE = '@media (max-width: 640px)'
/** Styles for fingers instead of a mouse. */
export const TOUCH = '@media (pointer: coarse)'

export const isTouch = () => window.matchMedia('(pointer: coarse)').matches
