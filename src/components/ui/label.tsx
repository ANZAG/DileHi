import * as React from "react";
import * as LabelPrimitive from "@radix-ui/react-label";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const labelVariants = cva("text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70");

const Label = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root> & VariantProps<typeof labelVariants>
>(({ className, ...props }, ref) => (
  <LabelPrimitive.Root ref={ref} className={cn(labelVariants(), className)} {...props} />
));
Label.displayName = LabelPrimitive.Root.displayName;

/**
 * Sieht aus wie eine Beschriftung, ist aber keine: die Überschrift über einer
 * Gruppe von Knöpfen oder Feldern. Ein `<label>` gehört zu genau einem Feld –
 * steht es über mehreren, liest ein Screenreader es keinem davon vor.
 */
const Gruppentitel = React.forwardRef<HTMLSpanElement, React.HTMLAttributes<HTMLSpanElement>>(
  ({ className, ...props }, ref) => <span ref={ref} className={cn(labelVariants(), className)} {...props} />,
);
Gruppentitel.displayName = "Gruppentitel";

export { Gruppentitel, Label };
