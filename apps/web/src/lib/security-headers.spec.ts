import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { securityHeaders } from '../../security-headers.mjs';

const feature = await loadFeature('./security-headers.feature');

describeFeature(feature, ({ Scenario }) => {
  let isProduction = false;
  let headers: { key: string; value: string }[] = [];

  function find(key: string) {
    return headers.find((header) => header.key === key);
  }

  Scenario('Production tells browsers to use HTTPS only', ({ Given, When, Then, And }) => {
    Given('the site is built for production', () => {
      isProduction = true;
    });
    When('the security headers are read', () => {
      headers = securityHeaders({ csp: "default-src 'self'", isProduction });
    });
    Then('they include Strict-Transport-Security for one year with subdomains', () => {
      expect(find('Strict-Transport-Security')?.value).toBe('max-age=31536000; includeSubDomains');
    });
    And('they still include the content security policy', () => {
      expect(find('Content-Security-Policy')?.value).toBe("default-src 'self'");
    });
  });

  Scenario('Development does not pin localhost to HTTPS', ({ Given, When, Then }) => {
    Given('the site is built for development', () => {
      isProduction = false;
    });
    When('the security headers are read', () => {
      headers = securityHeaders({ csp: "default-src 'self'", isProduction });
    });
    Then('they do not include Strict-Transport-Security', () => {
      expect(find('Strict-Transport-Security')).toBeUndefined();
    });
  });
});
