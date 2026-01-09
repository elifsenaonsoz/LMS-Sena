import { useCallback, useMemo, useState } from "react";
import ConfirmDialog from "../components/ConfirmDialog.jsx";

export default function useConfirm() {
  const [state, setState] = useState({
    open: false,
    title: "",
    message: "",
    confirmText: "Confirm",
    cancelText: "Cancel",
    danger: false,
    resolver: null,
  });

  const confirm = useCallback((options) => {
    return new Promise((resolve) => {
      setState({
        open: true,
        title: options?.title || "Confirm",
        message: options?.message || "Are you sure?",
        confirmText: options?.confirmText || "Confirm",
        cancelText: options?.cancelText || "Cancel",
        danger: Boolean(options?.danger),
        resolver: resolve,
      });
    });
  }, []);

  const close = useCallback(() => {
    if (state.resolver) state.resolver(false);
    setState((prev) => ({ ...prev, open: false, resolver: null }));
  }, [state.resolver]);

  const accept = useCallback(() => {
    if (state.resolver) state.resolver(true);
    setState((prev) => ({ ...prev, open: false, resolver: null }));
  }, [state.resolver]);

  const ConfirmUI = useMemo(() => {
    return (
      <ConfirmDialog
        open={state.open}
        title={state.title}
        message={state.message}
        confirmText={state.confirmText}
        cancelText={state.cancelText}
        danger={state.danger}
        onConfirm={accept}
        onCancel={close}
      />
    );
  }, [accept, close, state]);

  return { confirm, ConfirmUI };
}
