const unavailable = (..._args: unknown[]) => ({
  data: undefined as any,
  isLoading: false,
  isError: true,
  error: new Error("Workspace data is not connected in this isolated visual extraction."),
});

export const useArrears = unavailable;
export const useCases = unavailable;
export const useDashboard = unavailable;
export const useFinanceSummary = unavailable;
export const useMeetings = unavailable;
export const useNotes = unavailable;
export const useNotifications = unavailable;
export const usePaymentRequirements = unavailable;
export const useReceivedDocuments = unavailable;
export const useRequests = unavailable;
export const useTasks = unavailable;
