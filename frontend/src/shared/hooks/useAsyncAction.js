import { useCallback, useState } from "react";

export function useAsyncAction(onSuccessRefresh) {
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const clearFeedback = useCallback(() => {
    setNotice("");
    setError("");
  }, []);

  const runAction = useCallback(
    async (targetId, taskFn, { successMessage = "", fallbackError = "Operacja nie powiodła się." } = {}) => {
      setError("");
      setNotice("");
      setBusyId(targetId);
      try {
        const result = await taskFn();
        if (successMessage) {
          setNotice(typeof successMessage === "function" ? successMessage(result) : successMessage);
        }
        if (onSuccessRefresh) {
          await onSuccessRefresh(result);
        }
        return result;
      } catch (err) {
        setError(err?.message || fallbackError);
        return null;
      } finally {
        setBusyId(null);
      }
    },
    [onSuccessRefresh],
  );

  return {
    busyId,
    notice,
    error,
    setNotice,
    setError,
    clearFeedback,
    runAction,
  };
}
