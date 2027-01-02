const query = new URLSearchParams(window.location.search)

export const isBracketWindow = query.has('bracket')
/** Shown by streaming software on top of other things. */
export const isObsPage = query.has('obs')
