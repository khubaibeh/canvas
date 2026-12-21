(() => {
  const icons = {
    play: '<svg viewBox="0 0 24 24"><path class="f" d="M7 4.8v14.4a1 1 0 0 0 1.5.86l11.4-7.2a1 1 0 0 0 0-1.72L8.5 3.94A1 1 0 0 0 7 4.8z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><rect class="f" x="6" y="4.5" width="4" height="15" rx="1"/><rect class="f" x="14" y="4.5" width="4" height="15" rx="1"/></svg>',
    reload: '<svg viewBox="0 0 24 24"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4.5H15"/></svg>',
    restart: '<svg viewBox="0 0 24 24"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4.5H9"/></svg>',
    full: '<svg viewBox="0 0 24 24"><path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15"/></svg>',
    fit: '<svg viewBox="0 0 24 24"><path d="M4.5 8.5v-2a2 2 0 0 1 2-2h2M15.5 4.5h2a2 2 0 0 1 2 2v2M19.5 15.5v2a2 2 0 0 1-2 2h-2M8.5 19.5h-2a2 2 0 0 1-2-2v-2"/><rect x="9" y="9" width="6" height="6" rx="1"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
    left: '<svg viewBox="0 0 24 24"><path d="M14.5 6l-6 6 6 6"/></svg>',
    right: '<svg viewBox="0 0 24 24"><path d="M9.5 6l6 6-6 6"/></svg>',
    side: '<svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9.5 4.5v15"/></svg>',
    inspect: '<svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M14.5 4.5v15"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6"/><path d="M19.5 19.5l-4.3-4.3"/></svg>',
    minus: '<svg viewBox="0 0 24 24"><path d="M6 12h12"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M6 12h12M12 6v12"/></svg>',
    caret: '<svg viewBox="0 0 24 24"><path d="M9.5 6l6 6-6 6"/></svg>',
    external: '<svg viewBox="0 0 24 24"><path d="M13.5 4.5h6v6M19.5 4.5l-8 8M17.5 14v4a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18V8A1.5 1.5 0 0 1 6 6.5h4"/></svg>',
    alert: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v4.5M12 16h.01"/></svg>',
    desktop: '<svg viewBox="0 0 16 16"><rect x="1.75" y="2.75" width="12.5" height="8.5" rx="1.75"/><path d="M6 13.75h4"/></svg>',
    tablet: '<svg viewBox="0 0 16 16"><rect x="3" y="1.75" width="10" height="12.5" rx="1.75"/></svg>',
    mobile: '<svg viewBox="0 0 16 16"><rect x="4.5" y="1.75" width="7" height="12.5" rx="1.75"/><path d="M7.5 11.75h1"/></svg>',
    edited: '<svg viewBox="0 0 16 16"><path d="M9.25 1.75H5a1.5 1.5 0 0 0-1.5 1.5v9.5a1.5 1.5 0 0 0 1.5 1.5h6a1.5 1.5 0 0 0 1.5-1.5V5z"/><path d="M8 6.5v3M6.5 8h3M6.5 11.5h3"/></svg>',
    failed: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.25"/><path d="M8 5v3.5M8 11h.01"/></svg>',
    pointer: '<svg viewBox="0 0 24 24"><path d="M5.5 4.5l13 5.2-5.6 1.9-2 5.9z"/><path d="M13.2 13.3l5.3 5.2"/></svg>',
    sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.5"/><path d="M12 3.5v1.5M12 19v1.5M3.5 12H5M19 12h1.5M6 6l1 1M17 17l1 1M6 18l1-1M17 7l1-1"/></svg>',
    moon: '<svg viewBox="0 0 24 24"><path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5.5 12.5l4 4 9-9"/></svg>'
  }
  const pointer = '<svg viewBox="0 0 18 18"><path d="M2.5 1.5l12 6.2-5.3 1.4-2.4 5.2z" fill="#1a1a1a" stroke="#fff" stroke-width="1.3"/></svg>'

  const siteHeight = 3921
  const states = (id, title, names) => names.map((name, i) => ({ id: i === 0 ? id : `${id}:${name}`, title, variant: name, w: 1440, h: 900 }))
  const one = (id, title, w = 1440, h = 900) => ({ id, title, variant: null, w, h })
  const sections = [
    {
      title: "Board",
      frames: [
        ...states("board", "Board", ["default", "list", "search", "dark"]),
        one("selection", "Selection"),
        one("issues", "Issues"),
        one("empty", "Empty board")
      ]
    },
    { title: "Full screen", frames: states("full", "Full screen", ["desktop", "list", "mobile", "custom"]) },
    {
      title: "Design system",
      frames: [
        one("color", "Color"),
        one("type", "Type"),
        one("space", "Space and shape"),
        one("layout", "Layout"),
        one("motion", "Motion"),
        one("icons", "Icons"),
        one("controls", "Controls"),
        one("list", "Frame list"),
        one("frames", "Frames"),
        one("panels", "Panels")
      ]
    },
    {
      title: "Getting started",
      frames: [
        one("terminal", "Terminal", 960, 600),
        { id: "home", title: "canvas", variant: "1440 wide", w: 1440, h: siteHeight },
        { id: "home@mobile", title: "canvas", variant: "mobile", w: 390, h: 844 }
      ]
    }
  ]

  let top = 0
  let floor = Number.NEGATIVE_INFINITY
  for (const section of sections) {
    let x = 0
    section.y = top + 40
    section.room = section.y - floor - 8
    for (const frame of section.frames) {
      Object.assign(frame, { x, y: section.y, section, source: frame.id.split(/[:@]/)[0], shape: frame.w >= 1024 ? "desktop" : frame.w >= 600 ? "tablet" : "mobile" })
      frame.label = frame.variant === null ? frame.title : `${frame.title} · ${frame.variant}`
      x += frame.w + 80
    }
    floor = section.y + Math.max(...section.frames.map((frame) => frame.h))
    top = floor + 480
  }
  const frames = sections.flatMap((section) => section.frames)
  const byId = new Map(frames.map((frame) => [frame.id, frame]))

  const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c])
  const times = (w, h) => `${w}\u202f×\u202f${h}`
  const cls = (...names) => names.filter(Boolean).join(" ")

  const hint = (label, keys = "") => (label === "" ? "" : ` aria-label="${esc(label)}" data-tip="${esc(label)}"${keys && ` data-keys="${esc(keys)}"`}`)
  const ib = (icon, label = "", keys = "", more = "") => `<button class="${cls("ib", more)}"${hint(label, keys)}>${icons[icon]}</button>`
  const framesButton = (open) => `<button class="${cls("ib frames-button", open && "on")}" aria-label="Frames">${icons.side}</button>`
  const sep = '<i class="sep"></i>'
  const motion = (mode, more = "", keyed = false) =>
    `<span class="${cls("ms", more)}" role="group" aria-label="Motion"${more === "off" ? ` data-tip="Can't control motion|Works only for pages on this site"` : ""}>${[["auto", "Auto", "Play while on screen"], ["play", icons.play, "Always play"], ["pause", icons.pause, "Pause"]]
      .map(([key, face, label]) => `<button class="${key === mode ? "on" : ""}"${hint(label, keyed && key === (mode === "pause" ? "play" : "pause") ? "K" : "")}>${face}</button>`)
      .join("")}</span>`
  const choice = (names, picked, more = "", notes = {}) =>
    `<span class="${cls("ms text", more)}" role="group">${names.map((name) => `<button class="${name === picked ? "on" : ""}"${notes[name] === undefined ? "" : ` data-tip="${esc(notes[name])}"`}>${name}</button>`).join("")}</span>`
  const tip = (lines, { keys = "", look = "", style = "", side = "right" } = {}) =>
    `<div class="${cls("tip", lines.length > 1 && "tall", keys && "keyed", look)}" data-side="${side}" style="${style}">${lines.map((line, i) => (i === 0 ? `<span>${esc(line)}</span>` : `<i>${esc(line)}</i>`)).join("")}${keys && `<span class="caps">${keys.split(" ").map((key) => `<kbd>${esc(key)}</kbd>`).join("")}</span>`}</div>`
  const search = (typed = "") => `<label class="${cls("search", typed && "typing")}">${icons.search}<span class="${typed ? "caretline" : ""}">${esc(typed) || "Search frames"}</span><kbd>/</kbd></label>`
  const sizeField = (w, h, more = "") => `<span class="${cls("wh", more)}"><span class="${more ? "caretline" : ""}">${w}</span>×<span>${h}</span></span>`
  const cursor = (x, y) => `<div class="pointer" style="left:${x}px;top:${y}px">${pointer}</div>`

  const flagLines = { changed: ["File changed", "Reload to see it"], error: ["Page error", "progress is not defined"] }
  const flag = (kind) => (kind ? `<span class="flag ${kind}" data-tip="${flagLines[kind].join("|")}">${icons[kind === "error" ? "failed" : "edited"]}</span>` : "")
  const mark = (text, query) => {
    const at = query === "" ? -1 : text.toLowerCase().indexOf(query)
    if (at < 0) return esc(text)
    return `${esc(text.slice(0, at))}<mark>${esc(text.slice(at, at + query.length))}</mark>${esc(text.slice(at + query.length))}`
  }
  const isMatch = (frame, query) => `${frame.label} ${frame.shape} ${frame.section.title}`.toLowerCase().includes(query)

  const row = ({ text, icon, size = "", kind = "", state = "", id = "", query = "" }) =>
    `<button class="${cls("row", state)}" data-frame="${id}"><span class="lead">${icons[icon]}</span><span class="nm">${mark(text, query)}</span>${size && `<span class="mt">${size}</span>`}${flag(kind)}</button>`

  const sectionHead = (title, count) => `<button class="sh"><span class="nm">${esc(title)}</span><span class="fold">${icons.caret}</span><span class="n">${count}</span></button>`
  const groupHead = ({ title, count, kind = "", state = "", query = "" }) =>
    `<button class="${cls("row gh", state)}"><span class="fold lead">${icons.caret}</span><span class="nm">${mark(title, query)}</span><span class="n">${count}</span>${flag(kind)}</button>`
  const kids = (html) => `<div class="kids"><div>${html}</div></div>`

  const list = ({ place = "bar", dock = null, query = "", selected = [], hover = null, first = null, status = {}, folded = [], only = null } = {}) => {
    const stateOf = (frame) => cls(selected.includes(frame.id) && "sel", hover === frame.id && "hover", first === frame.id && "first")
    const parts = sections.flatMap((section) => {
      if (only !== null && !only.includes(section.title)) return []
      const seen = section.frames.filter((frame) => query === "" || isMatch(frame, query))
      if (seen.length === 0) return []
      const sources = [...new Set(seen.map((frame) => frame.source))]
      const body = sources.map((source) => {
        const own = section.frames.filter((frame) => frame.source === source)
        const shown = seen.filter((frame) => frame.source === source)
        const line = (frame, text) => row({ text, icon: frame.shape, size: times(frame.w, frame.h), kind: status[frame.id], state: stateOf(frame), id: frame.id, query })
        if (own.length === 1) return line(own[0], own[0].label)
        const closed = query === "" && folded.includes(source)
        const has = own.some((frame) => selected.includes(frame.id))
        const head = groupHead({ title: own[0].title, count: shown.length, kind: own.map((frame) => status[frame.id]).find(Boolean), state: has ? "has" : "", query })
        return `<div class="${cls("grp", closed && "closed")}">${head}${kids(shown.map((frame) => line(frame, frame.variant)).join(""))}</div>`
      })
      return [`<div class="${cls("sec", query === "" && folded.includes(section.title) && "closed")}">${sectionHead(section.title, seen.length)}${kids(body.join(""))}</div>`]
    })
    const tree = `<div class="tree">${parts.join("")}</div>`
    const field = search(query)
    return `<aside class="${cls("list", place === "bar" ? "from-bar" : "from-top", query && "finding", dock !== null && `dock ${dock}`)}" aria-label="Frames">${place === "bar" ? tree + field : field + tree}</aside>`
  }

  const leftBar = ({ open = false, usable = true } = {}) =>
    `<div class="float hl">${framesButton(open)}${sep}<span class="lab">All frames</span>${motion(usable ? "auto" : null, usable ? "" : "off")}</div>`
  const rightBar = ({ live = "3/3", waiting = 0, zoom = 100, dark = false, inspector = false } = {}) =>
    `<div class="float hr"><span class="stats"><span>Live <i>${live}</i></span>${waiting ? `<span>Waiting <i>${waiting}</i></span>` : ""}</span>${sep}${ib("minus", "Zoom out", "−")}<span class="zv">${zoom}%</span>${ib("plus", "Zoom in", "+")}${ib("fit", "Fit all", "Shift 1")}${sep}${ib(dark ? "sun" : "moon", dark ? "Light theme" : "Dark theme", "T")}${ib("inspect", inspector ? "Close inspector" : "Open inspector", "I", inspector ? "on" : "")}</div>`
  const selectionBar = (count, mode = "auto") =>
    `<div class="float bulk"><b>${count} selected</b>${motion(mode, "", true)}${sep}${ib("reload", "Reload", "R")}${ib("fit", "Zoom to selection", "Shift 2")}${ib("full", "Step through in full screen", "F")}${sep}${ib("x", "Clear selection", "Esc")}</div>`

  const settings = (changes = {}) =>
    Object.entries({ Render: "auto", Capture: "auto", Load: "lazy", Motion: "auto", Still: "end", Reload: "auto" }).map(([key, value]) => [key, ...(changes[key] ?? [value, "default"])])
  const pairs = (rows) =>
    `<dl>${rows.map(([term, value, from]) => `<dt>${esc(term)}</dt><dd class="${from ? "" : "wide"}">${esc(value)}</dd>${from ? `<i class="${from === "runtime" ? "set" : ""}">${from}</i>` : ""}`).join("")}</dl>`
  const renderNotes = { Auto: "Live when it moves, tiles when it doesn't", Tiles: "Always image tiles", Live: "Always a live page", Image: "Always one image" }
  const inspector = ({ title, heading = "Frame", facts, fault = null, mode = "auto", render = "Auto", undo = false, rows = settings() }) =>
    `<aside class="insp" aria-label="Inspector"><header><h2>${esc(title)}</h2>${ib("x", "Close inspector", "I")}</header><div class="body"><div><h3>${esc(heading)}</h3>${pairs(facts)}${fault === null ? "" : `<p class="fault">${esc(fault)}</p>`}</div><div><h3>Runtime</h3><div class="ctl"><span>Motion</span>${motion(mode, "", true)}</div><div class="ctl"><span>Render</span>${choice(Object.keys(renderNotes), render, "", renderNotes)}</div><button class="${cls("btn", !undo && "off")}">Undo runtime changes</button></div><div><h3>Settings</h3>${pairs(rows)}</div></div></aside>`
  const issues = (rows) =>
    `<section class="issues" aria-label="Config issues"><header>${icons.alert}<span>${rows.length} config issues</span>${ib("caret", "Collapse")}</header><ul>${rows.map(([path, text]) => `<li><code>${esc(path)}</code><p>${esc(text)}</p></li>`).join("")}</ul></section>`
  const blank = () =>
    `<div class="blank"><h2>No frames yet</h2><p>Put HTML files in the designs folder, or list frames in the board config:</p><pre>board({
  frames: [
    { title: "Marketing", frames: [
      { id: "home", src: "/designs/home.html" }
    ] }
  ]
})</pre></div>`

  const tinyUnder = 210
  const tagText = { changed: "Changed", error: "Error" }
  const strip = (title, { status = null, using = false, held = false, usable = true, width = 999, mode = "auto" } = {}) => {
    const tag = using ? '<span class="tag act">Esc to exit</span>' : status ? `<span class="tag ${status}">${tagText[status]}</span>` : ""
    const controls = `<span class="ctrls">${motion(mode)}${sep}${ib("pointer", using ? "Stop using page" : "Use page", using ? "Esc" : "", cls("mode", using && "on"))}${ib("reload", "Reload", "", "rl")}${ib("full", "Full screen")}</span>`
    return `<div class="${cls("strip", held && "held", width < tinyUnder && "tiny")}"><span class="title">${esc(title)}</span>${tag}${usable || held ? controls : ""}</div>`
  }
  const errorNote = (text) => `<div class="err"><span>${esc(text)}</span></div>`

  const screens = {}
  const sketchUnder = 0.06
  const thumb = (id, width, scale = 1, draw = screens[id]) => {
    const frame = byId.get(id)
    const k = width / frame.w
    const inside = k * scale < sketchUnder ? canvas.sketch(id) : draw(k * scale)
    return `<div class="thumb" style="width:${frame.w}px;height:${frame.h}px;transform:scale(${k})">${inside}</div>`
  }

  const spot = (frame, { zoom, x, y }) => ({
    left: Math.round(x + frame.x * zoom),
    top: Math.round(y + frame.y * zoom),
    width: Math.round(frame.w * zoom),
    height: Math.round(frame.h * zoom)
  })
  const world = ({ zoom, x: ox, y: oy, width, height, scale = 1, selected = [], status = {}, errors = {}, using = null, hover = null, peek = null, query = "", mode = "auto" }) => {
    const parts = []
    for (const section of sections) {
      const room = section.room * zoom
      const left = Math.round(ox)
      const y = Math.round(oy + section.y * zoom - Math.min(64, room))
      if (room >= 56 && y < height && y > -20) parts.push(`<div class="label" style="left:${left}px;top:${y}px">${esc(section.title)}<i>${section.frames.length}</i></div>`)
    }
    for (const frame of frames) {
      const { left: x, top: y, width: w, height: h } = spot(frame, { zoom, x: ox, y: oy })
      if (x > width || y > height + 32 || x + w < 0 || y + h < 0) continue
      const look = cls("frame", selected.includes(frame.id) && "sel", peek === frame.id && "peek", query !== "" && !isMatch(frame, query) && "dim")
      const head = w < 48 ? "" : strip(frame.label, { status: status[frame.id], using: using === frame.id, held: hover === frame.id || using === frame.id, usable: scale === 1, width: w, mode })
      parts.push(`<div class="${look}" data-id="${frame.id}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px">${thumb(frame.id, w, scale)}${head}${errors[frame.id] ? errorNote(errors[frame.id]) : ""}</div>`)
    }
    return `<div class="world">${parts.join("")}</div>`
  }

  const aim = (ids, { width, height, right = 0, pad = 48, head = 64 }) => {
    const picked = ids.map((id) => byId.get(id))
    const x0 = Math.min(...picked.map((frame) => frame.x))
    const y0 = Math.min(...picked.map((frame) => frame.y))
    const x1 = Math.max(...picked.map((frame) => frame.x + frame.w))
    const y1 = Math.max(...picked.map((frame) => frame.y + frame.h))
    const zoom = Math.min(1, (width - right - pad * 2) / (x1 - x0), (height - pad * 2 - head) / (y1 - y0))
    return { zoom, x: (width - right) / 2 - ((x0 + x1) / 2) * zoom, y: (height + head) / 2 - ((y0 + y1) / 2) * zoom }
  }

  const board = ({ theme = "light", scale = 1, view, open = false, still = false, insp = null, live, waiting, extra = "", tree = {}, ...marks }) => {
    const { width = 1440, height = 900 } = view
    const right = insp === null ? 0 : 288
    const picked = marks.selected?.length ?? 0
    return `<div class="ui board ${theme}" style="--ir:${right}px">${view.zoom === undefined ? "" : world({ ...view, width, height, scale, ...marks })}${leftBar({ open, usable: view.zoom !== undefined })}${rightBar({ live, waiting, zoom: Math.round((view.zoom ?? 1) * 100), dark: theme === "dark", inspector: insp !== null })}${picked > 1 ? selectionBar(picked) : ""}${open || scale === 1 ? list({ dock: cls(open && "open", open && !still && "enter"), query: marks.query, selected: marks.selected, status: marks.status, ...tree }) : ""}${insp === null ? "" : inspector(insp)}${extra}</div>`
  }

  const show = (name) => {
    const root = document.documentElement
    let drawn = null
    const draw = () => {
      const id = screens[`${name}:${root.dataset.state}`] === undefined ? name : `${name}:${root.dataset.state}`
      if (id === drawn) return
      drawn = id
      document.body.innerHTML = screens[id](1)
      canvas.wire(document.body)
    }
    draw()
    new MutationObserver(draw).observe(root, { attributes: true, attributeFilter: ["data-state"] })
  }

  window.canvas = {
    icons, sections, frames, byId, screens, show, sketch: () => "",
    esc, times, cls, hint, ib, framesButton, sep, motion, choice, tip, search, sizeField, cursor, flag, row, sectionHead, groupHead, kids, list,
    leftBar, rightBar, selectionBar, inspector, settings, issues, blank, strip, tinyUnder, errorNote, thumb, spot, world, aim, board
  }
})()
