(() => {
  const { screens, icons, byId, board, spot, world, strip, tinyUnder, leftBar, rightBar, thumb, esc } = canvas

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

  const near = (width) => {
    const frame = byId.get("controls")
    const zoom = (width - 72) / frame.w
    return { zoom, x: 36 - frame.x * zoom, y: 56 - frame.y * zoom, width, height: width * 0.625 }
  }

  const opening = (scale, seen) => {
    const wall = world({ zoom: 0.19, x: 0, y: 64 - 40 * 0.19, ...seen, scale, selected: ["full:list"] })
    return `<header class="s-top"><a class="s-mark" href="#">${logo}canvas</a><nav aria-label="Main"><a href="#how">How it works</a><a href="#keys">Keys</a><a href="${repo}">GitHub</a></nav></header>
<section class="s-hero"><h1>The best way to design with agents</h1><div><p class="s-p">Your agent makes the screens. canvas puts them all on one board, so you can look at them together and say what to change.</p>${run}</div></section>
<div class="s-wall ui" aria-hidden="true">${wall}${leftBar()}${rightBar({ zoom: 19 })}</div>`
  }
  const site = (body) => `<div class="light site">${body}</div>`
  canvas.opening = (scale, width) => site(opening(scale, { width, height: 540 }))
  screens["home@mobile"] = (scale) => canvas.opening(scale, 390)

  screens.home = (scale) => {
    const half = 628
    const third = 411
    const steps = [
      ["Your agent makes the screens", "Ask for what you need. Each screen is one file in a folder.", `<div class="shot"><pre>designs\n  <b>board.html</b>\n  <b>color.html</b>\n  <b>full.html</b>\n  <b>list.html</b>\n  <b>type.html</b></pre></div>`],
      ["canvas shows them all", "Run it on the folder. Every file becomes a frame on the board.", `<div class="shot night"><pre><b>${command} ./designs</b>\n\ncanvas is showing ~/work/site/designs\n\n<i>http://localhost:5190/</i></pre></div>`],
      ["You say what to change", "When your agent saves a file, the board shows the new version.", `<div class="shot ui"><div class="frame" data-fit="thumb">${thumb("color", third, scale)}${strip("Color")}</div></div>`]
    ]
    const step = ([title, text, shot], i) => `<li>${shot}<h3 class="s-h3"><span>${i + 1}</span>${title}</h3><p class="s-p">${text}</p></li>`

    const view = (title, inside, { look = "", fit = "" } = {}) => `<div class="view ui"><div class="frame ${look}"><div class="inside"${fit && ` data-fit="${fit}"`}>${inside}</div>${strip(title)}</div></div>`
    const finder = board({
      scale,
      view: { zoom: 0.2, x: 264, y: -194, width: 846, height: 560 },
      open: true,
      still: true,
      query: "list",
      peek: "full:list",
      tree: { first: "board:list", hover: "full:list" }
    })

    const using = board({ scale, view: near(half), using: "controls", selected: ["controls"] })

    return site(`${opening(scale, { width: scale === 1 ? Infinity : 1440, height: 720 })}
<section class="s-how" id="how"><h2 class="s-h2">How it works</h2><ol>${steps.map(step).join("")}</ol></section>
<section class="s-tour">
<article class="wide">${view("Board · search", finder, { look: "sel" })}<div class="words"><h3 class="s-h3">Find a frame</h3><p class="s-p">Press / and type. The other frames fade.</p></div></article>
<article>${view("Full screen · custom", thumb("full:custom", half, scale), { fit: "thumb" })}<div class="words"><h3 class="s-h3">Check other sizes</h3><p class="s-p">Full screen shows a frame at tablet size, at mobile size, or at any size you type.</p></div></article>
<article>${view("Board · in use", using, { fit: "using" })}<div class="words"><h3 class="s-h3">Use the page</h3><p class="s-p">Press Enter to click and type in a frame, right on the board.</p></div></article>
</section>
<section class="s-keys" id="keys"><div><h2 class="s-h2">Keys</h2><p class="s-p">Drag or scroll to move. Pinch, or hold Ctrl and scroll, to zoom.</p></div><dl>${keys.map(([name, ...caps]) => `<div><dt>${name}</dt><dd>${caps.map((cap) => `<kbd>${esc(cap)}</kbd>`).join("")}</dd></div>`).join("")}</dl></section>
<footer class="s-foot"><span>Needs Node.js 22.12 or newer.</span><nav aria-label="Footer"><a href="${repo}">GitHub</a><a href="https://www.npmjs.com/package/@khubaibeh/canvas">npm</a><a href="${repo}/issues">Report a bug</a></nav></footer>`)
  }

  const fits = {
    thumb: (picture, width) => {
      picture.querySelector(":scope>.thumb").style.transform = `scale(${width / 1440})`
    },
    using: (picture, width) => {
      const view = near(width)
      for (const node of picture.querySelectorAll(":scope>.board>.world>.frame")) {
        const frame = byId.get(node.dataset.id)
        const place = spot(frame, view)
        for (const [side, size] of Object.entries(place)) node.style[side] = `${size}px`
        node.querySelector(":scope>.thumb").style.transform = `scale(${place.width / frame.w})`
        node.querySelector(":scope>.strip").classList.toggle("tiny", place.width < tinyUnder)
      }
      picture.querySelector(":scope>.board>.hr>.zv").textContent = `${Math.round(view.zoom * 100)}%`
    }
  }
  canvas.fit = (page) => {
    const sizes = new ResizeObserver((entries) => {
      for (const { target, contentRect } of entries) fits[target.dataset.fit](target, contentRect.width)
    })
    for (const picture of page.querySelectorAll("[data-fit]")) {
      if (picture.closest(".thumb") === null) sizes.observe(picture)
    }
  }
})()
