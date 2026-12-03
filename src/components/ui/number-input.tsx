import * as React from "react"
import { Input } from "@/components/ui/input"

/**
 * A number field that types like a text field. A plain `type="number"` input
 * bound to a number loses what is half typed: "7." turns back into "7", so a
 * dot cannot be typed, and a "0" stays in front of the next digit ("08").
 *
 * This one keeps the typed text itself and hands the parent a number (null
 * while it is empty). Only digits are let in, plus one dot when `decimal` (a
 * comma counts as a dot); a leading zero is dropped as soon as a digit follows
 * it. On leaving the field the number is kept within `min` and `max`.
 */
interface NumberInputProps
  extends Omit<React.ComponentProps<"input">, "value" | "onChange" | "type" | "min" | "max" | "step"> {
  /** A number, or the text a parent keeps in a string state ("" is empty). */
  value: number | string | null | undefined
  onValueChange: (value: number | null) => void
  /** Let a dot in: 6.5, 7.5. */
  decimal?: boolean
  min?: number
  max?: number
  /** The field to draw, when a page has its own styled input. */
  component?: React.ComponentType<React.ComponentProps<"input">>
}

function toNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null
  const n = typeof value === "number" ? value : Number(value)
  return Number.isFinite(n) ? n : null
}

function toText(value: number | string | null | undefined): string {
  const n = toNumber(value)
  return n === null ? "" : String(n)
}

/** What may stand in the field: digits, at most one dot, no zero in front of a digit. */
function cleanNumberText(raw: string, decimal: boolean): string {
  let text = raw.replace(/,/g, ".").replace(decimal ? /[^\d.]/g : /\D/g, "")
  if (decimal) {
    const dot = text.indexOf(".")
    if (dot !== -1) text = text.slice(0, dot + 1) + text.slice(dot + 1).replace(/\./g, "")
    if (text.startsWith(".")) text = "0" + text
  }
  return text.replace(/^0+(?=\d)/, "")
}

function NumberInput({
  value,
  onValueChange,
  decimal = false,
  min,
  max,
  component: Field = Input,
  onFocus,
  onBlur,
  ...props
}: NumberInputProps) {
  const [text, setText] = React.useState(() => toText(value))
  const focused = React.useRef(false)

  // Follow a value the page changed itself (a reset, a calculator). Leave the
  // text alone while it already means that number ("7." is 7) or while the
  // field is being cleared.
  const outside = toNumber(value)
  React.useEffect(() => {
    if (focused.current && text === "") return
    if (toNumber(text) !== outside) setText(outside === null ? "" : String(outside))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new value from the page re-syncs the text
  }, [outside])

  return (
    <Field
      type="text"
      inputMode={decimal ? "decimal" : "numeric"}
      value={text}
      onChange={(e) => {
        const next = cleanNumberText(e.target.value, decimal)
        setText(next)
        onValueChange(toNumber(next))
      }}
      onFocus={(e) => {
        focused.current = true
        onFocus?.(e)
      }}
      onBlur={(e) => {
        focused.current = false
        const n = toNumber(text)
        if (n !== null) {
          const kept = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n))
          setText(String(kept))
          if (kept !== n) onValueChange(kept)
        } else if (outside !== null) {
          // Emptied, but the page put a number back (it keeps 0 for empty).
          setText(String(outside))
        }
        onBlur?.(e)
      }}
      {...props}
    />
  )
}

export { NumberInput }
