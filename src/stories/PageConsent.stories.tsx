import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"
import { PermissionCard } from "../components/PermissionCard"

const meta = {
  component: PermissionCard,
  args: {
    request: {
      id: "page-feedback", kind: "submission", sessionID: "ses_feedback", tool: "draft.append",
      title: "将页面内容添加到草稿？", host: "feedback.example.com",
      url: "https://feedback.example.com", detail: "https://feedback.example.com · ses_feedback",
      text: "请检查结账页在窄屏下的按钮重叠。\ncheckout.png\nfeedback.json",
    },
    onDecision: fn(),
  },
} satisfies Meta<typeof PermissionCard>

export default meta
type Story = StoryObj<typeof meta>

export const Append: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await expect(canvas.queryByRole("button", { name: /本次会话|This session|Nesta sessão/ })).not.toBeInTheDocument()
    await userEvent.keyboard("{Escape}")
    await expect(args.onDecision).toHaveBeenCalledWith({ allowed: false })
  },
}

export const Send: Story = {
  args: { request: { ...meta.args.request, tool: "message.send", title: "将页面内容发送到 OpenCode？" } },
}

export const ListProject: Story = {
  args: { request: { ...meta.args.request, sessionID: undefined, tool: "sessions.list", title: "允许读取此项目的会话名称和 ID？", text: "checkout-workbench" } },
}
