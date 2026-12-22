import { touchline, touchlineKits } from '../../theme';
import { Path, Svg } from './touchline-svg';

const PIPING = 'M6 3H8V5H6V6H4V7H3V5H4V4H6Z M14 3H16V4H18V5H19V7H18V6H16V5H14Z';
const SASH = 'M14 3H16V7H14V9H12V11H10V13H8V15H6V11H8V9H10V7H12V5H14Z';
const CHEVRON = 'M6 5H8V6H10V7H12V6H14V5H16V7H14V8H12V9H10V8H8V7H6Z';
const DESIGNS = [PIPING, CHEVRON, SASH, SASH, PIPING, CHEVRON, CHEVRON, ''];

interface ShirtProps {
  keeper: boolean;
  playerKey: number;
  width: number;
}

/** Fixed 22-pixel artwork. A stable player key keeps the colours when a player moves rows. */
export function TouchlineShirt({ keeper, playerKey, width }: ShirtProps) {
  const index = keeper ? 0 : 1 + (Math.abs(playerKey) % (touchlineKits.length - 1));
  const [base, light, shade, trim] = touchlineKits[index] ?? touchlineKits[0];
  const decoration = DESIGNS[index];
  return (
    <Svg viewBox="0 0 22 20" width={width} height={Math.round((width * 20) / 22)} aria-hidden>
      <Path
        fill={touchline.deep}
        d="M6 1H9V2H13V1H16V2H18V3H20V5H21V7H22V9H20V10H18V11H17V19H5V11H4V10H2V9H0V7H1V5H2V3H4V2H6Z"
      />
      <Path
        fill={base}
        d="M6 2H9V3H13V2H16V3H18V4H19V5H20V7H21V8H19V9H17V7H16V18H6V7H5V9H3V8H1V7H2V5H3V4H4V3H6Z"
      />
      <Path
        fill={light}
        d="M2 7V5H3V4H4V3H6V2H8V3H6V4H5V5H4V7Z M6 6H7V16H6Z M8 4H9V7H8Z M13 2H16V3H13Z M7 16h2v1H7Z"
      />
      <Path fill={shade} d="M15 5H16V4H18V6H19V8H17V6H16V18H6V17H14V14H15Z M12 11H13V16H12Z" />
      {decoration ? <Path fill={trim} d={decoration} /> : null}
      <Path
        fill={trim}
        d="M8 2H10V3H12V2H14V4H13V5H9V4H8Z M1 7H3V8H5V9H3V8H1Z M17 8H19V7H21V8H19V9H17Z"
      />
      <Path fill={touchline.deep} d="M10 3h2v1h-2Z" />
    </Svg>
  );
}
