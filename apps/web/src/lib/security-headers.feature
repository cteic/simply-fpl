Feature: Security headers

  Scenario: Production tells browsers to use HTTPS only
    Given the site is built for production
    When the security headers are read
    Then they include Strict-Transport-Security for one year with subdomains
    And they still include the content security policy

  Scenario: Development does not pin localhost to HTTPS
    Given the site is built for development
    When the security headers are read
    Then they do not include Strict-Transport-Security
