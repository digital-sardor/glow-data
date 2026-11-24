import type { Instrumentation } from "next";

export const onRequestError: Instrumentation.onRequestError = async (error, request) => {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { recordPanelError } = await import("./lib/admin-errors");
    await recordPanelError(error, request.path);
  }
};
