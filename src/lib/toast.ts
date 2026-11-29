export type ToastTone = "success" | "error" | "info";

export const TOAST_EVENT = "transparelief:toast";

export function notifyToast(message: string, tone: ToastTone = "success") {
  window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: { message, tone } }));
}
