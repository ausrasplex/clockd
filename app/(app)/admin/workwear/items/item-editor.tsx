"use client"

import { useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ArrowDown, ArrowUp, Camera, Eye, EyeOff, Loader2, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react"
import { FormError } from "@/components/auth-card"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Pick } from "@/components/ui/pick"
import { Textarea } from "@/components/ui/textarea"
import { SIZE_KINDS } from "@/lib/workwear"
import type { AdminState } from "../../actions"
import { Photo } from "../../../workwear/item-card"

export type EditItem = { id: string; name: string; category: string; description: string; sizeKind: string; sizes: string[]; maxQty: number; photo: string | null }

const BLANK: EditItem = { id: "", name: "", category: "", description: "", sizeKind: "none", sizes: [], maxQty: 5, photo: null }

/** The Add Item button and its dialog. */
export function AddItem({ categories }: { categories: string[] }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button size="sm" variant="add" onClick={() => setOpen(true)}>
        <Plus />
        Add Item
      </Button>
      <ItemDialog item={BLANK} open={open} onOpenChange={setOpen} categories={categories} />
    </>
  )
}

/** Name, heading, photo, which sizes and how many: saved through /api/workwear/items so big phone photos fit. */
function ItemDialog({ item, open, onOpenChange, categories }: { item: EditItem; open: boolean; onOpenChange: (o: boolean) => void; categories: string[] }) {
  const router = useRouter()
  const [error, setError] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [kind, setKind] = useState(item.sizeKind)
  const [preview, setPreview] = useState<string | null>(item.photo)
  const [removed, setRemoved] = useState(false)
  const file = useRef<HTMLInputElement>(null)

  const reset = (o: boolean) => {
    if (o) {
      setError(undefined)
      setKind(item.sizeKind)
      setPreview(item.photo)
      setRemoved(false)
    }
    onOpenChange(o)
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSaving(true)
    setError(undefined)
    const form = new FormData(e.currentTarget)
    if (item.id) form.set("id", item.id)
    if (removed) form.set("removePhoto", "on")
    try {
      const res = await fetch("/api/workwear/items", { method: "POST", body: form })
      const out = (await res.json().catch(() => ({}))) as { ok?: string; error?: string }
      if (!res.ok || out.error) setError(out.error ?? "That didn't save. Try again.")
      else {
        toast.success(out.ok ?? "Saved.")
        onOpenChange(false)
        router.refresh()
      }
    } catch {
      setError("Couldn't reach Clock'd. Check your connection and try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl sm:max-w-lg">
        <DialogTitle className="text-lg font-extrabold">{item.id ? "Edit Item" : "Add Item"}</DialogTitle>
        <DialogDescription>People see the photo and description when they request it. Changes don&apos;t alter past requests.</DialogDescription>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <FormError message={error} />
          <div className="flex items-start gap-3">
            <button type="button" onClick={() => file.current?.click()} className="relative flex-none cursor-pointer overflow-hidden rounded-2xl border border-line" aria-label="Choose a photo">
              <Photo src={preview} name={item.name || "New item"} className="size-28" />
              <span className="absolute right-1.5 bottom-1.5 flex size-8 items-center justify-center rounded-full bg-surface shadow-menu">
                <Camera className="size-4" />
              </span>
            </button>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <input
                ref={file}
                type="file"
                name="photo"
                accept="image/*,.heic,.heif"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (!f) return
                  setRemoved(false)
                  // HEIC won't preview in most browsers; the server turns it into JPEG either way
                  setPreview(/heic|heif/i.test(f.type || f.name) ? null : URL.createObjectURL(f))
                }}
              />
              <Button type="button" variant="outline" size="xs" onClick={() => file.current?.click()}>
                <Camera />
                {preview ? "Change Photo" : "Add Photo"}
              </Button>
              {preview ? (
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  className="self-start text-muted-foreground"
                  onClick={() => {
                    if (file.current) file.current.value = ""
                    setPreview(null)
                    setRemoved(true)
                  }}
                >
                  Remove photo
                </Button>
              ) : (
                <p className="text-xs text-muted-foreground">A product photo or one taken on your phone.</p>
              )}
            </div>
          </div>
          <label className="flex flex-col gap-1.5 text-xs font-bold">
            Name
            <Input name="name" defaultValue={item.name} required maxLength={80} placeholder="e.g. Hi-Vis Polo, Short Sleeve" />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-bold">
            Heading on the list (optional)
            <Input name="category" defaultValue={item.category} maxLength={40} list="workwear-categories" placeholder="e.g. Shirts, Pants, Boots, PPE" />
            <datalist id="workwear-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-bold">
            Description (optional)
            <Textarea name="description" defaultValue={item.description} maxLength={500} rows={2} placeholder="Brand, colour, fit, where to collect…" />
          </label>
          <div className="flex gap-2">
            <label className="flex min-w-0 flex-[2] flex-col gap-1.5 text-xs font-bold">
              Sizes
              <Pick name="sizeKind" value={kind} onValueChange={setKind} options={SIZE_KINDS} />
            </label>
            <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-xs font-bold">
              Most at once
              <Input name="maxQty" type="number" inputMode="numeric" min={1} max={50} defaultValue={item.maxQty} />
            </label>
          </div>
          {kind === "custom" ? (
            <label className="flex flex-col gap-1.5 text-xs font-bold">
              The sizes it comes in
              <Input name="sizes" defaultValue={item.sizes.join(", ")} placeholder="e.g. S, M, L, XL or 7, 8, 9, 10" required />
            </label>
          ) : kind !== "none" ? (
            <p className="text-xs text-muted-foreground">Their saved size fills in; they can pick another.</p>
          ) : null}
          <Button type="submit" disabled={saving}>
            {saving ? <Loader2 className="animate-spin" /> : null}
            {item.id ? "Save" : "Add Item"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** The ⋯ at the end of an item's row (Docket's menu): Edit, Move Up/Down, Hide or Show Again, and Delete when nobody's asked for it. */
export function ItemMenu({
  item,
  active,
  canDelete,
  first,
  last,
  categories,
  setActive,
  move,
  remove,
}: {
  item: EditItem
  active: boolean
  canDelete: boolean
  first: boolean
  last: boolean
  categories: string[]
  setActive: (active: boolean) => Promise<AdminState>
  move: (dir: -1 | 1) => Promise<AdminState>
  remove: () => Promise<AdminState>
}) {
  const [editing, setEditing] = useState(false)
  const [pending, start] = useTransition()
  const run = (fn: () => Promise<AdminState>) =>
    start(async () => {
      const r = await fn()
      if (r?.error) toast.error(r.error)
      else if (r?.ok) toast.success(r.ok)
    })
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Options for ${item.name}`} disabled={pending} className="flex-none">
            {pending ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onSelect={() => setEditing(true)}>
            <Pencil />
            Edit
          </DropdownMenuItem>
          {!first ? (
            <DropdownMenuItem onSelect={() => run(() => move(-1))}>
              <ArrowUp />
              Move Up
            </DropdownMenuItem>
          ) : null}
          {!last ? (
            <DropdownMenuItem onSelect={() => run(() => move(1))}>
              <ArrowDown />
              Move Down
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={() => run(() => setActive(!active))}>
            {active ? <EyeOff /> : <Eye />}
            {active ? "Hide" : "Show Again"}
          </DropdownMenuItem>
          {canDelete ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => {
                  if (window.confirm(`Delete ${item.name}?`)) run(remove)
                }}
              >
                <Trash2 />
                Delete
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <ItemDialog item={item} open={editing} onOpenChange={setEditing} categories={categories} />
    </>
  )
}
