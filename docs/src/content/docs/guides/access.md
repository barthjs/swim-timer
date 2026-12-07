---
title: Login and network access
description: Protect the web interface, serve it over HTTPS, and run it behind a reverse proxy.
sidebar:
  order: 10
---

Swim-Timer is meant for a local network. This page describes the login, HTTPS, and what to set when a reverse proxy
or another website sits in front of it.

## Login

| Pages                                      | Login                                                     |
| ------------------------------------------ | --------------------------------------------------------- |
| Meet data page, editor, configuration page | Required                                                  |
| Dashboard, Meet page, scoreboard, overlays | Not required, so streaming software can load the overlays |

- The password is the setting `APP_SECRET`. Without it, the login accepts an empty password.
- Set a password whenever Swim-Timer is reachable from a network you do not control.

## HTTPS

- With HTTPS enabled and no certificate files set, Swim-Timer generates a self-signed certificate for its addresses
  in the local network, which browsers warn about.
- Streaming software usually rejects a self-signed certificate in browser sources, so use plain HTTP or a trusted
  certificate for the overlays.
- A response over HTTPS from Swim-Timer itself carries HSTS for a year, unless its host is `localhost` or an IP address,
  where the header would force HTTPS on every other service of the host. A self-signed certificate keeps browsers
  from applying it.
- [Server](../reference/settings.md#server) describes the settings.

## Reverse proxy

- Swim-Timer takes the address of the client from `X-Forwarded-For` only if the proxy is trusted. By default,
  only proxies on the same computer are trusted.
- Every line of `X-Forwarded-For` counts in the order received, and the first address from the right that no trusted
  proxy holds is the client. `X-Real-IP` is ignored, so a proxy that only sets this header has to set
  `X-Forwarded-For` instead.
- The rate limits count an IPv6 address as its /64 network, since one connection usually owns a whole /64.
- A proxy on another host or in a container network must be listed in `SERVER_TRUSTED_PROXIES`.
  Otherwise, all clients share its address and its rate limits.
- The proxy has to forward websocket connections, since the overlays receive the live heat through one.
- The proxy should pass the security headers of Swim-Timer through.
- A proxy that serves only HTTPS may add `Strict-Transport-Security`.

## Websites that use the API

- A website on another domain can only use the API in the browser if its origin is listed in
  `SERVER_CORS_ALLOWED_ORIGINS`.
- `*` lets every origin read data, while requests that change data need the origin listed explicitly.
