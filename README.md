# canvas

canvas shows a folder of HTML designs on one zoomable board. Point it at a folder and it shows every `.html` file in it. You don't need a config file or a build step.

## Use it

Run it in a folder of designs:

```sh
npx @khubaibeh/canvas
```

Or name the folder:

```sh
npx @khubaibeh/canvas ./designs
```

The board opens in your browser. Edit a design and the board shows the change.

The first run downloads Chromium, about 280 MB. canvas uses it to turn each design into sharp image tiles. Later runs skip the download.

| Option | What it does |
| --- | --- |
| `-p`, `--port <number>` | Use this port. The default is 5190. If the port is busy, canvas takes the next free one. |
| `--no-open` | Don't open the browser. |
| `-h`, `--help` | Show the usage. |

You need Node.js 22.12 or newer.

## Set the size of a design

A design is 1440 × 900 unless it says otherwise. To change the size, add this tag to its `<head>`:

```html
<meta name="frame" content="width=390, height=844">
```

The board takes each frame's name from the page's `<title>`, or from the file name if there is no title.

## Find your way around

- Drag or scroll to pan. Pinch, or hold `Ctrl` and scroll, to zoom.
- Click a frame to select it. Press `Enter` to use the page in place.
- Press `F` to open the selected frame in full screen. Full screen can show the design at its own size, at tablet or mobile size, or at a size you type.
- Use the list button to jump to a frame, on the board or in full screen. Rest on the button to peek at the list, or click it to keep the list open. Click outside the list to close it.
- Rest on a button to see what it does and which key does the same.
- Up to three frames run as live pages at once. The rest show as image tiles.

| Key | Action |
| --- | --- |
| `Shift` + `1` | Fit the whole board |
| `Shift` + `2` | Fit the selected frames |
| `Shift` + `0` | Zoom to 100% |
| `+` / `-` | Zoom in or out |
| `/` | Search the list of frames |
| `[` | Show or hide the list of frames |
| `I` | Show or hide the inspector |
| `T` | Switch between light and dark themes |
| `R` | Reload the selected frames |
| `K` | Play or pause motion in the selected frames |
| `←` / `→` | Go to the previous or next frame in full screen |
| `Esc` | Close the list in full screen, close full screen, or clear the selection |

## Where files go

- Image tiles go in `~/.cache/canvas`. Delete the folder to clear them.
- Chromium goes in `~/.cache/ms-playwright`.

canvas listens on `127.0.0.1` only, so other computers can't reach it.

Full screen loads pages from `designs.localhost`, so the browser frees their memory when you close them. These pages don't share `localStorage` with pages on the board.

## Work on canvas

```sh
pnpm install
pnpm dev
```

`pnpm dev` serves the board for the sample `designs/` folder at http://localhost:5190/. Set `DESIGNS_DIR` to use another folder. Open `/demo.html` to see a board with hand-written sections, states and sizes.

`pnpm build` checks the types and builds the app and the command into `dist/`. To try the built command, run `node dist/cli/cli.js <folder>`.

## License

MIT
