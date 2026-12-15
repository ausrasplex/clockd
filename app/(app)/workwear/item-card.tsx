"use client"

import { useActionState, useState } from "react"
import { toast } from "sonner"
import { ImageOff, Plus } from "lucide-react"
import { FormError } from "@/components/auth-card"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Pick } from "@/components/ui/pick"
import { SubmitButton } from "@/components/submit-button"
import type { SizeOption } from "@/lib/workwear"
import { requestItem } from "./actions"

export type CardItem = { id: string; name: string; description: string; photo: string | null; sizes: SizeOption[]; size: string; maxQty: number }

/** An item on the list: its photo and name. Tapping it opens the photo bigger, with size, how many and Request. */
export function ItemCard({ item, sizesHint }: { item: CardItem; sizesHint: boolean }) {
  const [open, setOpen] = useState(false)
  // on success: say so and close (the request shows under Your requests)
  const [state, action] = useActionState(async (prev: Awaited<ReturnType<typeof requestItem>>, f: FormData) => {
    const res = await requestItem(prev, f)
    if (res?.ok) {
      toast.success(res.ok)
      setOpen(false)
      return undefined
    }
    return res
  }, undefined)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="lift flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left">
        <Photo src={item.photo} name={item.name} className="aspect-square w-full" />
        <span className="flex items-start gap-2 p-3">
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="line-clamp-2 text-sm font-bold">{item.name}</span>
            <span className="text-xs text-muted-foreground">{item.sizes.length ? (item.size ? `Your size: ${item.sizes.find((s) => s.value === item.size)?.label}` : "Choose a size") : "One size"}</span>
          </span>
          <Plus className="mt-0.5 size-5 flex-none text-muted-foreground" />
        </span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl sm:max-w-md">
          <DialogTitle className="pr-8 text-lg font-extrabold">{item.name}</DialogTitle>
          <Photo src={item.photo} name={item.name} className="aspect-square w-full rounded-2xl" />
          {item.description ? <DialogDescription className="whitespace-pre-line">{item.description}</DialogDescription> : <DialogDescription className="sr-only">Request {item.name}</DialogDescription>}
          <form action={action} className="flex flex-col gap-3">
            <FormError message={state?.error} />
            <input type="hidden" name="itemId" value={item.id} />
            <div className="flex gap-2">
              {item.sizes.length ? (
                <label className="flex min-w-0 flex-[2] flex-col gap-1.5 text-xs font-bold">
                  Size
                  <Pick name="size" defaultValue={item.size} placeholder="Choose…" options={item.sizes} />
                </label>
              ) : null}
              <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-xs font-bold">
                How many
                <Pick name="qty" defaultValue="1" options={Array.from({ length: item.maxQty }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))} />
              </label>
            </div>
            {item.sizes.length && !item.size && sizesHint ? <p className="text-xs text-muted-foreground">Tip: save your sizes on Me and they&apos;ll fill in here.</p> : null}
            <label className="flex flex-col gap-1.5 text-xs font-bold">
              Note (optional)
              <Input name="note" maxLength={300} placeholder="e.g. Old one tore on site" />
            </label>
            <SubmitButton>Request</SubmitButton>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function Photo({ src, name, className }: { src: string | null; name: string; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- served by the app, already sized
    <img src={src} alt={name} loading="lazy" className={`bg-white object-contain ${className ?? ""}`} />
  ) : (
    <span className={`flex items-center justify-center bg-surface2 text-muted-foreground ${className ?? ""}`}>
      <ImageOff className="size-8" />
    </span>
  )
}
