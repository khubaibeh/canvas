(() => {
  const { screens, icons, sections, times, cls, ib, sep, motion, choice, tip, search, sizeField, cursor, row, sectionHead, groupHead, kids, list, leftBar, rightBar, selectionBar, inspector, settings, issues, blank, strip, errorNote, thumb } = canvas

  const head = (title, text) => `<header class="sheet-head"><h1>${title}</h1><p>${text}</p></header>`
  const sheet = (tone, title, text, body) => `<main class="light sheet ${tone}">${head(title, text)}${body}</main>`
  const spec = (title, note, body) => `<section class="spec"><div><h2>${title}</h2><p class="note">${note}</p></div>${body}</section>`
  const cap = (title, note) => `<div class="cap"><h2>${title}</h2><p class="note">${note}</p></div>`

  const hex = { light: {}, dark: {} }
  hex.light = { canvas: "#efefef", frame: "#e2e2e2", float: "#ffffff", field: "4% black", ink: "#1a1a1a", "ink-2": "#5c5c5c", "ink-3": "#6b6b6b", hover: "4% black", on: "8% black", line: "9% black", "sel-fill": "8% blue", sel: "#0d6efd", changed: "#b47b14", error: "#cf3f37" }
  hex.dark = { canvas: "#1c1c1c", frame: "#262626", float: "#262626", field: "5% white", ink: "#ececec", "ink-2": "#a1a1a1", "ink-3": "#8f8f8f", hover: "6% white", on: "11% white", line: "8% white", "sel-fill": "12% blue", sel: "#3d8bff", changed: "#d9a13d", error: "#e8625b" }
  const level = (color) => {
    const [r, g, b] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contrast = (a, b) => {
    const [low, high] = [level(a), level(b)].sort((p, q) => p - q)
    return ((high + 0.05) / (low + 0.05)).toFixed(1)
  }
  const half = (theme, title, text) => {
    const at = hex[theme]
    const signal = (key, name) => `<li class="signal" style="background:var(--${key})"><b>${name}</b><span class="code">${at[key]}</span></li>`
    const surface = (key, name) => `<li class="surface" style="background:var(--${key})"><b>${name}</b><span class="code">${at[key]}</span></li>`
    const token = (key, name, use) => `<li><i class="chip" style="background:var(--${key})"></i><b style="font-weight:500">${name}</b><span>${use}</span><span class="code">${at[key]}</span></li>`
    const ink = (key, name, use) => token(key, name, `${use}, ${contrast(at[key], at.canvas)} to 1 on the board`)
    return `<section class="half ${theme}"><h1>${title}</h1><p class="lead-in">${text}</p><ul class="signals">${signal("sel", "Selected")}${signal("changed", "Changed")}${signal("error", "Error")}</ul><ul class="surfaces">${surface("canvas", "Board")}${surface("frame", "Loading")}${surface("float", "Panel")}${surface("field", "Field")}</ul><ul class="tokens">${ink("ink", "Ink", "Titles")}${ink("ink-2", "Ink 2", "Labels")}${ink("ink-3", "Ink 3", "Hints")}${token("hover", "Hover", "A control under the pointer")}${token("on", "On", "A pressed control, a picked row")}${token("line", "Line", "The edge of a panel")}${token("sel-fill", "Selected area", "The box a drag draws")}</ul></section>`
  }
  screens.color = () =>
    `<main class="color">${half("light", "Color", "The board stays grey so the designs on it keep their own color. Only three states use color: selected, changed and error.")}${half("dark", "Dark theme", "The names stay the same and the values change. Press T on the board to switch.")}</main>`

  const scaleRow = (style, text, size, use) => `<li><span style="${style}">${text}</span><span>${size}</span><span>${use}</span></li>`
  const cut = (size, name, use) => `<div><span style="font-variation-settings:'opsz' ${size};letter-spacing:${size === 14 ? 0 : -0.05}em">Selected</span><p class="note">${name}. ${use}</p></div>`
  const sizes = [[80, 80, -0.05, "Aa", 600], [40, 44, -0.03, "One board", 600], [22, 28, -0.018, "Find any frame", 600], [17, 26, -0.006, "Your agent makes the screens", 400], [15, 22, -0.003, "Open in full screen", 400]]
  screens.type = () =>
    sheet("", "Type", "One typeface, Inter. The app keeps it small so the designs stay in front. The website sets it large.", [
      spec("Letters", "Inter draws its letters two ways. The browser picks one by size.", `<div class="cuts">${cut(14, "Small sizes", "Wide and open, for 11 to 15 px")}${cut(32, "Large sizes", "Narrow and tight, for 32 px and up")}</div>`),
      spec("In the app", "Five sizes. Weight 600 marks a title, and 500 marks a value the user set.", `<ul class="scale">${[
        scaleRow("font-size:15px;font-weight:600", "No frames yet", "15 / 20, 600", "Card titles"),
        scaleRow("font-weight:600", "Full screen", "13 / 20, 600", "Section labels and panel titles"),
        scaleRow("font-size:12px", "Board · default", "12 / 16, 400", "Frame titles, toolbars and the inspector"),
        scaleRow("font-size:11px;letter-spacing:.005em", "Search frames", "11 / 16, 400", "The frame list, tags and tips"),
        scaleRow("font:11px/18px var(--mono)", "frames[1].frames[0]", "11 / 18, mono", "Paths, code and page errors")
      ].join("")}</ul>`),
      spec("On the website", "Large sizes set tighter. Body text never goes under 15.", `<div class="display">${sizes.map(([size, line, track, text, weight]) => `<b style="font-size:${size}px;line-height:${line}px;letter-spacing:${track}em;font-weight:${weight}">${text}</b>`).join("")}${sizes.map(([size, line]) => `<span class="note num">${size} / ${line}</span>`).join("")}</div>`),
      spec("Numbers", "Sizes, counts and zoom levels use figures of equal width, so they don't move as they change.", `<div class="figures"><div><b class="num">1440 × 900<br>1111 × 811</b><p class="note">Equal width, as in the app</p></div><div><b>1440 × 900<br>1111 × 811</b><p class="note">Default width. The lines don't match.</p></div></div>`)
    ].join(""))

  const step = (size, use) => `<li><i class="box" style="width:${size}px;height:${size}px"></i><div><h2>${size}</h2><p class="note">${use}</p></div></li>`
  const tall = (size, use) => `<li><div class="bar" style="height:${size}px">${size}</div><p class="note">${use}</p></li>`
  const corner = (name, outer, gap) =>
    `<li><div class="corner"><i style="width:84%;height:80%;border-radius:${outer * 5}px 0 0 0"></i><i style="width:calc(84% - ${gap * 5}px);height:calc(80% - ${gap * 5}px);border-radius:${(outer - gap) * 5}px 0 0 0"></i></div><div><h2>${name}</h2><p class="note">${outer} outside, ${gap} between, ${outer - gap} inside</p></div></li>`
  const depth = (name, use, style) => `<li><div class="depth"><i style="${style}"></i></div><div><h2>${name}</h2><p class="note">${use}</p></div></li>`
  screens.space = () =>
    sheet("", "Space and shape", "Every gap, height and corner comes from these short lists. A new part picks from a list and adds nothing to it.", [
      spec("Gaps", "The gap grows with the distance between two parts, from buttons in a bar to a card on the board.", `<ul class="steps7">${step(2, "Between buttons in a bar")}${step(4, "Inside a toolbar")}${step(6, "Inside the list, and next to a tip")}${step(8, "List to toolbar")}${step(12, "Panels to the window edge")}${step(16, "Inside the inspector")}${step(24, "Inside a card, and between groups")}</ul>`),
      spec("Heights", "A row of controls shares one height, so text and icons sit on one line.", `<ul class="heights">${tall(20, "Switch on a frame title")}${tall(24, "List row, title button")}${tall(28, "Button, field, switch")}${tall(36, "Toolbar")}${tall(48, "Full screen bar, panel title")}</ul>`),
      spec("Corners", "The outside corner equals the inside corner plus the gap. The two curves then keep the same center.", `<ul class="corners">${corner("Switch", 8, 2)}${corner("Toolbar", 10, 4)}${corner("Frame list", 12, 6)}</ul>`),
      spec("Depth", "Frames lie flat. Toolbars rest just above them. The list and tips open over both.", `<ul class="depths">${depth("Frame", "A 1 px edge and square corners", "box-shadow:0 0 0 1px var(--edge)")}${depth("Toolbar", "A 1 px line and a soft shadow", "border-radius:10px;box-shadow:0 0 0 1px var(--line),var(--shadow)")}${depth("Frame list", "A deeper shadow, for open panels", "border-radius:12px;box-shadow:var(--lift)")}</ul>`)
    ].join(""))

  const across = (x, y, w, text, more = "") => `<i class="${cls("rule x", more)}" style="left:${x}px;top:${y}px;width:${w}px"><b>${text}</b></i>`
  const down = (x, y, h, text, more = "") => `<i class="${cls("rule y", more)}" style="left:${x}px;top:${y}px;height:${h}px"><b>${text}</b></i>`
  screens.layout = () => {
    const plain = (x, y, w, h, title, more = "") => `<div class="frame ${more}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px">${strip(title, { width: w })}</div>`
    const label = (y, title, count) => `<div class="label" style="left:276px;top:${y}px">${title}<i>${count}</i></div>`
    const body = `<div class="well measure"><div class="ui board light" style="--ir:288px"><div class="world">${label(76, "Full screen", 4)}${plain(276, 140, 316, 198, "Full screen · desktop", "sel")}${plain(610, 140, 316, 198, "Full screen · list", "sel")}${plain(944, 140, 316, 198, "Full screen · mobile")}${label(384, "Design system", 10)}${plain(276, 448, 316, 198, "Color")}${plain(610, 448, 316, 198, "Type")}${plain(944, 448, 316, 198, "Space and shape")}</div>${leftBar({ open: true })}${rightBar({ zoom: 22, inspector: true })}${selectionBar(2)}${list({ only: ["Board", "Full screen"], selected: ["full", "full:list"] })}${inspector({ title: "2 frames", heading: "Showing Full screen · desktop", facts: [["ID", "full"], ["Size", times(1440, 900)], ["Status", "live"], ["Source", "full"], ["URL", "/designs/full.html"], ["Moves", "No"]] })}${across(12, 200, 228, "228", "up")}${across(0, 300, 12, "12", "side")}${down(120, 624, 8, "8")}${down(222, 632, 36, "36")}${down(222, 668, 12, "12", "high")}${across(592, 239, 18, "80 × zoom", "up")}${down(420, 76, 64, "64")}${down(560, 108, 32, "32")}${across(1008, 600, 288, "288")}${down(506, 0, 12, "12", "low")}${down(1232, 0, 48, "48", "back")}</div></div>`
    return sheet("", "Layout", "Toolbars keep 12 px from the window edge. The list stands 8 px above its toolbar. Titles line up with the left edge of their frame.", body)
  }

  const curve = (x1, y1, x2, y2) => `<svg viewBox="-2 -14 104 118" aria-hidden="true"><path d="M0 0V100H100" stroke="var(--line-2)" stroke-width=".8"/><path d="M0 100C${x1 * 100} ${100 - y1 * 100} ${x2 * 100} ${100 - y2 * 100} 100 0" stroke="var(--sel)" stroke-width="2" stroke-linecap="round"/></svg>`
  const lane = (name, bars) => `<div class="track"><span>${name}</span><div class="lane">${bars.map(([look, from, to]) => `<i class="${look}" style="left:${from / 7}%;width:${(to - from) / 7}%"></i>`).join("")}</div></div>`
  screens.motion = () => {
    const short = `<aside class="list from-bar loop-list"><div class="tree"><div class="sec">${sectionHead("Full screen", 4)}${kids(["desktop", "list", "mobile"].map((name) => row({ text: name, icon: "desktop", state: name === "desktop" ? "sel" : "" })).join(""))}</div></div>${search()}</aside>`
    const fold = `<div class="rows-only" style="position:absolute;left:39px;top:56px;width:228px"><div class="grp"><button class="row gh"><span class="fold lead loop-caret">${icons.caret}</span><span class="nm">Board</span></button><div class="kids loop-kids"><div>${["default", "list", "search", "dark"].map((name) => row({ text: name, icon: "desktop" })).join("")}</div></div></div>${row({ text: "Selection", icon: "desktop" })}${row({ text: "Issues", icon: "desktop" })}</div>`
    const note = `<div class="rows-only" style="position:absolute;left:20px;top:88px;width:150px">${row({ text: "Controls", icon: "desktop" })}<button class="row loop-hover"><span class="lead">${icons.desktop}</span><span class="nm">Frame list</span><span class="flag changed">${icons.edited}</span></button>${row({ text: "Frames", icon: "desktop" })}${row({ text: "Panels", icon: "desktop" })}</div><div class="tip tall loop-tip" style="position:absolute;left:176px;top:108px"><span>File changed</span><i>Reload to see it</i></div><div class="loop-hand" style="position:absolute;left:156px;top:128px">${cursor(0, 0)}</div>`
    const drag = `<div style="position:absolute;left:28px;top:56px;margin:0;width:168px;height:184px" class="page"><div class="paper"></div><span class="grip grip-e loop"></span></div><div class="tip loop-tip" style="position:absolute;left:218px;top:136px">${times(768, 900)}</div><div class="loop-hand" style="position:absolute;left:202px;top:150px">${cursor(0, 0)}</div>`
    const demos = [
      ["Open the list", "It rises 6 px from its button. It waits before it opens, so a pass of the pointer does nothing.", `${short}<div class="float hl" style="padding:4px"><button class="ib loop-toggle" style="color:var(--ink)">${icons.side}</button>${sep}<span class="lab">All frames</span>${motion("auto")}</div>`],
      ["Fold a group", "The rows close up and the arrow turns at the same time. The list keeps its place.", fold],
      ["Show a tip", "The first tip waits. The next one shows at once if the pointer moves on within 300 ms.", note],
      ["Touch a handle", "The handle gets darker under the pointer. The size shows while the user drags.", drag]
    ]
    const show = demos.map(([title, text, inside]) => `<li><div class="ui well demo">${inside}</div><h2>${title}</h2><p class="note" style="max-width:290px">${text}</p></li>`).join("")
    const table = [
      lane("List opens on hover", [["wait", 0, 120], ["", 120, 360]]),
      lane("List closes", [["wait", 0, 200], ["out", 200, 360]]),
      lane("Group folds", [["", 0, 180]]),
      lane("Tip on a control", [["wait", 0, 500], ["", 500, 640]]),
      lane("Tip hides", [["out", 0, 80]]),
      lane("Key fills while held", [["", 0, 100]]),
      lane("Control changes color", [["", 0, 120]])
    ].join("")
    const ticks = [0, 100, 200, 300, 400, 500, 600].map((ms) => `<span>${ms}${ms === 0 ? " ms" : ""}</span>`).join("")
    return sheet("", "Motion", "Motion shows where a part came from, then gets out of the way. Nothing takes longer than a quarter of a second.", `<ul class="demos">${show}</ul><div class="time"><div><div class="ticks"><span></span><div>${ticks}</div></div><div class="tracks">${table}</div></div><div class="curves"><div>${curve(0.16, 1, 0.3, 1)}<p><b style="font-weight:600">Arrive</b><br><span class="note">Fast start, long stop</span></p></div><div>${curve(0.42, 0, 1, 1)}<p><b style="font-weight:600">Leave</b><br><span class="note">Slow start, no stop</span></p></div></div></div>`)
  }

  const gridLines = (size) => Array.from({ length: size + 1 }, (_, i) => `<path class="rulelines" d="M${i} 0V${size}M0 ${i}H${size}"/>`).join("")
  const plan = (size, keep, icon, look = "") => `<div class="well plan ${look}"><svg viewBox="0 0 ${size} ${size}" aria-hidden="true">${gridLines(size)}<rect class="keep" x="${keep}" y="${keep}" width="${size - keep * 2}" height="${size - keep * 2}" rx="${size / 12}"/><g>${icon.replace(/<\/?svg[^>]*>/g, "")}</g></svg></div>`
  const iconNames = { side: "Frames", inspect: "Inspector", search: "Search", fit: "Fit", full: "Full screen", pointer: "Use page", external: "New tab", play: "Play", pause: "Pause", restart: "Restart", reload: "Reload", minus: "Zoom out", plus: "Zoom in", sun: "Light", moon: "Dark", left: "Previous", right: "Next", caret: "Fold", x: "Close", alert: "Issues" }
  const smallNames = { desktop: "Desktop", tablet: "Tablet", mobile: "Mobile", edited: "Changed", failed: "Error" }
  const iconList = (names, more) => `<ul class="icon-grid ${more}">${Object.entries(names).map(([key, name]) => `<li>${icons[key]}<span>${name}</span></li>`).join("")}</ul>`
  screens.icons = () =>
    sheet("", "Icons", "Simple outlines with round ends. Only play and pause are solid, because at 12 px an outline would close up.", [
      `<div class="icon-page" style="margin-bottom:36px"><div>${plan(24, 3.5, icons.fit)}<h2>Toolbar icons</h2><p class="note" style="max-width:290px">A 24 grid with 3.5 of clear space. The line is 1.75. The app shows them at 16 px.</p></div>${iconList(iconNames, "")}</div>`,
      `<div class="icon-page"><div>${plan(16, 1.15, icons.edited, "low")}<h2>List icons</h2><p class="note" style="max-width:290px">A 16 grid with a 1.2 line, shown at 14 px. The thin line keeps a long list quiet. The shape tells the frame's width.</p></div><div>${iconList(smallNames, "small-set")}</div></div>`
    ].join(""))

  screens.controls = () => {
    const cell = (html) => `<div class="ui">${html}</div>`
    const none = "<div></div>"
    const line = (title, note, cells) => `<div class="first"><h2>${title}</h2><p class="note">${note}</p></div>${cells.map((html) => (html === null ? none : cell(html))).join("")}`
    const text = (state) => `<button class="btn ${state}">Undo changes</button>`
    const back = (state) => `<button class="back ${state}">${icons.left}Board</button>`
    const hoverSwitch = motion("auto").replace('<button class=""', '<button class="hover"')
    const focusSwitch = motion("auto").replace('<button class="on"', '<button class="on focus"')
    return sheet("", "Controls", "One look for each kind of control, in every bar and panel. A pressed control turns grey. Only Use page turns blue, because the page then takes the keyboard.", `<div class="matrix">${["", "At rest", "Under the pointer", "On, or typing", "Keyboard focus", "Not available"].map((name) => `<div class="top">${name}</div>`).join("")}${[
      line("Icon button", "28 px in bars, 24 on frames", [ib("side"), ib("side", "", "", "hover"), ib("side", "", "", "on"), ib("side", "", "", "focus"), ib("side", "", "", "off")]),
      line("Use page", "The one button that turns blue", [ib("pointer", "", "", "mode"), ib("pointer", "", "", "mode hover"), ib("pointer", "", "", "mode on"), ib("pointer", "", "", "mode focus"), ib("pointer", "", "", "mode off")]),
      line("Motion", "For one frame, some or all", [motion(null), hoverSwitch, motion("play"), focusSwitch, motion(null, "off")]),
      line("Choice", "Two to four short words", [choice(["Auto", "Tiles", "Live"], null), choice(["Auto", "Tiles", "Live"], null).replace("<button class=\"\">Tiles", "<button class=\"hover\">Tiles"), choice(["Auto", "Tiles", "Live"], "Tiles"), choice(["Auto", "Tiles", "Live"], "Tiles").replace('class="on"', 'class="on focus"'), choice(["Auto", "Tiles", "Live"], null, "off")]),
      line("Button", "Says what it does", [text(""), text("hover"), null, text("focus"), text("off")]),
      line("Back", "Says where it goes", [back(""), back("hover"), null, back("focus"), null]),
      line("Search", "Shows its key until the user types", [search(), null, search("list"), null, null]),
      line("Size", "Arrow keys and the wheel change it", [sizeField(1024, 768), null, sizeField(1024, 768, "typing"), null, null])
    ].join("")}</div>`)
  }

  screens.list = () => {
    const col = (title, note, body) => `<li>${cap(title, note)}<div class="ui large">${body}</div></li>`
    const loose = (html) => `<div class="rows-only">${html}</div>`
    const rows = [
      row({ text: "Color", icon: "desktop", size: times(1440, 900) }),
      row({ text: "Type", icon: "desktop", size: times(1440, 900), state: "hover" }),
      row({ text: "Layout", icon: "desktop", size: times(1440, 900), state: "sel" }),
      row({ text: "Motion", icon: "desktop", size: times(1440, 900), state: "sel" }),
      row({ text: "Icons", icon: "desktop", size: times(1440, 900), kind: "changed" }),
      row({ text: "Terminal", icon: "tablet", size: times(960, 600), kind: "error", state: "hover" }),
      row({ text: "mobile", icon: "mobile", size: times(390, 844) })
    ].join("")
    return sheet("tone", "Frame list", "One small list finds any frame, on the board and in full screen. Rest on its button to look, or click to keep it open. A click outside closes it.", `<ul class="columns4">${[
      col("On the board", "Opens up from the bottom bar. Search stays at the bottom, near the button.", list({ only: ["Board", "Full screen"], selected: ["board:list"] })),
      col("In full screen", "Opens down from the top bar, so search moves to the top.", list({ place: "top", only: ["Board", "Full screen"], selected: ["full:list"], folded: ["board"] })),
      col("Search", "Matches the frame, its section and its shape. Enter opens the first result.", `<div class="stack">${list({ query: "list", first: "board:list" })}${list({ query: "mobile", first: "full:mobile" })}</div>`),
      col("Rows", "The size shows under the pointer. Picked rows next to each other join up.", `<div class="stack" style="width:228px;justify-items:stretch">${loose(rows)}<div class="stack" style="gap:8px;padding:8px 0 0 6px">${tip(["File changed", "Reload to see it"])}${tip(["Page error", "progress is not defined"])}${tip(["Failed to load", "404 Not Found"])}</div></div>`)
    ].join("")}</ul>`)
  }

  screens.frames = (scale) => {
    const slot = (title, note, id, look, options = {}) => `<li><div class="ui slot"><div class="${cls("frame", look)}">${thumb(id, 306, scale)}${strip(canvas.byId.get(id).label, { width: 306, ...options })}${options.fault ? errorNote(options.fault) : ""}</div></div>${cap(title, note)}</li>`
    return sheet("tone", "Frames", "A frame is a design, a title and nothing else. Its controls show when the pointer is on the title, so they never cover the design.", `<ul class="shelf">${[
      slot("At rest", "The title sits 8 px above the frame.", "color", ""),
      slot("Pointer on the title", "The controls line up with the right edge.", "motion", "", { held: true }),
      slot("Selected", "A 2 px blue line. The title gets darker.", "type", "sel"),
      slot("Pointed at in the list", "A 1 px blue line shows where the frame is.", "icons", "peek"),
      slot("Changed", "The file is newer. Only for manual reload.", "space", "", { status: "changed" }),
      slot("Error", "The message sits on the frame.", "layout", "", { status: "error", fault: "script error: rule is not defined" }),
      slot("In use", "The page takes the pointer and the keys.", "controls", "sel", { using: true, held: true }),
      slot("Not a match", "The design fades and keeps its place.", "board:dark", "dim")
    ].join("")}</ul>`)
  }

  screens.panels = () => {
    const facts = [["ID", "terminal"], ["Size", times(960, 600)], ["Status", "error"], ["Source", "terminal"], ["URL", "/designs/terminal.html"], ["Moves", "Yes"]]
    const ui = (html) => `<div class="ui" style="display:grid;justify-items:start">${html}</div>`
    const left = [cap("Frames and motion", "Bottom left. Opens the list and moves every frame at once."), ui(leftBar()), cap("View", "Bottom right. The numbers keep their width as they change."), ui(rightBar({ zoom: 17 })), cap("Selection", "Top center. Shows when two or more frames are selected."), ui(selectionBar(3)), cap("Tips", "The name first, then the key that does the same. A second line says more."), ui(`<div class="stack">${tip(["Zoom to selection"], { keys: "Shift 2" })}${tip(["File changed", "Reload to see it"])}</div>`)].join("")
    const middle = [cap("Issues", "Top right. Each one shows its path in the config, then what to fix."), ui(issues([["frames[1].frames[0].states[3]", 'repeats "mobile"'], ["frames[3].frames[1].size", "is ignored because sizes is set"]])), cap("Empty board", "In the center. Says what to do and shows how."), ui(blank())].join("")
    const right = ui(inspector({ title: "Terminal", facts, fault: "script error: progress is not defined", mode: "pause", render: "Tiles", undo: true, rows: settings({ Render: ["tiles", "runtime"], Motion: ["pause", "runtime"], Reload: ["manual", "frame"] }) }))
    return sheet("tone", "Panels", "Toolbars and cards float over the board. The inspector joins the edge of the window, and the toolbars move over to make room.", `<div class="parts"><section>${left}</section><section>${middle}</section><section>${right}</section></div>`)
  }
})()
