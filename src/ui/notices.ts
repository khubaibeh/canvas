import type { App } from "../api.ts"
import { button, el } from "./dom.ts"
import { nameControl, setHintSide } from "./hint.ts"
import { icons } from "./icons.ts"

const howTo = `board({
  frames: [
    { title: "Marketing", frames: [
      { id: "home", src: "/designs/home.html" }
    ] }
  ]
})`

export const mountNotices = (ui: HTMLElement, app: App): void => {
  const blank = el("div", "fb-blank fb-panel")
  const heading = el("h2", "", "No frames yet")
  const text = el("p", "", "Put HTML files in the designs folder, or list frames in the board config:")
  const code = el("pre", "")
  code.textContent = howTo
  blank.append(heading, text, code)
  blank.hidden = true

  const issues = el("section", "fb-issues fb-panel")
  issues.setAttribute("aria-label", "Config issues")
  issues.setAttribute("role", "alert")
  const header = el("header", "", icons.alert)
  setHintSide(header, "below")
  const label = el("span", "")
  const toggle = button("fb-ib", icons.caret, { label: "Collapse" }, "toggle")
  header.append(label, toggle)
  const list = el("ul", "")
  issues.append(header, list)
  issues.hidden = true
  ui.append(blank, issues)

  toggle.addEventListener("click", () => {
    const closed = issues.classList.toggle("fb-closed")
    nameControl(toggle, { label: closed ? "Expand" : "Collapse" })
  })

  const paintBlank = (): void => {
    blank.hidden = app.frames().length > 0
  }

  const paintIssues = (): void => {
    const found = app.issues()
    issues.hidden = found.length === 0
    label.textContent = found.length === 1 ? "1 config issue" : `${found.length} config issues`
    list.replaceChildren(
      ...found.map((issue) => {
        const item = el("li", "")
        const path = el("code", "")
        path.textContent = issue.path
        const message = el("p", "")
        message.textContent = issue.message
        item.append(path, message)
        return item
      })
    )
  }

  app.on("frames", paintBlank)
  app.on("issues", paintIssues)
  paintBlank()
  paintIssues()
}
