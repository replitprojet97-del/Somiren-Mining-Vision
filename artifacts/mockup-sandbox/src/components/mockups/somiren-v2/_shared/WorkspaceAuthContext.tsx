export function useWorkspaceAuth() {
  const unavailable = () => new Error("Workspace authentication is not connected in this isolated visual extraction.");
  return {
    profile: undefined as any,
    isLoading: false,
    async login(_email: string, _password: string): Promise<{ requiresTwoFactor: boolean }> {
      throw unavailable();
    },
    async verifyTwoFactor(_code: string): Promise<void> {
      throw unavailable();
    },
    async cancelTwoFactor(): Promise<void> {
      throw unavailable();
    },
    async logout(): Promise<void> {
      throw unavailable();
    },
  };
}
