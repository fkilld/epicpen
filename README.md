# InkOver

Draw over your Windows 11 screen. A personal screen annotation app, written from scratch.

## Get the app

Open the **Actions** tab, pick the newest green "Build and test on Windows" run, and download **InkOver-Windows-x64** (most PCs) from Artifacts. Unzip it and run `InkOver-Setup-x64.exe`, or `InkOver-Portable-x64.exe` to run without installing.

The exe is not code-signed, so Windows SmartScreen may warn on first run: choose **More info**, then **Run anyway**.

## Run from source

Needs [Node.js](https://nodejs.org/) 22 or newer.

```
npm install
npm start
```

`npm test` runs the unit tests, `npm run test:e2e` drives the real app, `npm run dist` builds the installer.

## Features

- Pen (with stylus pressure), highlighter, stroke eraser, multi-touch
- Line, arrow, rectangle, ellipse (hold Shift for straight angles, squares and circles)
- Text (Enter places it, Shift+Enter adds a line, Esc cancels)
- 24 colours, any-shade picker, 6 quick colours (right-click one to replace it)
- A separate size for each tool
- Whiteboard and blackboard, on all screens or one
- Laser ink: what you draw disappears by itself after 3, 5 or 10 seconds, or any time from 1 to 60 (the **Laser** button on the toolbar)
- Highlighted cursor
- Screenshot of an area or a whole screen, to the clipboard and/or a folder
- Cursor mode: clicks go to your apps while the ink stays
- Ghost mode, tray icon, draggable toolbar, multiple monitors
- Undo, redo, clear
- Editable hotkeys for every tool and action

## Default hotkeys

All start with Ctrl+Alt: C cursor, P pen, H highlighter, E eraser, T text, L line, A arrow, R rectangle, O ellipse, X clear, Z undo, Y redo, S screenshot, W whiteboard, B blackboard, F laser ink, K highlighted cursor, G ghost mode, Up/Down size, 1-6 quick colours, Q quit.

## Limits

- Exclusive fullscreen games can cover the ink; use borderless or windowed mode.
- In Zoom or Teams, share the whole screen, not one window.
