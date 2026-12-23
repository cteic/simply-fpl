# Frank’s Tuesday column

[Open the comparison](./index.html) locally with `captain.webp` in the same folder. Pick a layout, try **Phone width**, or use **Compare all**. The three editions use the same GW16 example. There are no API calls.

## What should feel different

Frank is already sitting in the sun, reading a pink sports paper. The block directly below the illustration should look like a page from that paper. Keep the existing cover and its Tuesday title. Start the new treatment at **AI gaffer** and end with the full advice disclaimer. The first thing a reader should spot is who gets the armband. The next is why. A reader looking for a transfer should be able to skip straight to those names.

## A. Frank’s paper

Use the colour of the paper in Frank’s hands, a compact italic masthead and the current gameweek in the top corner. Start the captain column with one name in oversized black display type. Float the ball and yellow armband beside the explanation. Set the other two captain picks below a heavy rule, with an equal share of the remaining width. Use a single fine rule to separate the transfer briefs on the right.

This is the starting point I’d try in Touchline. It takes the colour from the Italian reference and the reading order from the English one. The risk is that a large name and picture can crowd out the reason. If the reader has to scroll past the picture to see why Frank chose the player, shrink the picture first.

## B. Gazzetta

The [Italian cover](https://icdn.football-italia.net/wp-content/uploads/2026/01/la-gazzetta-dello-sport_2f21fade4aae0a33d19b2ec8a1429579-big.jpg) uses pale pink, a tall black title, yellow type on blue and smaller red side stories. Give the player’s name the blue field. Put the reason below on the page with just the first line highlighted, like the short summary below a newspaper headline. Keep transfer names red. Let the illustration sit underneath the name so it never obscures a letter.

This connects most directly to the Italian café. It also introduces the most colour below an already colourful illustration. Test with the real cover visible. If the two compete, remove the first-line highlight and reduce the blue area before changing the masthead.

## C. Express

The [Sunday Express back page](https://ichef.bbci.co.uk/onesport/cps/624/cpsprodpb/63A5/production/_98090552_express_backpage.jpg) uses a black and yellow strip, a large framed lead, short stories in a narrow outside column and a second strong headline below. Give the captain a single heavy frame. Set the name and picture side by side, then run the reason across the full width. Switch to a bold serif for the other captains. Keep the transfer column on a pale tint with black rules.

This makes the hierarchy clearest at a glance. White paper breaks the visual link to the illustration. If the framed story reads best in testing, try that frame on the pink version before adopting the whole palette.

## Weekly content and implementation

- Keep the existing `TuesdayCover` in `touchline-frank-page.tsx`. Change only the successful Touchline weekly advice view. Leave the other themes, Ask Frank, status messages and cache alone. The comparison toolbar is a design aid.
- Bind the template to `FrankWeeklyPayload`. Read `gameweek`, `captainCandidates`, `transferTargets` and the optional `chipNote`. Each story uses the current `name`, `team` and `reason` verbatim. Keep prices, percentages and fixtures in the supplied sentence. Do not parse prose into statistics.
- The example gives the first captain the lead. Confirm the feed is ranked before using the hierarchy in production. If it is unordered, give the captain candidates equal prominence. Keep all other picks in feed order.
- Use one reusable ball and armband. The picture conveys captaincy regardless of club or player. It is decorative, has empty alt text and does not change each Tuesday. Avoid player portraits, a second Frank illustration or artwork generated from the weekly data.
- Use the existing Touchline Anton face for display text and Georgia for reading copy. The offline proof uses installed condensed type. Test the final line breaks in Anton. Keep the badge text beside each name and allow both to wrap. A long lead loses the picture before it loses letters.
- Keep the application’s translated labels. Preserve any chip note ahead of the sections. Hide empty sections and let a lone section take full width. The disclaimer stays in the normal reading order. Keep player names and advice selectable.

## January review

| Check           | What to look for                                                                                                            |
| --------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 904px desktop   | A reader can find the lead, the reason and the cheapest transfer without reading all six entries.                           |
| 680px and below | Transfers follow the captain stories. No sideways scrolling or cut-off text.                                                |
| 390px and 320px | One story per row, 16px minimum body text, unclipped team codes and a readable disclaimer.                                  |
| Another week    | Try a long surname, one captain, two transfers, a chip note and a missing picture. The weekly layout must survive all five. |
| 200% zoom       | Keep headlines legible, with explanations directly below their names and all entries available in reading order.            |

The most useful comparison is to put each version directly under the existing cover for five seconds and ask a reader who Frank picked, why, and which defender costs £4.1m. Use the same questions on a phone. Choose the simplest treatment that makes the answers easy to find.
