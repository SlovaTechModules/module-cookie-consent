/**
 * Slova Cookie Consent — the visitor's choice, the public API and the banner component.
 *
 * Settings come from the JSON in #slova-cookie-consent[data-slova-cookie-consent]:
 *   cookieName, version, lifetimeDays, categories [{code, required}], accent.
 *
 * The choice lives in one first-party cookie, {"v": version, "ts": unix time, "<code>": bool, ...}.
 * A cookie from another version counts as no choice, so raising the version asks everyone again.
 *
 * Public API (available as soon as this deferred script has run):
 *   window.slovaConsent.has(code)      true when the category is allowed (required ones always are)
 *   window.slovaConsent.get()          {code: bool, ...}
 *   window.slovaConsent.isDecided()    whether the visitor has answered
 *   window.slovaConsent.open()         opens the preferences
 *   window.slovaConsent.acceptAll() / rejectAll() / save({code: bool, ...})
 * Events on window, detail = {code: bool, ...}:
 *   slova:consent-ready     once, when the stored choice (or its absence) is known
 *   slova:consent-updated   after every choice
 * mirrored into dataLayer as slova_consent_ready / slova_consent_updated for Google Tag Manager.
 *
 * Blocking until consent: <script type="text/plain" data-consent="analytics"> (and
 * <iframe data-consent="marketing" data-src="...">) are activated once every listed category
 * is allowed. Withdrawing a category reloads the page, so scripts that already ran stop.
 *
 * The banner and the preferences are driven by data attributes in templates/consent.phtml
 * (data-slova-cc-action="acceptAll|rejectAll|open|close|save"), with no framework, so the same
 * markup works on Hyvä and on Luma.
 */
