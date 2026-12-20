Feature: Responsive flex direction in components

  In a styled() definition, a flat value that names only a media query, such
  as flexDirection 'sm:column', replaces the base component's direction
  instead of adding to it. An XStack then loses its row on every screen size
  and falls back to a column. The base direction must be written first, as in
  'row sm:column'.

  An inline prop such as flexDirection="sm:column" keeps the row today, but
  the same value breaks as soon as it moves into styled(). Every component,
  web or native, writes the base direction first so the two forms agree.

  Scenario: No styled component sets a media-only flex direction
    Given the web component sources in packages/ui
    Then no styled() definition sets flexDirection to a media-only value

  Scenario: No component prop sets a media-only flex direction
    Given every component source in packages/ui, web and native
    Then no flexDirection prop or style value names only a media query
