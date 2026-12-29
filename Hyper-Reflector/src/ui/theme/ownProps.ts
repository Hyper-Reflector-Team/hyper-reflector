/** Keeps a component's styling props out of the HTML while leaving Emotion's `as` prop working. */
export const ownProps = (...names: string[]) => ({
  shouldForwardProp: (prop: string) => prop !== 'as' && !names.includes(prop),
})
