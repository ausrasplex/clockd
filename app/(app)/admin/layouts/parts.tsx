"use client"

import { useActionState, useState } from "react"
import { toast } from "sonner"
import { Check, ClipboardCopy, FileUp } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { FormError, Notice } from "@/components/auth-card"
import { SubmitButton } from "@/components/submit-button"
import { importLayouts } from "./actions"

/** Import: a .json file (one layout, or a list from Export All), or JSON pasted from an AI. */
export function ImportDialog() {
  const [state, run] = useActionState(importLayouts, undefined)
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <FileUp />
          Import
        </Button>
      </DialogTrigger>
      <DialogContent className="rounded-3xl sm:max-w-lg">
        <DialogTitle className="text-lg font-extrabold">Import Layouts</DialogTitle>
        <DialogDescription>A .json file from Export or Export All, or paste the JSON an AI gave you. It&apos;s checked first; nothing is added if anything&apos;s wrong.</DialogDescription>
        <form action={run} className="flex flex-col gap-3">
          <FormError message={state?.error} />
          {state?.ok ? <Notice>{state.ok}</Notice> : null}
          <label className="flex flex-col gap-1.5 text-xs font-bold">
            File
            <input type="file" name="file" accept=".json,application/json" className="rounded-md bg-surface2 p-2.5 text-sm font-medium" />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-bold">
            Or paste JSON
            <textarea name="json" rows={7} spellCheck={false} placeholder='{ "format": "clockd-pdf-layout", "version": 1, … }' className="rounded-md border border-outline bg-surface2 p-3 font-mono text-xs" />
          </label>
          <SubmitButton>Import</SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Shows the instructions for an AI, with a button that copies them. */
export function AiDialog({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      toast.success("Copied. Paste it into an AI chat and say what you want.")
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("Couldn't copy: select the text and copy it instead.")
    }
  }
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <ClipboardCopy />
          Copy AI Instructions
        </Button>
      </DialogTrigger>
      <DialogContent className="rounded-3xl sm:max-w-2xl">
        <DialogTitle className="text-lg font-extrabold">Make a Layout with an AI</DialogTitle>
        <DialogDescription>
          Copy this into an AI chat (ChatGPT, Claude, Gemini…), then describe the layout or attach a photo of a paper timesheet. Paste its reply into Import.
        </DialogDescription>
        <textarea readOnly value={text} rows={12} onFocus={(e) => e.target.select()} className="rounded-md bg-surface2 p-3 font-mono text-[11px] text-muted-foreground" />
        <Button onClick={copy}>
          {copied ? <Check /> : <ClipboardCopy />}
          {copied ? "Copied" : "Copy Instructions"}
        </Button>
      </DialogContent>
    </Dialog>
  )
}