(function () {
    'use strict';

    var root = document.getElementById('slova-cookie-consent');
    if (!root || window.slovaConsent) {
        return;
    }

    var cfg;
    try {
        cfg = JSON.parse(root.getAttribute('data-slova-cookie-consent') || '{}');
    } catch (e) {
        return;
    }
    var categories = cfg.categories || [];
    var cookieName = cfg.cookieName || 'slova_consent';

    function copy(source) {
        var target = {};
        Object.keys(source).forEach(function (key) { target[key] = source[key]; });
        return target;
    }

    // Required categories on, every other one set to `value`.
    function uniform(value) {
        var result = {};
        categories.forEach(function (category) {
            result[category.code] = category.required ? true : value;
        });
        return result;
    }

    function normalize(input) {
        var result = uniform(false);
        categories.forEach(function (category) {
            if (!category.required) {
                result[category.code] = !!(input && input[category.code] === true);
            }
        });
        return result;
    }

    function readCookie() {
        var match = document.cookie.match(new RegExp('(?:^|; )' + cookieName + '=([^;]*)'));
        if (!match) {
            return null;
        }
        try {
            var data = JSON.parse(decodeURIComponent(match[1]));
            return data && data.v === cfg.version ? normalize(data) : null;
        } catch (e) {
            return null;
        }
    }

    function writeCookie(values) {
        // Written directly, not with hyva.setCookie: with Magento's Cookie Restriction
        // Mode on, Hyvä holds back every cookie until that mode's own consent is given.
        var cookieConfig = window.COOKIE_CONFIG || {};
        var payload = copy(values);
        payload.v = cfg.version;
        payload.ts = Math.floor(Date.now() / 1000);
        var expires = new Date(Date.now() + (cfg.lifetimeDays || 180) * 86400000);
        document.cookie = cookieName + '=' + encodeURIComponent(JSON.stringify(payload))
            + '; expires=' + expires.toUTCString()
            + '; path=' + (cookieConfig.path || '/')
            + (cookieConfig.domain ? '; domain=' + cookieConfig.domain : '')
            + (window.location.protocol === 'https:' ? '; secure' : '')
            + '; samesite=lax';
    }

    var stored = readCookie();
    var decided = stored !== null;
    var choices = stored || uniform(false);

    function emit(name) {
        window.dispatchEvent(new CustomEvent(name, { detail: copy(choices) }));
        // The same for Google Tag Manager: a Custom Event trigger on slova_consent_ready /
        // slova_consent_updated, with Data Layer Variables slova_consent.<code>.
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({
            event: name.replace(':', '_').replace('-', '_'),
            slova_consent: copy(choices),
            slova_consent_decided: decided
        });
    }

    // ---- blocking until consent -------------------------------------------------------------

    function isAllowed(element) {
        var needed = (element.getAttribute('data-consent') || '').split(/\s+/).filter(Boolean);
        return needed.length > 0 && needed.every(function (code) { return choices[code] === true; });
    }

    function activate() {
        document.querySelectorAll('script[type="text/plain"][data-consent]').forEach(function (placeholder) {
            if (!isAllowed(placeholder)) {
                return;
            }
            var script = document.createElement('script');
            Array.prototype.forEach.call(placeholder.attributes, function (attribute) {
                if (['type', 'data-consent', 'data-type', 'nonce'].indexOf(attribute.name) === -1) {
                    script.setAttribute(attribute.name, attribute.value);
                }
            });
            if (placeholder.getAttribute('data-type')) {
                script.type = placeholder.getAttribute('data-type');
            }
            if (placeholder.nonce) {
                script.nonce = placeholder.nonce;
            }
            if (script.src) {
                // Inserted scripts are async by default; keep page order unless async was asked for.
                script.async = placeholder.hasAttribute('async');
            }
            script.text = placeholder.text;
            placeholder.parentNode.replaceChild(script, placeholder);
        });
        document.querySelectorAll('iframe[data-consent][data-src]').forEach(function (frame) {
            if (isAllowed(frame)) {
                frame.setAttribute('src', frame.getAttribute('data-src'));
                frame.removeAttribute('data-src');
            }
        });
    }

    // ---- public API -------------------------------------------------------------------------

    function save(input) {
        var next = normalize(input);
        var withdrawn = decided && Object.keys(choices).some(function (code) {
            return choices[code] === true && next[code] !== true;
        });
        choices = next;
        decided = true;
        writeCookie(choices);
        emit('slova:consent-updated');
        if (withdrawn) {
            window.location.reload();
            return;
        }
        activate();
    }

    window.slovaConsent = {
        has: function (code) { return choices[code] === true; },
        get: function () { return copy(choices); },
        isDecided: function () { return decided; },
        open: function () { window.dispatchEvent(new CustomEvent('slova:consent-open')); },
        acceptAll: function () { save(uniform(true)); },
        rejectAll: function () { save(uniform(false)); },
        save: save
    };

    // Any element with data-consent-open, or link to #cookie-settings on this page, opens the
    // preferences. A link to #cookie-settings on another page navigates; that page opens them.
    document.addEventListener('click', function (event) {
        var trigger = event.target && event.target.closest
            && event.target.closest('[data-consent-open], a[href*="#cookie-settings"]');
        if (!trigger) {
            return;
        }
        if (trigger.tagName === 'A' && !trigger.hasAttribute('data-consent-open')
            && (trigger.hash !== '#cookie-settings' || trigger.pathname !== window.location.pathname)) {
            return;
        }
        event.preventDefault();
        window.slovaConsent.open();
    });
    window.addEventListener('hashchange', function () {
        if (window.location.hash === '#cookie-settings') {
            window.slovaConsent.open();
        }
    });

    if (decided) {
        activate();
    }
    emit('slova:consent-ready');

    // ---- banner and preferences -------------------------------------------------------------
    // Plain DOM, no framework: the same on Hyvä (Alpine) and Luma (RequireJS/Knockout), and no
    // inline script or expression, so it runs under any Content Security Policy.

    var banner = root.querySelector('[data-slova-cc-banner]');
    var overlay = root.querySelector('[data-slova-cc-overlay]');
    var dialog = root.querySelector('[data-slova-cc-dialog]');
    var reopen = root.querySelector('[data-slova-cc-reopen]');
    var switches = root.querySelectorAll('input[data-category]:not([disabled])');
    var isOpen = false;
    var returnFocus = null;

    if (cfg.accent) {
        root.style.setProperty('--slova-cc-accent', cfg.accent);
    }
    // Sizes are in --slova-cc-u (1rem). Luma sets the root font to 62.5% (10px), which would
    // shrink everything; there the unit scales back to 16px, keeping the visitor's own zoom.
    var rootSize = parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16;
    if (rootSize < 14) {
        root.style.setProperty('--slova-cc-u', (16 / rootSize).toFixed(3) + 'rem');
    }

    function show(element, visible) {
        if (element) {
            element.hidden = !visible;
        }
    }

    function render() {
        show(banner, !decided && !isOpen);
        show(overlay, isOpen);
        show(reopen, decided && !isOpen);
    }

    function focusable() {
        return Array.prototype.filter.call(
            dialog.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'),
            function (element) { return element.offsetParent !== null; }
        );
    }

    function openModal() {
        if (isOpen || !dialog) {
            return;
        }
        var current = window.slovaConsent.get();
        Array.prototype.forEach.call(switches, function (input) {
            input.checked = current[input.getAttribute('data-category')] === true;
        });
        returnFocus = document.activeElement;
        isOpen = true;
        render();
        dialog.focus();
    }

    function closeModal() {
        if (!isOpen) {
            return;
        }
        isOpen = false;
        render();
        if (returnFocus && typeof returnFocus.focus === 'function' && returnFocus !== document.body) {
            returnFocus.focus();
        }
        returnFocus = null;
    }

    function savePreferences() {
        var draft = {};
        Array.prototype.forEach.call(switches, function (input) {
            draft[input.getAttribute('data-category')] = input.checked;
        });
        save(draft);
    }

    var actions = {
        acceptAll: function () { window.slovaConsent.acceptAll(); },
        rejectAll: function () { window.slovaConsent.rejectAll(); },
        open: openModal,
        close: closeModal,
        save: savePreferences
    };

    root.addEventListener('click', function (event) {
        if (event.target === overlay) {
            closeModal();
            return;
        }
        var button = event.target.closest && event.target.closest('[data-slova-cc-action]');
        var action = button && actions[button.getAttribute('data-slova-cc-action')];
        if (action) {
            action();
        }
    });

    // Esc closes the preferences; Tab and Shift+Tab stay inside them while they are open.
    document.addEventListener('keydown', function (event) {
        if (!isOpen) {
            return;
        }
        if (event.key === 'Escape') {
            closeModal();
            return;
        }
        if (event.key !== 'Tab') {
            return;
        }
        var items = focusable();
        if (!items.length) {
            event.preventDefault();
            return;
        }
        var first = items[0];
        var last = items[items.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    });

    window.addEventListener('slova:consent-updated', function () {
        isOpen = false;
        render();
    });
    window.addEventListener('slova:consent-open', openModal);

    render();
    if (window.location.hash === '#cookie-settings') {
        openModal();
    }
})();
