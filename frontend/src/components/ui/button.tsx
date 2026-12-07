import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer",
  {
    variants: {
      variant: {
        default: "bg-[var(--hue)] text-primary-foreground! hover:bg-[var(--hue)]/90",
        destructive:
          "bg-destructive text-destructive-foreground! hover:bg-destructive/90",
        outline:
          "border border-input bg-background text-foreground! hover:bg-accent hover:text-accent-foreground!",
        secondary:
          "bg-secondary text-secondary-foreground! hover:bg-secondary/80",
        ghost: "text-foreground! hover:bg-accent hover:text-accent-foreground!",
        link: "text-[var(--hue)]! underline-offset-4 hover:underline",
        brand: "bg-[var(--hue)] text-primary-foreground! hover:bg-[var(--hue)]/90",
        brandOutline:
          "border border-input bg-background text-foreground! hover:border-[var(--hue)]/40 hover:bg-[var(--hue)]/10 hover:text-[var(--hue)]!",
        brandSecondary:
          "bg-secondary text-secondary-foreground! hover:bg-[var(--hue)]/10 hover:text-[var(--hue)]!",
        dangerSoft:
          "border border-destructive/35 bg-destructive/10 text-destructive! hover:border-destructive/50 hover:bg-destructive/15",
        dangerGhost:
          "text-muted-foreground! hover:bg-destructive/10 hover:text-destructive!",
        dangerOutline:
          "border border-input bg-background text-foreground! hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive!",
        successOutline:
          "border border-input bg-background text-foreground! hover:border-[var(--positive)]/40 hover:bg-[var(--positive)]/10 hover:text-[var(--positive)]!",
        successGhost: "text-foreground! hover:bg-[var(--positive)]/10 hover:text-[var(--positive)]!",
        warningSecondary:
          "bg-secondary text-secondary-foreground! hover:bg-[var(--pill-warning-bg)] hover:text-[var(--pill-warning-ink)]!",
        brandGhost: "text-foreground! hover:bg-[var(--hue)]/10 hover:text-[var(--hue)]!",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-md px-3",
        lg: "h-11 rounded-md px-8",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
