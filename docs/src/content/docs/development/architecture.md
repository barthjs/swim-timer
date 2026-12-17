---
title: Architecture
description: How the backend, the web interface, and the documentation are structured.
sidebar:
  order: 2
---

Swim-Timer is one Go binary. It reads the timing system, holds the meet data and the live heat in memory,
and serves the web interface, the overlays, and this documentation, which are built beforehand and embedded.

## Layers

Requests and commands pass through three layers, and a layer only calls the layer below it:

| Layer    | Package                        | Role                                                                |
| -------- | ------------------------------ | ------------------------------------------------------------------- |
| Input    | `internal/api`, `internal/cli` | Read and validate requests and commands, then call a service.       |
| Services | `internal/service`             | Hold the rules and call the stores and the infrastructure packages. |
| Stores   | `internal/store`               | Read and write the data.                                            |

Domain types in `internal/domain` are only used inside the backend. The API reads request types
and writes response types, so its format does not change when the internal model does.

## Assembly

`internal/app` is the only place that wires the layers and the packages together. The server and the feature tests
start the application through `app.New`. A command that needs only some parts builds just those.

The configuration in `internal/config` reads the settings from their sources. The services and the API read
no configuration themselves. They take their own options, which `internal/app` fills from the configuration.
Only the service and the handlers that manage the configuration itself use its types.

## Packages

Self-contained parts of the domain have packages of their own, since they import nothing from the API or the services:

| Package              | Role                                                                      |
| -------------------- | ------------------------------------------------------------------------- |
| `internal/omega`     | Reads the frames of the Omega transmission protocol from the byte stream. |
| `internal/serial`    | Opens serial ports and serial-over-IP bridges.                            |
| `internal/recording` | Writes and reads the recordings of the timing data.                       |

Infrastructure packages hold no business logic and import neither `config` nor the domain types:

| Package                | Role                                                                     |
| ---------------------- | ------------------------------------------------------------------------ |
| `internal/server`      | Runs the HTTP server with its middleware and security headers.           |
| `internal/media`       | Stores files locally or in S3.                                           |
| `internal/session`     | Keeps the sessions of the login in memory.                               |
| `internal/ratelimiter` | Limits requests in fixed windows.                                        |
| `internal/scheduler`   | Runs tasks on a schedule in the memory of the process.                   |
| `internal/sdnotify`    | Reports the start, the stop, and the liveness of the process to systemd. |
| `internal/health`      | Answers the liveness and readiness probes.                               |
| `internal/logging`     | Writes the log to the standard output, a rotating file, or both.         |
| `internal/update`      | Replaces the binary with the latest release.                             |
| `internal/i18n`        | Translates the texts the backend produces.                               |
| `internal/webhook`     | Delivers signed messages to webhooks.                                    |
| `internal/ws`          | Sends messages to the connected websocket clients.                       |

## Conventions

Constructors and functions take their parameters in this order:

1. `ctx context.Context`
2. the logger
3. configuration values or an options struct of the package
4. infrastructure dependencies, such as the storage
5. services and stores
6. callbacks, such as a function that stops the application
7. functional options as the variadic last parameter

Services use the concrete stores. An interface only exists where there are several implementations,
or where a test replaces something outside the process, such as the timing system.

## Web interface

The web interface in `web/` is a Vue application with Nuxt UI and Tailwind CSS:

| Folder                                 | Content                                                                 |
| -------------------------------------- | ----------------------------------------------------------------------- |
| `src/api`                              | The client of the API with one repository per resource.                 |
| `src/pages`                            | One component per page, with the layouts in `src/layouts`.              |
| `src/components`                       | Components by feature, with reusable blocks such as `table` and `form`. |
| `src/composables`                      | Reusable logic of the components.                                       |
| `src/lib`                              | Functions without Vue.                                                  |
| `src/stores`                           | Pinia stores for state that several pages share.                        |
| `src/locales`                          | The texts of the interface in every language.                           |
| `src/overlay.ts`, `src/OverlayApp.vue` | The entry of the overlays, separate from the web interface.             |

