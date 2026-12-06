# ARC OS

A local-first DTRF start screen for phones, tablets and desktops. The hosted dashboard and the Brave and Edge extensions are independent. No app backend, account, analytics, remote fonts, third-party scripts or keys.

Host the dashboard on your own HTTPS domain. Only the application files are public. Each browser profile stores its own data. Anyone with access to your unlocked browser profile can see your shortcuts. Keep secrets out of URLs.

## Install on your devices

- **iPhone / iPad** — open the HTTPS site in Safari, choose Share → Add to Home Screen, enable Open as Web App if offered, then Add. Launch from the icon online and wait for “Offline ready”. iOS controls the status bar and home indicator. Storage can differ between Safari and the installed app.
- **Brave desktop** — keep the extracted folders in a permanent location. Open `brave://extensions`, enable Developer mode, click Load unpacked, then choose `brave/new-tab`. Confirm the new-tab change if prompted. Disable competing new-tab extensions. Repeat separately for `brave/dark` and optionally `brave/theme`. For ZIP downloads, extract each first and point Brave at the directory containing its manifest.json. Brave controls the browser frame, and some versions ignore theme colors. Revert from Appearance → Reset to default. No desktop extension is required on iOS.
- **Microsoft Edge** — open `edge://extensions`, enable Developer mode and load the extracted edge/new-tab directory with Load unpacked. Keep the extension enabled if prompted. Load edge/dark and edge/theme separately if desired.
- **Move your setup** — Settings → Export setup, transfer the JSON privately (for example with AirDrop or Files), then Settings → Import setup on each destination. Import replaces that dashboard's preferences after validation and confirmation. No cloud sync. The separate Adaptive Dark preferences stay in the extension.

## Controls

Press / to focus search. Enter a query for Brave Search. External destinations receive your request only on navigation. No query history is saved by ARC OS. Ordinary browser history and server infrastructure are outside this app.

Add or edit up to 40 HTTPS shortcuts. Edit → select a card to rename, change its URL or delete it. Tap the central mark to replay startup, or Escape to skip. Motion follows reduced-motion preferences even in Full mode. Adaptive targets 18 frames/s on coarse pointers and 30 on desktop, Power saver 12, Full 60. Static stops the loop. Hidden tabs pause canvas rendering. Sound uses short generated noise effects. Local English speech depends on installed voices and browser autoplay rules. Enable audio and replay with a tap.

Settings → Reset local data clears dashboard preferences, saved sites and startup flags for this origin. The installed shell contains only static files. To remove it too, remove the app and clear site data. Adaptive Dark has a separate reset. For extension updates, replace files in the same location and click Reload. Changing the unpacked path may change the extension ID.

## Adaptive Dark

Only this optional extension needs access to HTTP and HTTPS pages. Its content script reads computed styles locally. Storage holds numeric controls and excluded hostnames. activeTab identifies the current host when you open the popup. No browsing history, cookies, remote requests or site text collection. The script leaves native dark roots, photos, video, SVG, canvas and saturated surfaces alone, recolors neutral gradient stops, preserves opacity and rechecks dynamic nodes. Exclude a host or disable the engine to remove its CSS. Reload tabs already open at installation.

Heuristics cannot infer every designer's intent. Shadow DOM, cross-origin frames, closed widgets, complex images, CSS animation states and non-RGB color functions may retain original styles. Large documents can briefly show unprocessed content. Do not stack multiple page darkeners. Exclusions apply to the exact hostname.

## Run and verify

The committed files in docs are ready to serve. No runtime dependency installation or build server. Use Node 20+ for development.

```sh
node tools/build.mjs
node --test tests/core.test.cjs
python3 -m http.server 8080 --bind 127.0.0.1 --directory docs
```

Open http://localhost:8080 for local development. A file preview cannot install a service worker. Edit docs, not generated new-tab copies. Edit tools/sw-source.js for the worker. Build regenerates the scoped cache version and synchronizes the dashboard into the extension. Commit generated files. Updates wait until old tabs and installed windows close. The shell works offline after a successful first load. Searches and external shortcuts still need internet. System storage eviction can remove caches.

For browser tests install Playwright in a disposable checkout (`npm install --no-save playwright@1.56.1` then `npx playwright install chromium`). Run `node tests/smoke.cjs` or set ARC_BROWSER to the Brave executable. Set ARC_EDITION=edge and ARC_BROWSER to the Edge executable to test Edge. ARC_SHOTS optionally selects a screenshot directory. The suite starts a loopback-only fixture, uses disposable profiles, intercepts external searches, and checks offline reload, viewport overflow, shortcut safety, transfer and extension behavior. CI also checks generated files and shell syntax. Test actual iOS installation, audio and theme appearance manually on target devices.

## Lightsail deployment

Use a dedicated hostname. Point its A record directly to the public static IPv4 and remove conflicting records. Only publish AAAA if IPv6 actually reaches the server. Allow HTTPS 443 and HTTP 80 for webroot ACME on Nginx. Caddy can also use TLS-ALPN on 443. Keep SSH restricted. Leave unrelated services and records alone. Use a trusted checkout on the VPS, with LF line endings. Review scripts before running them as root. Never serve the repository root.

### Existing Caddy host

Replace `arc.example.com` in every example with your own hostname. The Caddy mode expects systemd, /etc/caddy/Caddyfile, curl, coreutils and flock. It adds a dedicated import after checking the existing config, keeps a private Caddyfile backup under /var/backups, validates before reload and reinstates the previous config on a failed reload or TLS check. Caddy handles certificate management. Do not run Nginx or Certbot alongside it for this hostname.

```sh
bash install.sh check-caddy arc.example.com
sudo bash install.sh caddy arc.example.com
```

### Fresh Ubuntu / Debian VPS with Nginx

```sh
bash install.sh check arc.example.com
sudo bash install.sh
sudo certbot renew --dry-run
```

The interactive installer validates the hostname, checks listeners and known conflicts, installs packages, creates its own sites-enabled entry, provisions a Let's Encrypt certificate, tests HTTPS and enables certbot.timer with an Nginx reload hook. For unattended first setup after reviewing and accepting the subscriber terms, run `sudo bash install.sh install arc.example.com admin@example.com --agree-tos`. Use a standard Debian layout with systemd, iproute2 and util-linux. Check existing wildcard, custom proxy and certificate rules manually. On a failed initial install inspect retained files, certificates and logs before retrying. No existing site is silently replaced.

### Lifecycle for either server

From the reviewed checkout on the VPS, after building or pulling the committed assets, choose one operation.

```sh
sudo bash update.sh arc.example.com
sudo bash rollback.sh arc.example.com
sudo bash uninstall.sh arc.example.com
```

Update copies only the static allowlist into a timestamped release under /var/www/arc-os-HOST/releases, atomically switches current and checks the served HTML over verified local TLS. Rollback swaps to the previous release. A failed probe restores the live target. Older releases are kept, so monitor disk space. If server templates change, review them separately. A modified vhost is never silently overwritten. Uninstall requests the hostname again, disables only the managed site and archives files in /var/backups. It retains shared packages and certificate state. Review `certbot certificates` and retire an unused Nginx certificate separately to avoid future renewal attempts. Caddy manages its own storage. Removing the server does not remotely erase offline clients.

GitHub Pages is optional. Publish main /docs with HTTPS. Relative URLs support repository subpaths. Pages cannot apply all custom HTTP headers such as frame-ancestors. Use the VPS for complete headers and an isolated origin. The _headers file is for hosts that understand that format. GitHub workflows verify changes only and have no server credentials.
