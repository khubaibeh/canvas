(() => {
  const { screens, icons, board, world, strip, leftBar, rightBar, thumb, esc } = canvas

  const command = "npx @khubaibeh/canvas"
  const repo = "https://github.com/khubaibeh/canvas"
  const logo = '<svg class="logo" viewBox="0 0 28 28" aria-hidden="true"><rect width="28" height="28" rx="7" fill="#1a1a1a"/><rect x="7" y="8" width="8" height="12" fill="#fff"/><rect x="5" y="6" width="12" height="16" fill="none" stroke="#3d8bff" stroke-width="1.5"/><rect x="19" y="8" width="4" height="7" fill="#8c8c8c"/></svg>'
  const run = `<div class="s-cmd"><span>${command}</span><button class="copy" data-text="${command}" aria-label="Copy the command">${icons.copy}</button></div>`

  const keys = [
    ["Fit the whole board", "Shift", "1"],
    ["Search the list of frames", "/"],
    ["Fit the selected frames", "Shift", "2"],
    ["Show the list of frames", "["],
    ["Zoom to 100%", "Shift", "0"],
    ["Show the inspector", "I"],
    ["Zoom in or out", "+", "-"],
    ["Switch the theme", "T"],
    ["Use the page in place", "Enter"],
    ["Reload the selected frames", "R"],
    ["Open in full screen", "F"],
    ["Play or pause motion", "K"],
    ["Next frame in full screen", "←", "→"],
    ["Close, or clear the selection", "Esc"]
  ]

  screens.home = (scale, width = 1440) => {
    const narrow = width <= 820
    const margin = Math.min(80, Math.max(20, width * 0.055556))
    const inner = Math.min(1280, width - margin * 2)
    const span = (count) => (narrow ? inner : ((inner + 24) / 12) * count - 24)
    const half = Math.round(span(6))
    const half16 = Math.round(half * 0.625)
    const third = Math.round(narrow ? inner : (inner - 48) / 3)
    const wide = Math.round(span(8))
    const wideHeight = narrow ? 420 : 560

    const wall = world({ zoom: 0.19, x: 0, y: 64 - 40 * 0.19, width, height: 720, scale, selected: ["full:list"] })
    const steps = [
      ["Your agent makes the screens", "Ask for what you need. Each screen is one file in a folder.", `<div class="shot"><pre>designs\n  <b>board.html</b>\n  <b>color.html</b>\n  <b>full.html</b>\n  <b>list.html</b>\n  <b>type.html</b></pre></div>`],
      ["canvas shows them all", "Run it on the folder. Every file becomes a frame on the board.", `<div class="shot night"><pre><b>${command} ./designs</b>\n\ncanvas is showing ~/work/site/designs\n\n<i>http://localhost:5190/</i></pre></div>`],
      ["You say what to change", "When your agent saves a file, the board shows the new version.", `<div class="shot ui"><div class="frame" style="width:${third}px;height:${Math.round(third * 0.625)}px">${thumb("color", third, scale)}${strip("Color")}</div></div>`]
    ]
    const step = ([title, text, shot], i) => `<li>${shot}<h3 class="s-h3"><span>${i + 1}</span>${title}</h3><p class="s-p">${text}</p></li>`

    const view = (title, height, inside, look = "") => `<div class="view ui" style="height:${height}px"><div class="frame ${look}"><div class="inside">${inside}</div>${strip(title, { width: 999 })}</div></div>`
    const finder = board({
      scale,
      view: { zoom: 0.2, x: 264, y: -194, width: wide, height: wideHeight },
      open: true,
      still: true,
      query: "list",
      peek: "full:list",
      tree: { first: "board:list", hover: "full:list" }
    })
    const inUse = canvas.byId.get("controls")
    const near = (half - 72) / inUse.w
    const using = board({
      scale,
      view: { zoom: near, x: 36 - inUse.x * near, y: 56 - inUse.y * near, width: half, height: half16 },
      using: "controls",
      selected: ["controls"]
    })

    return `<div class="light site">
<header class="s-top"><a class="s-mark" href="#">${logo}canvas</a><nav aria-label="Main"><a href="#how">How it works</a><a href="#keys">Keys</a><a href="${repo}">GitHub</a></nav></header>
<section class="s-hero"><h1>The best way to design with agents</h1><div><p class="s-p">Your agent makes the screens. canvas puts them all on one board, so you can look at them together and say what to change.</p>${run}</div></section>
<div class="s-wall ui" aria-hidden="true">${wall}${leftBar()}${rightBar({ zoom: 19 })}</div>
<section class="s-how" id="how"><h2 class="s-h2">How it works</h2><ol>${steps.map(step).join("")}</ol></section>
<section class="s-tour">
<article class="wide">${view("Board · search", wideHeight, finder, "sel")}<div class="words"><h3 class="s-h3">Find a frame</h3><p class="s-p">Press / and type. The other frames fade.</p></div></article>
<article>${view("Full screen · custom", half16, thumb("full:custom", half, scale))}<div class="words"><h3 class="s-h3">Check other sizes</h3><p class="s-p">Full screen shows a frame at tablet size, at mobile size, or at any size you type.</p></div></article>
<article>${view("Board · in use", half16, using)}<div class="words"><h3 class="s-h3">Use the page</h3><p class="s-p">Press Enter to click and type in a frame, right on the board.</p></div></article>
</section>
<section class="s-keys" id="keys"><div><h2 class="s-h2">Keys</h2><p class="s-p">Drag or scroll to move. Pinch, or hold Ctrl and scroll, to zoom.</p></div><dl>${keys.map(([name, ...caps]) => `<div><dt>${name}</dt><dd>${caps.map((cap) => `<kbd>${esc(cap)}</kbd>`).join("")}</dd></div>`).join("")}</dl></section>
<footer class="s-foot"><span>Needs Node.js 22.12 or newer.</span><nav aria-label="Footer"><a href="${repo}">GitHub</a><a href="https://www.npmjs.com/package/@khubaibeh/canvas">npm</a><a href="${repo}/issues">Report a bug</a></nav></footer>
</div>`
  }
  screens["home@mobile"] = (scale) => screens.home(scale, 390)
})()
