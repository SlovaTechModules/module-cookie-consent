# Changelog

## 1.1.0

- **Luma.** The banner, the preferences and the corner settings button now work on Luma (and themes based on it) as well as on Hyvä, with the same settings, API and events. The storefront part is plain JavaScript driven by `data-slova-cc-action` attributes; Alpine.js is no longer used and Hyvä is no longer a Composer dependency.
- **Sizes on Luma.** Sizes use the `--slova-cc-u` unit (1rem), raised by the script on themes that shrink the root font, as Luma does; theme button and checkbox styles no longer leak into the banner.
- **Focus.** Tab and Shift+Tab stay inside the preferences while they are open, Esc and a click outside close them, and focus returns to where it was, on every theme.
- **Magento 2.4.9 and PHP 8.5** supported. Adobe Commerce (on-premises and cloud) supported: the module adds no tables and touches no Commerce-only feature.
- **Template overrides:** a theme copy of `consent.phtml` from 1.0.0 must be updated: the `x-data`, `x-show` and `@click` bindings are replaced by `data-slova-cc-*` attributes and `hidden` (see *Styling* in the README).

## 1.0.0

First public release, free under the MIT License.

- Banner with **Reject all** and **Accept all** of equal weight, plus **Customize**; a preferences dialog with one switch per category. Necessary is always on; Preferences, Analytics and Marketing are optional and chosen per store view; more categories can be added from `di.xml`.
- **Google Consent Mode v2**: every optional signal denied right after `<title>`, before any Google tag (including a Google Tag Manager snippet in *HTML Head > Scripts and Style Sheets*), then updated from the visitor's choice. `wait_for_update` and `ads_data_redaction` configurable.
- **Blocking until consent**: `<script type="text/plain" data-consent="…">` and `<iframe data-consent="…" data-src="…">` are activated once their categories are allowed.
- **Withdrawal**: a corner settings button, any link to `#cookie-settings`, and `window.slovaConsent.open()`. Withdrawing a category reloads the page so scripts that already ran stop.
- Browser API `window.slovaConsent`, events `slova:consent-ready` / `slova:consent-updated` (also pushed to `dataLayer` for Google Tag Manager), server-side `Slova\CookieConsent\Model\Consent`.
- Admin texts per store view, banner position (corner card or bottom bar), accent color.
- Replaces Magento's Cookie Restriction Mode and hides its notice while enabled.
- Compatible with the Alpine CSP build; no inline scripts or styles; no Tailwind rebuild.
- Translations: English, Romanian, German, French, Spanish, Italian, Dutch.
- `module:uninstall --remove-data` deletes the module's settings.
