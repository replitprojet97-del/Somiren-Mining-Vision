import { useState, useEffect } from "react";
import { Plus, Save, X, Video } from "lucide-react";
import { uploadPrivateFile } from "@/lib/private-media";
import { MAX_VIDEO_BYTES } from "@/types/media";
import { openSigned, errMsg } from "../shared/signed";
import { C, SectionCard, PrimaryBtn, GhostBtn, Pill, Feedback, Field, Input, Select, Textarea, SkeletonRows, EmptyState, CollaboratorIdentity, collaboratorOptionLabel } from "./shared";
import { useAdminApi } from "./api";

export default function MeetingsView() {
  const api = useAdminApi();
  const [meetings, setMeetings] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", startsAt: "", durationMinutes: 60, participantIds: [] as string[] });
  const [video, setVideo] = useState<File | null>(null);
  const [creating, setCreating] = useState(false);

  const load = () => {
    setLoading(true);
    Promise.all([
      api.get("/admin/meetings").catch(err => { setError(err.error || "Erreur réunions"); return { meetings: [] }; }),
      api.get("/admin/collaborators").catch(() => ({ collaborators: [] }))
    ]).then(([mRes, uRes]) => {
      setMeetings(mRes.meetings || []);
      setUsers(uRes.collaborators || []);
    }).finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleCreate = async () => {
    if (!form.title || !form.startsAt || form.participantIds.length === 0) return setError("Remplissez les champs obligatoires (*)");
    setError(null); setSuccess(null); setCreating(true);
    try {
      const startsAt = new Date(form.startsAt);
      const endsAt = new Date(startsAt.getTime() + form.durationMinutes * 60_000);
      const videoAssetId = video ? await uploadPrivateFile(video, "video", video.name) : undefined;
      await api.post("/admin/meetings", {
        videoAssetId,
        authorizeVideoParticipants: video ? true : undefined,
        title: form.title,
        description: form.description,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        participantIds: form.participantIds,
      });
      setSuccess("Visioconférence planifiée.");
      setShowCreate(false);
      setVideo(null);
      setForm({ title: "", description: "", startsAt: "", durationMinutes: 60, participantIds: [] });
      load();
    } catch (err: any) {
      setError(errMsg(err, "Erreur planification"));
    } finally {
      setCreating(false);
    }
  };

  const toggleParticipant = (id: string) => {
    setForm(f => ({
      ...f, 
      participantIds: f.participantIds.includes(id) ? f.participantIds.filter(x => x !== id) : [...f.participantIds, id]
    }));
  };
  const hasSuspendedParticipant = users.some(user =>
    form.participantIds.some(id => String(id) === String(user.id)) && !user.isActive
  );

  return (
    <div className="space-y-4">
      <Feedback error={error} success={success} />
      <SectionCard title="Visioconférences" action={<PrimaryBtn icon={Plus} onClick={() => setShowCreate(!showCreate)}>Planifier une visioconférence</PrimaryBtn>}>
        
        {showCreate && (
          <div className="mb-6 p-4 bg-gray-50 rounded-md border space-y-4" style={{ borderColor: C.line }}>
            <h4 className="font-medium text-sm" style={{ color: C.ink }}>Nouvelle visioconférence</h4>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Titre *"><Input value={form.title} onChange={(e:any)=>setForm(f=>({...f, title: e.target.value}))} /></Field>
              <Field label="Date & Heure de début *"><Input type="datetime-local" value={form.startsAt} onChange={(e:any)=>setForm(f=>({...f, startsAt: e.target.value}))} /></Field>
              <Field label="Durée (minutes)"><Input type="number" min="15" step="15" value={form.durationMinutes} onChange={(e:any)=>setForm(f=>({...f, durationMinutes: parseInt(e.target.value, 10)}))} /></Field>
              <Field label="Description"><Textarea rows={2} value={form.description} onChange={(e:any)=>setForm(f=>({...f, description: e.target.value}))} /></Field>
              <Field label="Fichier vidéo (facultatif, 50 Mo max)" full>
                <input type="file" accept="video/*" onChange={(e) => { const x = e.target.files?.[0] || null; if (x && x.size > MAX_VIDEO_BYTES) { setError("Vidéo trop volumineuse (50 Mo maximum)."); e.target.value = ""; return; } setError(null); setVideo(x); }} />
                <p className="text-xs mt-1" style={{ color: C.inkSoft }}>Le fichier est téléversé de façon privée et partagé avec les participants sélectionnés.</p>
              </Field>
              <Field label="Participants *" full>
                <div className="flex flex-wrap gap-2 mt-1">
                  {users.map(u => (
                    <label key={u.id} className="flex items-center gap-1.5 text-[12px] px-2.5 py-1.5 rounded-md cursor-pointer transition-colors" style={{ border: `1px solid ${C.line}`, color: C.inkSoft, background: form.participantIds.includes(String(u.id)) ? C.blueBg : "white" }}>
                      <input type="checkbox" checked={form.participantIds.includes(String(u.id))} onChange={() => toggleParticipant(String(u.id))} /> <span className="min-w-0">{collaboratorOptionLabel(u)}</span>
                    </label>
                  ))}
                </div>
                {hasSuspendedParticipant && <p className="mt-2 rounded-md px-3 py-2 text-xs" style={{ color: C.amber, background: C.amberBg }}>Le compte suspendu recevra l’invitation, mais ne pourra consulter la réunion qu’après sa réactivation.</p>}
              </Field>
            </div>
            <div className="flex gap-2 justify-end mt-2">
              <GhostBtn icon={X} onClick={() => setShowCreate(false)}>Annuler</GhostBtn>
              <PrimaryBtn icon={Save} onClick={handleCreate} disabled={creating}>Enregistrer</PrimaryBtn>
            </div>
          </div>
        )}

        {loading ? <SkeletonRows /> : meetings.length === 0 ? <EmptyState title="Aucune réunion planifiée" hint="Les visioconférences planifiées et leurs participants apparaîtront ici." /> : (
          <div className="space-y-3">
            {meetings.map((m: any) => {
              const participants = (m.participants || []).map((participant: any) => ({
                person: users.find(user => user.id === participant.id) || participant,
              }));
              return (
              <div key={m.id} className="p-4 rounded-md bg-white" style={{ border: `1px solid ${C.line}` }}>
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium" style={{ color: C.ink }}>{m.title}</p>
                  {m.startsAt && <Pill tone="info">{new Date(m.startsAt).toLocaleString("fr-FR")}</Pill>}
                </div>
                {m.videoAssetId && (
                  <button type="button" className="flex items-center gap-1.5 text-[12.5px] mt-1 underline" style={{ color: C.accent }} onClick={() => openSigned(`/admin/meetings/${m.id}/video`).catch((e) => setError(errMsg(e, "Lien vidéo indisponible.")))}>
                    <Video size={13} /> Fichier vidéo{m.videoFileName ? ` : ${m.videoFileName}` : ""}
                  </button>
                )}
                <p className="text-[12.5px] mt-1" style={{ color: C.inkSoft }}>
                  Participants : {participants.length ? participants.map(({ person }: { person: any }) => (
                    <span key={person.id || person.email || person.fullName} className="mr-2 inline-flex"><CollaboratorIdentity person={person} showStatus /></span>
                  )) : "Aucun"}
                </p>
              </div>
            );})}
          </div>
        )}
      </SectionCard>

    </div>
  );
}
