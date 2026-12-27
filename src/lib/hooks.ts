import { useCallback, useState } from "react";
import { ApiError } from "./client";

export interface TaskControl {
  loading: boolean;
  error: string;
  errorDetail: ApiError | Error | null;
  setError: (message: string) => void;
  clearError: () => void;
  run: (fn: () => Promise<void>) => Promise<void>;
}

export function useTask(): TaskControl {
  const [loading, setLoading] = useState(false);
  const [error, setErrorState] = useState("");
  const [errorDetail, setErrorDetail] = useState<ApiError | Error | null>(null);

  const setError = useCallback((message: string) => {
    setErrorState(message);
    setErrorDetail(message ? new Error(message) : null);
  }, []);

  const run = useCallback(async (fn: () => Promise<void>) => {
    setLoading(true);
    setErrorState("");
    setErrorDetail(null);
    try {
      await fn();
    } catch (e) {
      if (e instanceof ApiError) {
        setErrorState(e.message);
        setErrorDetail(e);
      } else {
        const msg = e instanceof Error ? e.message : "Something went wrong.";
        setErrorState(msg);
        setErrorDetail(new Error(msg));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const clearError = useCallback(() => {
    setErrorState("");
    setErrorDetail(null);
  }, []);

  return { loading, error, errorDetail, setError, clearError, run };
}
