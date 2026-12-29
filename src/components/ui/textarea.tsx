import * as React from "react"
import { cn } from "cn"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-lg border border-input bg-[rgb(12_15_23_/_0.8)] px-2.5 py-2 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/35 focus-visible:aria-invalid:border-destructive focus-visible:aria-invalid:ring-destructive/50 md:text-sm dark:bg-[rgb(12_15_23_/_0.8)] dark:disabled:bg-input/80",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
