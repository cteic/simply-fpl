Feature: CSS gradients stay off native
  React Native draws CSS background images. On Android the skeleton's gradient
  crashed the emulator as soon as the Prices tab showed its loading state.

  Scenario: The native skeleton is a plain block
    When the skeleton is rendered for native
    Then it sets no background image

  Scenario: The web skeleton keeps its shimmer
    When the skeleton is rendered for web
    Then it sets a gradient that moves

  Scenario: No component sends a CSS background image to native
    When the files a native build resolves are read
    Then none of them sets a background image
