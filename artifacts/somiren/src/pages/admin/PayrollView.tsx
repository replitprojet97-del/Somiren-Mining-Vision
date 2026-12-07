import { useEffect, useState } from "react";
import { C, SectionCard, Field, Select, SkeletonRows, EmptyState, collaboratorOptionLabel } from "./shared";
import { useAdminApi } from "./api";
import SalaryEditor from "./SalaryEditor";
import ArrearsEditor from "./ArrearsEditor";

export default function PayrollView() {
  const api = useAdminApi();
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState("");

  const load = () => {
    setLoading(true); setError(null);
    api.get("/admin/collaborators").then(r => setUsers((r.collaborators || []).filter((u: any) => u.role !== "ADMIN")))
      .catch((e: any) => setError(e.error || "Collaborateurs indisponibles.")).finally(() => setLoading(false));
  };
  useEffect(load, [api]);
  const user = users.find(u => String(u.id) === sel);

  return (
    <div className="space-y-4">
      <SectionCard title="Paie & Arriérés">
        {loading ? <SkeletonRows rows={3} />
          : error ? <p className="text-sm" style={{ color: C.red }} role="alert">{error} <button className="underline" onClick={load}>Réessayer</button></p>
          : !users.length ? <EmptyState title="Aucun collaborateur" hint="Ajoutez un collaborateur depuis « Collaborateurs » pour gérer sa paie." />
          : <Field label="Collaborateur">
              <Select value={sel} onChange={(e: any) => setSel(e.target.value)} data-testid="select-payroll-user">
                <option value="">Sélectionner...</option>
                {users.map(u => <option key={u.id} value={u.id}>{collaboratorOptionLabel(u)}</option>)}
              </Select>
            </Field>}
      </SectionCard>
      {user && <>
        <SalaryEditor key={`s-${user.id}`} user={user} onFinanceVisibilityGranted={() => {}} />
        <ArrearsEditor key={`a-${user.id}`} user={user} onPermissionsGranted={() => {}} />
      </>}
    </div>
  );
}
