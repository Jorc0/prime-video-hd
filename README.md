# Prime Video HD

A Firefox extension that gets Prime Video to stream in **1080p** in Firefox and Zen on Windows, instead of standard definition.

[Leer en español](README.es.md)

## Why Prime Video plays in SD in Firefox

In Firefox, Prime Video uses Widevine, which runs in software and cannot confirm HDCP to the player. The player gets a licence error, stores a "SD only" quality override in the site's `localStorage` and stays in SD. With PlayReady, the DRM built into Windows, the HDCP requirement is met, but Prime Video only offers PlayReady to Microsoft Edge, and even then tries Widevine first.

## What it does

Before the Prime Video player loads, the extension:

1. makes the page see the user agent of Microsoft Edge on Windows;
2. hides Widevine from the player, so it picks PlayReady;
3. clears the stored "SD only" override, so the player starts fresh.

It runs only on `www.primevideo.com` and `www.amazon.es/gp/video/`. It has no settings and no toolbar button.

## Requirements

- **Windows**, Firefox or Zen 140 or later, with *Play DRM-controlled content* enabled.
- PlayReady must be available to the site. In `about:config`, set `media.eme.mfcdm.origin-filter.enabled` to `3`.

## Install

1. Download `prime-video-hd-<version>.xpi` from the [latest release](https://github.com/Jorc0/prime-video-hd/releases/latest).
2. Open it with the browser (or drag it onto a browser window) and accept.

The file is signed by Mozilla and the extension **updates itself**: the browser checks this repository's [update manifest](https://jorc0.github.io/prime-video-hd/updates.json) and installs new releases automatically. It is distributed only here, not on addons.mozilla.org.

## Use at your own risk

This extension changes how the site identifies your browser (user agent and available DRM systems). It may stop working at any time if Amazon changes its player, and it is not supported by Amazon. Use it at your own risk.

## Privacy

The extension collects nothing and sends nothing anywhere: no analytics, no telemetry, no network requests of its own, no stored data. The only thing it touches besides the page's view of the browser is Prime Video's own quality override in the site's `localStorage`, which it deletes.

## Development

Load it temporarily from `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → `manifest.json`.

```sh
npx web-ext@8 lint --self-hosted      # lint the package
node herramientas/publicar.mjs        # maintainer: sign on AMO (unlisted), GitHub release, docs/updates.json
```

## Disclaimer

This is an independent project. It is not affiliated with, endorsed by or sponsored by Amazon or Prime Video. All trademarks belong to their owners.

## License

[MIT](LICENSE)
