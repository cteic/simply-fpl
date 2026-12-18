Feature: Responsive flex direction in styled components

  In a styled() definition, a flat value that names only a media query, such
  as flexDirection 'sm:column', replaces the base component's direction
  instead of adding to it. An XStack then loses its row on every screen size
  and falls back to a column. The base direction must be written first, as in
  'row sm:column'.

  Scenario: No styled component sets a media-only flex direction
    Given the web component sources in packages/ui
    Then no styled() definition sets flexDirection to a media-only value
