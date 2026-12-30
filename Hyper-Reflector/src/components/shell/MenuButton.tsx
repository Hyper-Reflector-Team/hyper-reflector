import styled from '@emotion/styled'
import { Button } from '../../ui'

/** The one width of everything you can click in the top bar. Shrinks only when the window is too narrow for all of them. */
export const MENU_ITEM_WIDTH = 'min(120px, calc((100vw - 130px) / 8))'

export const MenuButton = styled(Button)`
  width: ${MENU_ITEM_WIDTH};
  padding: 0;
`
