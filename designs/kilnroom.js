(() => {
  const ns = "http://www.w3.org/2000/svg"

  const pots = {
    bowl: { box: "0 0 48 30", body: "M2 4h44c0 13-9 22-22 22S2 17 2 4z", foot: "M16 25h16v5H16z", rim: [24, 4, 22, 2.4] },
    mug: { box: "0 0 42 44", body: "M4 4h26v32a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6z", foot: "M5 39a6 6 0 0 0 5 3h14a6 6 0 0 0 5-3z", handle: "M30 12c9 0 9 17 0 17", rim: [17, 4, 13, 1.8] },
    jug: { box: "0 0 36 56", body: "M12 2h12v6c0 4 10 8 10 22 0 15-8 24-16 24S2 45 2 30C2 16 12 12 12 8z", foot: "M7 49c3 3 7 5 11 5s8-2 11-5z", rim: [18, 2.6, 6, 1.2] },
    bottle: { box: "0 0 34 60", body: "M14 2h6v16c8 3 12 10 12 20 0 12-6 20-15 20S2 50 2 38c0-10 4-17 12-20z", foot: "M6 54c3 3 7 4 11 4s8-1 11-4z", rim: [17, 2.4, 3, .9] },
    plate: { box: "0 0 56 14", body: "M2 3h52c-2 6-9 9-26 9S4 9 2 3z", foot: "M18 11h20v3H18z", rim: [28, 3, 26, 1.6] },
    jar: { box: "0 0 42 48", body: "M6 12h30c4 8 4 20 0 28-3 5-8 6-15 6s-12-1-15-6c-4-8-4-20 0-28z", foot: "M9 42c3 3 7 4 12 4s9-1 12-4z", lid: "M17 2h8v4h-8zM8 6h26v5H8z", rim: [21, 6, 13, 1.4] },
    cup: { box: "0 0 26 36", body: "M3 2h20l-2 30a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z", foot: "M5 31h16l-.3 1a3 3 0 0 1-2.7 3H8a3 3 0 0 1-2.7-3z", rim: [13, 2, 10, 1.2] }
  }

  const potSvg = (shape, glaze, extra) => {
    const pot = pots[shape]
    const [cx, cy, rx, ry] = pot.rim
    const ring = extra.includes("mine") ? ` stroke="#2A45A3" stroke-width="2.5" vector-effect="non-scaling-stroke" paint-order="stroke"` : ""
    const handle = pot.handle ? `<path d="${pot.handle}" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>` : ""
    const lid = pot.lid ? `<path d="${pot.lid}" fill="currentColor"/>` : ""
    return `<svg class="pot glaze-${glaze} ${extra}" viewBox="${pot.box}" aria-hidden="true">${handle}${lid}<path d="${pot.body}" fill="currentColor"${ring}/><path d="${pot.foot}" fill="#C7AC8C"/><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#fff" opacity=".32"/></svg>`
  }

  for (const slot of document.querySelectorAll("[data-pot]")) {
    const [shape, glaze, ...extra] = slot.dataset.pot.split(" ")
    slot.outerHTML = potSvg(shape, glaze, extra.join(" "))
  }

  const steps = [
    { name: "Drying", rate: 80, to: 220 },
    { name: "Climb", rate: 200, to: 1100 },
    { name: "Slow climb to Δ6", rate: 60, to: 1222 },
    { name: "Hold at Δ6", hold: 10 / 60 },
    { name: "Drop", rate: -250, to: 1100 },
    { name: "Controlled cool", rate: -80, to: 760 },
    { name: "Cooling", rate: -110, to: 150 }
  ]
  const start = 6 + 40 / 60
  const knots = [[start, 20]]
  for (const step of steps) {
    const [t, c] = knots[knots.length - 1]
    knots.push(step.hold ? [t + step.hold, c] : [t + Math.abs((step.to - c) / step.rate), step.to])
  }
  const stepAt = (h) => {
    for (let i = 1; i < knots.length; i++) if (h < knots[i][0]) return Math.max(0, i - 1)
    return steps.length - 1
  }
  const planAt = (h) => {
    if (h <= start) return 20
    const i = stepAt(h)
    const [t0, c0] = knots[i]
    const [t1, c1] = knots[i + 1]
    return t1 === t0 ? c1 : c0 + (c1 - c0) * Math.min(1, (h - t0) / (t1 - t0))
  }
  const actualAt = (h) => (h <= start ? 20 : planAt(h - 0.04) + 1.7 * Math.sin(h * 9.1) + 0.8 * Math.sin(h * 23.7))
  const clock = (h) => {
    const m = Math.round(h * 60)
    return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`
  }
  const degrees = (c) => Math.round(c).toLocaleString("en-US")

  let made = 0
  const chart = (svg) => {
    const id = `heat${made++}`
    const W = Math.max(280, Math.round(svg.getBoundingClientRect().width) || 700)
    const H = Math.max(180, Math.round(W * Number(svg.dataset.ratio ?? 0.4)))
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`)
    const from = Number(svg.dataset.from ?? 6)
    const to = Number(svg.dataset.to ?? 22)
    const refs = svg.dataset.refs ?? "cone"
    const L = 50, R = 14, T = 16, B = 30
    const x = (h) => L + ((h - from) / (to - from)) * (W - L - R)
    const y = (c) => T + (1 - c / 1300) * (H - T - B)
    const parts = []
    parts.push(`<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${y(0)}" x2="0" y2="${y(1300)}">
      <stop offset="${500 / 1300}" stop-color="#8A857C"/><stop offset="${600 / 1300}" stop-color="#7A2214"/>
      <stop offset="${850 / 1300}" stop-color="#B8391B"/><stop offset="${1060 / 1300}" stop-color="#DC6424"/><stop offset="1" stop-color="#EE9B2F"/></linearGradient></defs>`)
    for (let c = 0; c <= 1200; c += 200) {
      parts.push(`<line class="grid" x1="${L}" x2="${W - R}" y1="${y(c)}" y2="${y(c)}"/><text x="${L - 10}" y="${y(c) + 4}" text-anchor="end">${degrees(c)}</text>`)
    }
    const every = W < 520 ? 4 : 2
    for (let h = Math.ceil(from / every) * every; h <= to; h += every) {
      parts.push(`<text x="${x(h)}" y="${H - 8}" text-anchor="middle">${clock(h)}</text>`)
    }
    if (refs === "full") {
      parts.push(`<line class="ref soft" x1="${L}" x2="${W - R}" y1="${y(573)}" y2="${y(573)}"/><text class="ref-label" x="${L + 8}" y="${y(573) - 7}">Quartz inversion, 573 °C</text>`)
    }
    parts.push(`<line class="ref" x1="${L}" x2="${W - R}" y1="${y(1222)}" y2="${y(1222)}"/><text class="ref-label strong" x="${L + 8}" y="${y(1222) - 7}">Δ6, 1,222 °C</text>`)
    const plan = [...knots.filter(([t]) => t < to), [to, planAt(to)]].map(([t, c], i) => `${i ? "L" : "M"}${x(t).toFixed(1)} ${y(c).toFixed(1)}`).join("")
    parts.push(`<path class="plan" d="${plan}"/>`)
    parts.push(`<path class="area" fill="url(#${id})"/><path class="actual" stroke="url(#${id})" pathLength="1"/>`)
    parts.push(`<g class="now"><line class="now-line" y1="${T}" y2="${H - B}"/><circle class="now-pulse" r="7"/><circle class="now-dot" r="5"/></g>`)
    svg.innerHTML = parts.join("")
    const area = svg.querySelector(".area")
    const actual = svg.querySelector(".actual")
    const now = svg.querySelector(".now")
    return (h) => {
      const points = []
      for (let t = start; t < h; t += 0.04) points.push([x(t), y(actualAt(t))])
      points.push([x(h), y(actualAt(h))])
      const line = points.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`).join("")
      actual.setAttribute("d", line)
      area.setAttribute("d", `${line}L${x(h).toFixed(1)} ${y(0)}L${x(start).toFixed(1)} ${y(0)}Z`)
      now.setAttribute("transform", `translate(${x(h).toFixed(1)} 0)`)
      for (const dot of now.querySelectorAll("circle")) dot.setAttribute("cy", y(actualAt(h)).toFixed(1))
    }
  }

  const charts = [...document.querySelectorAll("[data-chart]")].map(chart)
  const fields = [...document.querySelectorAll("[data-live]")]
  if (charts.length === 0 && fields.length === 0) return

  const peak = knots[3][0]
  let hour = 14 + 32 / 60
  const render = () => {
    const step = steps[stepAt(hour)]
    const values = {
      temp: degrees(actualAt(hour)),
      clock: clock(hour),
      step: step.name,
      stepCount: `${stepAt(hour) + 1} of ${steps.length}`,
      rate: step.hold ? "Holding" : `${step.rate > 0 ? "+" : "−"}${Math.abs(step.rate)} °C/h`,
      peak: clock(peak),
      left: `${Math.floor((peak - hour) * 60 / 60)} h ${String(Math.max(0, Math.round((peak - hour) * 60) % 60)).padStart(2, "0")} min`,
      elapsed: `${Math.floor(hour - start)} h ${String(Math.round((hour - start) * 60) % 60).padStart(2, "0")} min`
    }
    for (const field of fields) field.textContent = values[field.dataset.live]
    for (const draw of charts) draw(hour)
  }
  render()
  setInterval(() => {
    hour = Math.min(peak + 0.4, hour + 20 / 3600)
    render()
  }, 1000)
})()
