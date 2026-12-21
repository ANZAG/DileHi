import { useToast } from "@/hooks/use-toast";
import { Haken } from "@/components/ui/haken";
import { Toast, ToastClose, ToastDescription, ToastProvider, ToastTitle, ToastViewport } from "@/components/ui/toast";

export function Toaster() {
  const { toasts } = useToast();

  return (
    // Ohne eigene Namen hiessen die Meldungen „Notification“, ihr Bereich
    // „Notifications (F8)“ – auf einer deutschen Seite.
    <ToastProvider label="Meldung">
      {toasts.map(function ({ id, title, description, action, ...props }) {
        return (
          <Toast key={id} {...props}>
            {props.variant === "erfolg" && <Haken size={18} className="text-zustand-gut" />}
            <div className="grid flex-1 gap-1">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && <ToastDescription>{description}</ToastDescription>}
            </div>
            {action}
            <ToastClose />
          </Toast>
        );
      })}
      <ToastViewport label="Meldungen ({hotkey})" />
    </ToastProvider>
  );
}
