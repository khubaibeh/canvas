# canvas

See all the HTML designs your agent makes on one board. canvas uses little memory, even with many designs.

<img src="docs/canvas.gif" width="100%" alt="The board shows five screens of a ferry app. A file changes and every screen changes color. Then one screen opens on the board, and one opens in full screen at phone size.">

## Why

canvas is for one person who designs with an AI agent.

- **Figma and Paper:** your agent works through an MCP server, and your plan limits its calls. With canvas, your agent only writes HTML files.
- **Plain HTML files:** the browser runs every page you open, and you can't see the pages together. canvas shows them all and runs only the ones you need.

## Memory use

| At rest | 17 designs | 51 designs |
| --- | --- | --- |
| **canvas** | **175 MB** | **225 MB** |
| Every file live on one page | 500 MB | 1,000 MB |
| One tab for each file | 745 MB | 2,100 MB |

- The board shows pictures, and at most three frames run as live pages.
- canvas saves each picture and uses it again until the file changes.
- It makes only the parts on or near your screen, and keeps at most 96 MB of them in memory.

The first time you open a folder, canvas makes the pictures. This uses up to 1 GB for about a minute.

<sub>Measured in Chromium on Linux, with the 17 designs in this repo and then three copies of them. The canvas numbers include its server.</sub>

## Start

You need Node.js 22.12 or newer.

```sh
npx @khubaibeh/canvas ./designs
```

The first run downloads Chromium, which is about 280 MB. canvas makes the pictures with it.

## Use the board

Tell your agent what to change. When it saves the file, the board shows the new version.

| Find a frame | Check other sizes |
| --- | --- |
| ![The word "trip" is in the search box. The Trips frame stays clear and the other frames fade.](docs/search.png) | ![Full screen shows the home page of the ferry app at phone size.](docs/phone.png) |
| Press `/` and type. | Press `F`, then pick a size or type one. |

- **Move:** drag or scroll.
- **Zoom:** pinch, or hold `Ctrl` and scroll.
- **Use a page:** click a frame and press `Enter`. Press `Esc` to stop.

<details>
<summary>All keys</summary>

| Key | Action |
| --- | --- |
| `Shift` + `1` | Fit the whole board |
| `Shift` + `2` | Fit the selected frames |
| `Shift` + `0` | Zoom to 100% |
| `+` / `-` | Zoom in or out |
| `/` | Search the list of frames |
| `[` | Show or hide the list of frames |
| `Enter` | Use the page in the selected frame |
| `F` | Open the selected frame in full screen |
| `←` / `→` | Go to the previous or next frame in full screen |
| `R` | Reload the selected frames |
| `K` | Play or pause motion in the selected frames |
| `I` | Show or hide the inspector |
| `T` | Switch between light and dark themes |
| `Esc` | Close the list in full screen, close full screen, stop the use of a page, or clear the selection |

</details>

<details>
<summary>Options</summary>

| Option | What it does |
| --- | --- |
| `-p`, `--port <number>` | Uses this port. The default is 5190. If the port is busy, canvas takes the next free one. |
| `--no-open` | Does not open the browser. |
| `-h`, `--help` | Shows the help text. |

</details>

<details>
<summary>Set the size of a frame</summary>

A frame is 1440 × 900. To change the size, add this tag to the `<head>` of the design:

```html
<meta name="frame" content="width=390, height=844">
```

The name of the frame comes from the page's `<title>`, or from the file name if there is no title.

</details>

<details>
<summary>Where files go</summary>

- canvas never changes your designs, and other computers can't open your board.
- The pictures go in `~/.cache/canvas`. You can delete this folder at any time.
- Chromium goes in `~/.cache/ms-playwright` on Linux and `~/Library/Caches/ms-playwright` on macOS.
- A page in full screen does not share `localStorage` with the same page on the board.

</details>

## Work on canvas

```sh
pnpm install
pnpm dev
pnpm build
```

`pnpm dev` shows the sample `designs/` folder at http://localhost:5190/. Set `DESIGNS_DIR` to use another folder. `/demo.html` shows a board with its own sections, states and sizes.

To try a build, run `node dist/cli/cli.js <folder>`.

## License

MIT