The overlays are a second entry of the same Vite project, without Nuxt UI and Tailwind CSS, since streaming software
renders them with an old Chromium, see [Browser compatibility](../guides/overlays.md#browser-compatibility). They are
built for Chromium 90 and only use browser features available there. One page draws any layout by its name.
The components in `components/overlay` draw the content of an element in both the overlay and the editor,
with scoped CSS and the colors of the palette as CSS variables, and `lib/overlay` fills the placeholders
and decides when an element appears. The editor passes a sample heat in place of the live one.

The live heat reaches the overlays, the scoreboard, and the web interface through a websocket. Everything else goes
through the JSON API under `/api`, which the [API reference](/api/) describes. The websocket also carries:

| Message   | Sent                                                      | Data                                                           |
| --------- | --------------------------------------------------------- | -------------------------------------------------------------- |
| `hello`   | on connect                                                | the version and a hash of the settings the web interface reads |
| `health`  | on connect and when the timing device connects or drops   | the state of every dependency, as `/readyz` names it           |
| `changed` | when the meet data, a layout, or the timing status change | the name of the resource and of the changed item               |

- A page reloads once `hello` names another version or other settings, as soon as a reload loses nothing
  and nobody reads the page, since it is hidden or its route sets `meta.unattended`. Until then, it offers the reload,
  and the next navigation loads a new page. Unsaved changes that `useUnloadGuard` or `useDiscardConfirm` watch,
  and every other `useReloadHold`, keep it from reloading on its own.
- A page fetches a resource again after `changed` and after every reconnect, since it may have missed a change.
- An uncaught error shows a screen that reloads the page after 10 seconds, and after twice as long for every error
  that returns. A navigation that finds a module of an older build missing loads its target as a new page.
- A navigation without an answer from the server, or with a gateway error of a reverse proxy in front of it,
  shows the offline page of the service worker, which tries again every 10 seconds.

### Editor

The editor is built from blocks in `components/editor`, `composables/editor`, and `lib/editor`.
The layout editor describes each kind of object in `LAYOUT_KINDS` of `lib/layout/layout.ts`
by the type `ElementKind` of `lib/editor/kinds.ts`, and the blocks ask the kind instead of the object:

| Field        | Meaning                                                                              |
| ------------ | ------------------------------------------------------------------------------------ |
| `shape`      | `box` with position, size, and rotation, or `quad` with four free corners            |
| `transforms` | What the editor offers beside moving: `resize`, `rotate`, and `distort` for a `quad` |
| `groupable`  | Whether an object of the kind may stand in a group                                   |
| `count`      | An optional minimum and maximum per page or per document                             |
| `icon`       | The Lucide icon in the tool column, the layers, and the properties                   |

A layout keeps its lanes apart from the other elements. The lanes are edited in pixels of the reference resolution,
since the projection of their corners works in pixels, and the boxes stay in the fractions the layout stores.
`lib/editor/boxes.ts` and `lib/editor/tree.ts` move, scale, group, and stack the boxes, and
`lib/editor/textLayout.ts` breaks a text like the overlay draws it, with the fonts `useFontFaces` loads.

The editor and the overlays load every font as a TTF or OTF file from the backend. The build copies the fonts
that come with Swim-Timer from their npm packages into `web/dist/fonts`, as `web/vite.config.ts` lists them,
and the backend offers them like the fonts of the operating system. `internal/fontinfo` reads the names
and the vertical extent of every font without its kerning tables, since `sfnt` fails on some of them
and the backend needs no kerning.

The lane numbers are a sequence of `lib/editor/sequence.ts`, which numbers objects from 1 without gaps
apart from their order in the layout. `sharedData` of `lib/editor/shared.ts` lets the properties edit the data
of several objects together, and `rowCells` of `lib/editor/placement.ts` places the lanes of a new layout.

## Translations

The web interface and the backend are translated into every supported language:

| Texts                           | Files                                         | Test                             |
| ------------------------------- | --------------------------------------------- | -------------------------------- |
| Web interface                   | `web/src/locales/*.json`                      | `web/src/locales.test.ts`        |
| Backend, such as error messages | `internal/i18n/locales/*.json`                | `TestLocales` in `internal/i18n` |
| Documentation                   | see [Languages](./documentation.md#languages) |                                  |

- English is the default language.
- Every text exists in every language with the same keys, and the tests fail for a missing key.
- A new or changed text updates every language in the same change.
- German texts address the user with "du". Texts under shared keys, such as `errors.*` and `common.*`, stay generic.

## Documentation

The documentation in `docs/` is an Astro site with Starlight, built into `docs/dist` and embedded into the binary
like the web interface. [Documentation](./documentation.md) describes how it is written and built.
