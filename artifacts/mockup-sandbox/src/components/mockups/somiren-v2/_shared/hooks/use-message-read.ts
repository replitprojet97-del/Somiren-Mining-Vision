export function useUnreadMessageCount(..._args: unknown[]) {
  return {
    data: undefined as any,
    isLoading: false,
    isError: true,
    error: new Error("Workspace messaging is not connected in this isolated visual extraction."),
  };
}
