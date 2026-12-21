(() => {
  const { screens, board, aim, tip, cursor, settings, issues, blank, icons, hint, ib, framesButton, sep, motion, choice, sizeField, list, cls, times, thumb, byId, frames } = canvas

  const home = { zoom: 0.17, x: 48, y: 105 }
  const beside = { zoom: 0.17, x: 272, y: 105 }
  const marks = { status: { terminal: "changed" } }

  screens.board = (scale) => board({ scale, view: home, hover: "board:dark", extra: cursor(1067, 88), ...marks })
  screens["board:list"] = (scale) =>
    board({
      scale,
      view: beside,
      open: true,
      selected: ["board"],
      peek: "terminal",
      tree: { hover: "terminal" },
      extra: tip(["File changed", "Reload to see it"], { look: "enter", style: "left:246px;top:698px" }) + cursor(227, 726),
      ...marks
    })
  screens["board:search"] = (scale) => board({ scale, view: beside, open: true, query: "list", tree: { first: "board:list" } })
  screens["board:dark"] = (scale) => board({ scale, theme: "dark", view: { zoom: 0.17, x: 48, y: -146 }, selected: ["color"], ...marks })

  const trio = aim(["full", "full:list", "full:mobile"], { width: 1440, height: 900, right: 288 })
  screens.selection = (scale) =>
    board({
      scale,
      view: { ...trio, y: trio.y + 48 },
      selected: ["full", "full:list", "full:mobile"],
      insp: {
        title: "3 frames",
        heading: "Showing Full screen · desktop",
        facts: [["ID", "full"], ["Size", times(1440, 900)], ["Status", "live"], ["Source", "full"], ["URL", "/designs/full.html"], ["Moves", "No"]]
      },
      ...marks
    })

  const fault = "script error: progress is not defined"
  screens.issues = (scale) =>
    board({
      scale,
      view: { zoom: 0.32, x: 48, y: -1010 },
      selected: ["terminal"],
      status: { terminal: "error" },
      errors: { terminal: fault },
      live: "2/3",
      insp: {
        title: "Terminal",
        facts: [["ID", "terminal"], ["Size", times(960, 600)], ["Status", "error"], ["Source", "terminal"], ["URL", "/designs/terminal.html"], ["Moves", "Yes"]],
        fault,
        mode: "pause",
        render: "Tiles",
        undo: true,
        rows: settings({ Render: ["tiles", "runtime"], Motion: ["pause", "runtime"], Reload: ["manual", "frame"] })
      },
      extra: issues([
        ["frames[1].frames[0].states[3]", 'repeats "mobile"'],
        ["frames[3].frames[1].sizes[1]", 'must be "desktop", "laptop", "tablet", "mobile", [width, height] or [width, "auto"]']
      ])
    })

  screens.empty = (scale) => board({ scale, view: {}, live: "0/3", extra: blank() })

  const full = ({ id, scale, device = "As set", width, height, zoom, custom = false, tall = false, open = false, extra = "" }) => {
    const frame = byId.get(id)
    const at = frames.indexOf(frame) + 1
    const w = Math.round(width * zoom)
    const h = Math.round(height * zoom)
    const draw = id === "home" ? (k) => canvas.opening(k, width) : screens[id]
    const paper = custom ? `<div class="thumb" style="width:${width}px;height:${height}px;transform:scale(${zoom})">${draw(scale * zoom)}</div>` : thumb(id, w, scale, draw)
    const grips = custom ? `<span class="grip grip-e on" data-tip="Drag to resize"></span><span class="grip grip-se" data-tip="Drag to resize"></span>${tip([times(width, height)])}` : ""
    const bar = [
      framesButton(open),
      `<button class="back"${hint("Back to board", "Esc")}>${icons.left}Board</button>`,
      `<span class="name">${frame.label}</span>`,
      custom ? "" : `<span class="dims">${times(width, height)}</span>`,
      '<span class="grow"></span>',
      custom ? sizeField(width, height, "typing") : "",
      choice(["Custom", "As set", "Tablet", "Mobile"], device, "", { Custom: "Set your own size", "As set": times(frame.w, frame.h), Tablet: times(834, 1194), Mobile: times(390, 844) }),
      sep,
      ib("minus", "Zoom out", "−"),
      `<span class="zv">${Math.round(zoom * 100)}%</span>`,
      ib("plus", "Zoom in", "+"),
      ib("fit", "Fit", "Shift 1"),
      sep,
      motion("auto", "", true),
      ib("restart", "Restart animations"),
      ib("reload", "Reload", "R"),
      ib("external", "Open in new tab"),
      sep,
      ib("left", "Previous", "←"),
      `<span class="count">${at} of ${frames.length}</span>`,
      ib("right", "Next", "→")
    ].join("")
    const panel = open || scale === 1 ? list({ place: "top", dock: open ? "open enter" : "", selected: [id], ...marks }) : ""
    return `<section class="ui fs light" aria-label="Full screen frame"><div class="bar">${bar}</div><div class="stage"><div class="${cls("page", tall && "tall")}" style="width:${w}px;height:${tall ? 832 : h}px"><div class="paper">${paper}</div>${grips}</div>${tall ? '<i class="bead" style="height:178px"></i>' : ""}</div>${panel}${extra}</section>`
  }

  screens.full = (scale) => full({ id: "home", scale, width: 1440, height: byId.get("home").h, zoom: 0.9, tall: true })
  screens["full:list"] = (scale) => full({ id: "color", scale, width: 1440, height: 900, zoom: 0.9022, open: true })
  screens["full:mobile"] = (scale) => full({ id: "home@mobile", scale, device: "Mobile", width: 390, height: 844, zoom: 0.9621 })
  screens["full:custom"] = (scale) => full({ id: "home", scale, device: "Custom", width: 1024, height: 768, zoom: 1, custom: true })

  const prompt = '<span class="path">~/work/site</span> <span class="ok">$</span>'
  const later = (delay, look, text) => `<span class="${cls("later", look)}" style="animation-delay:${delay}s">${text}</span>`
  screens.terminal = () => `<section class="term" aria-label="Terminal"><header><i></i><i></i><i></i>sam@studio: ~/work/site</header><pre>${[
    `${prompt} npx @khubaibeh/canvas --help`,
    "usage: canvas [folder] [--port &lt;number&gt;] [--no-open]",
    "",
    "Shows every .html file in the folder on a board. The folder defaults to the current one.",
    "",
    `${prompt} <span class="typed">npx @khubaibeh/canvas ./designs</span>`,
    later(1.4, "quiet", "Downloading Chrome Headless Shell (playwright chromium-headless-shell v1255)"),
    later(1.5, "quiet", `|<span style="display:inline-block;width:48ch;vertical-align:bottom"><span class="fill">${"■".repeat(48)}</span></span>| `) + later(3.8, "quiet", "100%"),
    later(3.9, "quiet", "Chrome Headless Shell downloaded to ~/.cache/ms-playwright/chromium_headless_shell-1255"),
    later(4.2, "", "canvas is showing /home/sam/work/site/designs"),
    "",
    later(4.2, "", '  <span class="url">http://localhost:5190/</span>'),
    "",
    later(4.2, "", "Press Ctrl+C to stop."),
    later(4.25, "", '<span class="block"></span>')
  ].join("\n")}</pre></section>`

  const tones = {
    light: { bg: "#efefef", paper: "#fff", ink: "#1a1a1a", soft: "#c9c9c9", bar: "#fff" },
    dark: { bg: "#1c1c1c", paper: "#efefef", ink: "#ececec", soft: "#565656", bar: "#333" }
  }
  const shape = ([x, y, w, h, color]) => `<i style="position:absolute;left:${x}%;top:${y}%;width:${w}%;height:${h}%;background:${color}"></i>`
  const wall = (tone, x = 4, right = 100) =>
    [16, 45, 74].flatMap((y, line) =>
      Array.from({ length: [6, 4, 6][line] }, (_, i) => [x + i * 18, y, 16.5, 17, (i + line * 2) % 5 === 3 ? "#1c1c1c" : line === 2 && i === 0 ? "#fff" : tone.paper]).filter(([left]) => left < right)
    )
  const sketchBoard = (tone, more = [], x, right) => [[0, 0, 100, 100, tone.bg], ...wall(tone, x, right), [1, 94, 13, 4, tone.bar], [79, 94, 20, 4, tone.bar], ...more]
  const sketchList = (x, y, h) => [[x, y, 16, h, "#fff"], ...Array.from({ length: Math.floor(h / 8) }, (_, i) => [x + 2, y + 4 + i * 8, i % 4 === 0 ? 6 : 9, 2.5, i % 4 === 0 ? "#8c8c8c" : "#c9c9c9"])]
  const sketchFull = (x, w, more = []) => [[0, 0, 100, 100, "#efefef"], [0, 0, 100, 5.3, "#e4e4e4"], [x, 7.6, w, 92, "#fff"], [x + w * 0.06, 14, w * 0.6, 6, "#1a1a1a"], [x + w * 0.06, 22, w * 0.45, 6, "#1a1a1a"], [x, 46, w, 54, "#e2e2e2"], ...more]
  const sketchSheet = (more) => [[0, 0, 100, 100, "#fff"], [5, 7, 16, 5, "#1a1a1a"], [28, 8, 34, 2.6, "#c9c9c9"], ...more]
  const lines = (x, y, count, step, w, color = "#d2d2d2") => Array.from({ length: count }, (_, i) => [x, y + i * step, w - ((i * 7) % 5) * (w / 14), 2.4, color])

  const sketches = {
    board: () => sketchBoard(tones.light),
    "board:list": () => sketchBoard(tones.light, sketchList(1, 10, 82), 19),
    "board:search": () => sketchBoard(tones.light, [[19, 0, 81, 100, "#efefefb0"], [37, 16, 16.5, 17, "#fff"], ...sketchList(1, 62, 30)], 19),
    "board:dark": () => sketchBoard(tones.dark),
    selection: () => sketchBoard(tones.light, [[3, 38, 24, 26, "#0d6efd"], [3.6, 39, 22.8, 24, "#fff"], [28, 38, 24, 26, "#0d6efd"], [28.6, 39, 22.8, 24, "#fff"], [53, 38, 24, 26, "#0d6efd"], [53.6, 39, 22.8, 24, "#fff"], [80, 0, 20, 100, "#e8e8e8"], ...lines(82, 10, 9, 8, 14)], 4, 78),
    issues: () => [[0, 0, 100, 100, "#efefef"], [4, 0, 32, 20, "#fff"], [38, 0, 32, 20, "#fff"], [4, 38, 21, 22, "#0d6efd"], [4.4, 38.6, 20.2, 20.8, "#121212"], [27, 38, 32, 62, "#fff"], [55, 2, 24, 18, "#fff"], [57, 5, 2, 3, "#cf3f37"], [80, 0, 20, 100, "#e8e8e8"], ...lines(82, 10, 9, 8, 14)],
    empty: () => [[0, 0, 100, 100, "#efefef"], [37, 37, 26, 26, "#fff"], [39, 40, 9, 3, "#1a1a1a"], [39, 48, 22, 12, "#f0f0f0"]],
    full: () => sketchFull(5, 90),
    "full:list": () => [[0, 0, 100, 100, "#efefef"], [0, 0, 100, 5.3, "#e4e4e4"], [5, 8, 45, 90, "#efefef"], [50, 8, 45, 90, "#1c1c1c"], [53, 26, 11, 12, "#3d8bff"], [66, 26, 11, 12, "#d9a13d"], [79, 26, 11, 12, "#e8625b"], ...sketchList(1, 7, 84)],
    "full:mobile": () => sketchFull(37, 26),
    "full:custom": () => sketchFull(14, 71, [[86, 48, 0.6, 6, "#1a1a1a"]]),
    color: () => [[0, 0, 50, 100, "#efefef"], [50, 0, 50, 100, "#1c1c1c"], [4, 18, 13, 14, "#0d6efd"], [18, 18, 13, 14, "#b47b14"], [32, 18, 13, 14, "#cf3f37"], [54, 18, 13, 14, "#3d8bff"], [68, 18, 13, 14, "#d9a13d"], [82, 18, 13, 14, "#e8625b"], ...lines(4, 60, 4, 8, 40, "#c9c9c9"), ...lines(54, 60, 4, 8, 40, "#565656")],
    type: () => sketchSheet([[28, 22, 60, 16, "#1a1a1a"], ...lines(28, 52, 6, 7, 50)]),
    space: () => sketchSheet([[28, 24, 6, 8, "#0d6efd"], [36, 24, 10, 8, "#0d6efd"], [48, 24, 16, 8, "#0d6efd"], [28, 46, 18, 18, "#efefef"], [50, 46, 18, 18, "#efefef"], [72, 46, 18, 18, "#efefef"], ...lines(28, 76, 2, 7, 50)]),
    layout: () => [[0, 0, 100, 100, "#efefef"], ...sketchList(1, 10, 82), [20, 16, 26, 28, "#fff"], [49, 16, 26, 28, "#fff"], [20, 62, 26, 28, "#fff"], [80, 0, 20, 100, "#e8e8e8"], [1, 94, 13, 4, "#fff"], [58, 94, 20, 4, "#fff"], [18, 0, 0.6, 100, "#0d6efd"]],
    motion: () => sketchSheet([0, 1, 2, 3].flatMap((i) => [[5 + i * 23, 24, 21, 34, "#efefef"], [9 + i * 23, 32, 13, 18, "#fff"], [5 + i * 23, 70, 14, 2.6, "#0d6efd"]])),
    icons: () => sketchSheet(Array.from({ length: 24 }, (_, i) => [29 + (i % 8) * 8.4, 26 + Math.floor(i / 8) * 18, 2.6, 4.2, "#5c5c5c"])),
    controls: () => sketchSheet(Array.from({ length: 30 }, (_, i) => [28 + (i % 5) * 13, 24 + Math.floor(i / 5) * 12, 8, 5, i % 5 === 2 ? "#d9d9d9" : "#efefef"])),
    list: () => [[0, 0, 100, 100, "#efefef"], [5, 7, 16, 5, "#1a1a1a"], ...sketchList(5, 20, 70), ...sketchList(30, 20, 40), ...sketchList(54, 20, 40), ...sketchList(78, 20, 40)],
    frames: () => [[0, 0, 100, 100, "#efefef"], [5, 7, 16, 5, "#1a1a1a"], ...Array.from({ length: 9 }, (_, i) => [5 + (i % 3) * 31, 26 + Math.floor(i / 3) * 25, 28, 17, i === 2 ? "#0d6efd" : i === 5 ? "#1c1c1c" : "#fff"])],
    panels: () => [[0, 0, 100, 100, "#efefef"], [5, 7, 16, 5, "#1a1a1a"], [5, 24, 16, 5, "#fff"], [5, 36, 22, 5, "#fff"], [34, 24, 26, 20, "#fff"], [34, 52, 26, 30, "#fff"], [72, 20, 22, 74, "#e6e6e6"], ...lines(74, 26, 8, 8, 16)],
    terminal: () => [[0, 0, 100, 100, "#121212"], [0, 0, 100, 7, "#1d1d1d"], [4, 14, 46, 3, "#7d7d7d"], [4, 24, 66, 3, "#d4d4d4"], [4, 40, 50, 3, "#6cc788"], [4, 50, 56, 3, "#7d7d7d"], [8, 66, 26, 3, "#7aa7ff"]],
    home: () => [[0, 0, 100, 100, "#efefef"], [5.5, 3.4, 58, 1.6, "#1a1a1a"], [5.5, 5.6, 44, 1.6, "#1a1a1a"], ...[11.5, 17.5].flatMap((y, line) => Array.from({ length: 5 }, (_, i) => [5.5 + i * 20, y, 18, 4, (i + line) % 4 === 3 ? "#1c1c1c" : "#fff"])), [0, 28, 100, 18, "#fff"], [5.5, 31, 40, 1.6, "#1a1a1a"], [5.5, 50, 58, 13, "#fff"], [0, 88, 100, 12, "#1c1c1c"]],
    "home@mobile": () => [[0, 0, 100, 100, "#efefef"], [5, 13, 80, 5, "#1a1a1a"], [5, 20, 66, 5, "#1a1a1a"], [5, 48, 90, 6, "#1c1c1c"], [5, 66, 62, 16, "#fff"], [72, 66, 28, 16, "#fff"]]
  }
  canvas.sketch = (id) => sketches[id]().map(shape).join("")

  const tipWait = 500
  const tipWarm = 300
  const tipGap = 6
  const tipEdge = 8
  const tipBelow = ".bulk,.bar,.insp header,.issues header"
  const tipRight = ".list,.grip"
  const wireTips = (host) => {
    let aimed = null
    let note = null
    let timer = 0
    let leftAt = Number.NEGATIVE_INFINITY

    const hide = () => {
      clearTimeout(timer)
      if (note === null) return
      note.remove()
      note = null
      leftAt = performance.now()
    }
    const show = (node, look) => {
      const side = node.closest(tipBelow) !== null ? "below" : node.closest(tipRight) !== null ? "right" : "above"
      note = canvas.make(tip(node.dataset.tip.split("|"), { keys: node.dataset.keys, look: cls("over", look), side }))
      host.append(note)
      const home = host.getBoundingClientRect()
      const own = node.getBoundingClientRect()
      const wall = (node.closest(`${tipBelow},${tipRight},.float,.strip`) ?? node).getBoundingClientRect()
      const { offsetWidth: width, offsetHeight: height } = note
      const x = side === "right" ? wall.right + tipGap : own.left + (own.width - width) / 2
      const y = side === "right" ? own.top + (own.height - height) / 2 : side === "below" ? wall.bottom + tipGap : wall.top - height - tipGap
      note.style.left = `${Math.round(Math.max(tipEdge, Math.min(home.width - width - tipEdge, x - home.left)))}px`
      note.style.top = `${Math.round(Math.max(tipEdge, Math.min(home.height - height - tipEdge, y - home.top)))}px`
    }
    host.addEventListener("pointerover", (event) => {
      const node = event.pointerType === "touch" ? null : event.target.closest("[data-tip]")
      if (node === aimed) return
      aimed = node
      hide()
      if (node === null) return
      if (performance.now() - leftAt < tipWarm) show(node, "")
      else timer = setTimeout(() => show(node, "first"), tipWait)
    })
    host.addEventListener("pointerleave", () => {
      aimed = null
      hide()
    })
    host.addEventListener("pointerdown", () => {
      hide()
      leftAt = Number.NEGATIVE_INFINITY
    }, true)
  }

  canvas.wire = (root) => {
    const host = root.firstElementChild
    wireTips(host)
    const panel = host.querySelector(":scope>.list.dock")
    const button = host.querySelector(":scope>.hl .frames-button,:scope>.bar .frames-button")
    let pinned = panel?.classList.contains("open") ?? false
    let timer = 0

    const clearShown = () => {
      for (const node of host.querySelectorAll(":scope>.tip.enter,:scope>.pointer")) node.remove()
    }
    const setOpen = (open) => {
      clearTimeout(timer)
      panel.classList.remove("enter")
      panel.classList.toggle("open", open)
      button.classList.toggle("on", open)
      if (open) return
      pinned = false
      clearShown()
    }
    host.addEventListener("pointermove", () => host.querySelector(":scope>.pointer")?.remove(), { once: true })
    if (panel !== null) {
      const wait = (open, ms) => {
        clearTimeout(timer)
        timer = setTimeout(() => setOpen(open), ms)
      }
      button.addEventListener("pointerenter", () => !panel.classList.contains("open") && wait(true, 120))
      button.addEventListener("click", () => {
        const next = !pinned
        setOpen(next)
        pinned = next
      })
      for (const node of [button, panel]) node.addEventListener("pointerleave", () => !pinned && wait(false, 200))
      panel.addEventListener("pointerenter", () => clearTimeout(timer))
      panel.addEventListener("pointerdown", () => {
        pinned = true
      })
      panel.addEventListener("pointerover", (event) => {
        clearShown()
        for (const node of panel.querySelectorAll(".row.hover")) node.classList.remove("hover")
        const id = event.target.closest(".row")?.dataset.frame
        for (const node of host.querySelectorAll(".world>.frame")) node.classList.toggle("peek", node.dataset.id === id)
      })
      panel.addEventListener("pointerleave", () => {
        for (const node of host.querySelectorAll(".world>.peek")) node.classList.remove("peek")
      })
      host.addEventListener("pointerdown", (event) => {
        if (!panel.contains(event.target) && !button.contains(event.target)) setOpen(false)
      })
    }
    root.addEventListener("click", (event) => {
      const head = event.target.closest(".sh,.gh")
      if (head !== null && !head.closest(".finding")) return head.parentElement.classList.toggle("closed")
      const line = event.target.closest(".list .row")
      if (line !== null) {
        for (const node of line.closest(".list").querySelectorAll(".row.sel")) node.classList.remove("sel")
        line.classList.add("sel")
        for (const node of host.querySelectorAll(".world>.frame")) node.classList.toggle("sel", node.dataset.id === line.dataset.frame)
        return
      }
      const copy = event.target.closest(".copy")
      if (copy !== null) {
        navigator.clipboard.writeText(copy.dataset.text)
        copy.innerHTML = icons.check
        setTimeout(() => {
          copy.innerHTML = icons.copy
        }, 1600)
        return
      }
      const pick = event.target.closest(".ms button")
      if (pick !== null) for (const node of pick.parentElement.children) node.classList.toggle("on", node === pick)
    })
  }
  canvas.make = (html) => {
    const holder = document.createElement("template")
    holder.innerHTML = html
    return holder.content.firstElementChild
  }
})()
