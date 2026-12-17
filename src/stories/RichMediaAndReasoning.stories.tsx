import type { Meta, StoryObj } from "@storybook/react-vite"
import { Chat } from "../sidepanel/Chat"
import { Markdown } from "../components/Markdown"
import type { ChatMessage } from "../shared/types"
import * as fixtures from "./fixtures"

const meta = {
  title: "User Journeys/Rich Media & Reasoning",
  parameters: { layout: "centered" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

const SAMPLE_SVG_1 =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" rx="16" fill="#f8fafc"/><rect x="32" y="32" width="576" height="56" rx="10" fill="#0f172a"/><text x="56" y="67" fill="#ffffff" font-family="sans-serif" font-size="20" font-weight="600">Checkout Audit · Before Fix</text><rect x="32" y="116" width="268" height="180" rx="12" fill="#fee2e2" stroke="#ef4444" stroke-width="2"/><text x="56" y="160" fill="#991b1b" font-family="sans-serif" font-size="16" font-weight="600">Missing label on email input</text><rect x="340" y="116" width="268" height="180" rx="12" fill="#e2e8f0"/><text x="364" y="160" fill="#334155" font-family="sans-serif" font-size="15">Focus ring obscured</text></svg>`,
  )

const SAMPLE_SVG_2 =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" rx="16" fill="#f0fdf4"/><rect x="32" y="32" width="576" height="56" rx="10" fill="#065f46"/><text x="56" y="67" fill="#ffffff" font-family="sans-serif" font-size="20" font-weight="600">Checkout Audit · After Fix</text><rect x="32" y="116" width="576" height="180" rx="12" fill="#dcfce7" stroke="#16a34a" stroke-width="2"/><text x="56" y="170" fill="#14532d" font-family="sans-serif" font-size="18" font-weight="600">All form labels &amp; keyboard focus verified</text></svg>`,
  )

const RICH_MESSAGES: ChatMessage[] = [
  {
    kind: "user",
    id: "u_rich",
    text: "Explain the request flow with a diagram, show the fix snippet, and compare before/after screenshots.",
    time: fixtures.fixtureTime,
  },
  {
    kind: "assistant",
    id: "a_step1",
    text: "",
    reasoning: "Step 1: Inspect the active checkout tab accessibility tree to find missing labels and focus traps.",
    tools: [fixtures.tools[0]],
    time: fixtures.fixtureTime + 100,
    streaming: false,
  },
  {
    kind: "assistant",
    id: "a_step2",
    text: "",
    reasoning: "Step 2: Locate the email input reference and check console output for validation warnings.",
    tools: [fixtures.tools[1], fixtures.tools[2]],
    time: fixtures.fixtureTime + 200,
    streaming: false,
  },
  {
    kind: "assistant",
    id: "a_step3",
    reasoning: "Step 3: Synthesize the architecture diagram, code fix, and visual comparison into one concise reply.",
    tools: [],
    time: fixtures.fixtureTime + 300,
    streaming: false,
    text: [
      "### Request & Render Flow",
      "",
      "```mermaid",
      "flowchart LR",
      "  User[Side Panel] --> SW[Service Worker]",
      "  SW --> Relay[Loopback Relay]",
      "  Relay --> Tab[Isolated Tab Group]",
      "  Tab -->|DOM / CDP| SW",
      "```",
      "",
      "### Recommended Fix",
      "",
      "```tsx",
      "<label htmlFor=\"email\">Email address</label>",
      "<input id=\"email\" type=\"email\" required />",
      "```",
      "",
      "### Visual Comparison",
      "",
      `![Before fix](${SAMPLE_SVG_1} "Before fix")`,
      "",
      `![After fix](${SAMPLE_SVG_2} "After fix")`,
    ].join("\n"),
  },
]

function NarrowPanel({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        width: "min(360px, calc(100vw - 16px))",
        height: 760,
        border: "1px solid var(--line)",
        borderRadius: 16,
        overflow: "hidden",
        boxShadow: "var(--shadow)",
        display: "flex",
        flexDirection: "column",
        background: "var(--bg, #fff)",
      }}
    >
      <div className="app" style={{ height: "100%", minHeight: 0 }}>
        {children}
      </div>
    </div>
  )
}

export const GroupedReasoningAndRichMedia: Story = {
  render: () => (
    <NarrowPanel>
      <Chat messages={RICH_MESSAGES} busy={false} onSuggestion={() => {}} />
    </NarrowPanel>
  ),
}

export const StreamingMermaidUnclosed: Story = {
  render: () => (
    <NarrowPanel>
      <div style={{ padding: 14 }}>
        <Markdown
          streaming
          text={"Generating architecture diagram…\n\n```mermaid\nflowchart TD\n  A[Start] -->"}
        />
      </div>
    </NarrowPanel>
  ),
}
