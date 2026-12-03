# Cloaq Extension

**Chrome Download:** https://chromewebstore.google.com/detail/fcalilbnpkfikdppppppchmkdipibalb

Cloaq is a browser extension that spoofs your time zone, geolocation, and locale to any location you choose. It’s useful for testing websites in different regions, bypassing geo-restrictions, or matching your location data to your VPN IP address.

## How Cloaq Works

Cloaq uses the chrome.debugger API to change data directly at the browser level, making it effective across all frames and web workers, unlike other extensions that rely on less reliable script injections. This approach ensures data modifications are undetectable and work consistently, even during the initial page load.

## IP Address

Cloaq does not change your IP address. To change your IP address you will need a VPN or proxy.

## Hide Debugging Notification Bar

While the extension is on, a notification bar becomes visible. Hiding the bar can be done by using the --silent-debugger-extension-api flag.

Instructions on how to run chrome with flags:

https://www.chromium.org/developers/how-tos/run-chromium-with-flags/

## Permission Justification

Chrome permissions define the specific browser capabilities and user data that an extension can access.

**debugger:** Enables the extension to attach to tabs and emulate user settings such as location, time zone, and locale.

**webNavigation:** Enables the extension to attach the debugger to pages and monitor page transitions.

**storage:** Enables the extension to store and retrieve settings and preferences.

## Screenshot

<img src="https://raw.githubusercontent.com/www1z4rd/cloaq/refs/heads/main/promo/screenshot_2.png" alt="Screenshot" />

## Development

Cloaq is built using JavaScript and Tailwind CSS.

1. Clone this repository to your local machine.

2. Run the following command to install necessary packages:

```
yarn
```

3. Build the Extension.

```
npm run build
```

This command builds both targets:
- `build/chrome/` (or run `npm run build:chrome`)
- `build/firefox/` (or run `npm run build:firefox`)

### Load the Extension in Chrome

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable 'Developer mode' (toggle in the upper-right corner).
3. Click 'Load unpacked'.
4. Select the `build/chrome` folder (or the root folder if using `npm run watch:css`).

### Load the Extension in Firefox (Desktop)

1. Open Firefox and navigate to `about:debugging#/runtime/this-firefox`
2. Click **Load Temporary Add-on...**
3. Select `build/firefox/manifest.json`.
4. Open the Cloaq popup and click **Allow** if prompted for website access.

### Run / Install in Firefox for Android (Mobile)

**For development/testing via USB (ADB):**
1. Enable USB debugging on Android and install **Firefox Nightly** (or Firefox Beta).
2. Run:
   ```
   npx web-ext run -s build/firefox -t firefox-android --adb-device <DEVICE_ID>
   ```

**For permanent daily use:**
1. Package `build/firefox/` into a `.zip` / `.xpi` (e.g., `npx web-ext build -s build/firefox`).
2. Upload and sign it on [addons.mozilla.org (AMO)](https://addons.mozilla.org/developers/) (listed or unlisted/self-distributed), then install the signed `.xpi` in Firefox for Android.
