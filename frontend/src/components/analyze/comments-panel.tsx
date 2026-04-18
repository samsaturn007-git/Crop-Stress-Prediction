"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Chat, MapPin, PaperPlaneTilt, Trash, X } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  createComment,
  deleteComment,
  getImageUrl,
  listComments,
  type Comment,
} from "@/lib/api";
import { getSupabase } from "@/lib/supabase-client";

interface Pin {
  x: number;
  y: number;
  text: string;
}

export function CommentsPanel({ analysisId, imagePath }: { analysisId: string; imagePath: string }) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [pins, setPins] = useState<Pin[]>([]);
  const [sending, setSending] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const imgRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      getSupabase().auth.getSession().then(({ data }) => {
        setUserId(data.session?.user.id ?? null);
      });
    } catch {}
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { comments } = await listComments(analysisId);
      setComments(comments);
    } catch {} finally {
      setLoading(false);
    }
  }, [analysisId]);

  useEffect(() => { load(); }, [load]);

  // Supabase realtime subscription for new comments.
  useEffect(() => {
    let channel: ReturnType<ReturnType<typeof getSupabase>["channel"]> | null = null;
    try {
      const supabase = getSupabase();
      channel = supabase
        .channel(`comments:${analysisId}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "comments", filter: `analysis_id=eq.${analysisId}` },
          payload => {
            const c = payload.new as Comment;
            setComments(prev => prev.some(x => x.id === c.id) ? prev : [...prev, c]);
          },
        )
        .subscribe();
    } catch {}
    return () => { channel?.unsubscribe().catch(() => {}); };
  }, [analysisId]);

  const handleImageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!imgRef.current) return;
    const rect = imgRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    const text = prompt("Pin note:");
    if (!text) return;
    setPins(p => [...p, { x, y, text }]);
  };

  const submit = async () => {
    if (!draft.trim() && pins.length === 0) return;
    setSending(true);
    try {
      const c = await createComment(analysisId, {
        body: draft || "(annotation)",
        annotations: pins.length > 0 ? pins : undefined,
      });
      setComments(prev => prev.some(x => x.id === c.id) ? prev : [...prev, c]);
      setDraft("");
      setPins([]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to post");
    } finally {
      setSending(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await deleteComment(id);
      setComments(prev => prev.filter(c => c.id !== id));
    } catch {}
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Chat size={16} /> Comments ({comments.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid md:grid-cols-[1fr_1fr] gap-4">
          <div>
            <p className="text-xs text-muted-foreground mb-2">Click the image to drop a pin.</p>
            <div
              ref={imgRef}
              className="relative rounded-xl overflow-hidden cursor-crosshair bg-surface-container-low"
              onClick={handleImageClick}
            >
              <img src={getImageUrl(imagePath)} alt="analyzed" className="w-full h-auto block" />
              {pins.map((p, i) => (
                <div
                  key={i}
                  className="absolute -translate-x-1/2 -translate-y-full"
                  style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
                >
                  <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-primary text-primary-foreground text-[10px]">
                    <MapPin size={10} />
                    <span>{p.text}</span>
                    <button
                      onClick={(e) => { e.stopPropagation(); setPins(pins.filter((_, idx) => idx !== i)); }}
                      className="opacity-60 hover:opacity-100"
                    >
                      <X size={10} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Textarea
              value={draft}
              onChange={e => setDraft(e.target.value)}
              placeholder="Write a comment…"
              rows={6}
            />
            <Button onClick={submit} disabled={sending} size="sm">
              <PaperPlaneTilt /> {sending ? "Sending…" : "Post"}
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          {loading && <p className="text-xs text-muted-foreground">Loading…</p>}
          {!loading && comments.length === 0 && (
            <p className="text-xs text-muted-foreground">No comments yet.</p>
          )}
          {comments.map(c => (
            <div key={c.id} className="rounded-lg border border-foreground/10 p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {c.user_id.slice(0, 6)}… · {new Date(c.created_at).toLocaleString()}
                </p>
                {userId === c.user_id && (
                  <button onClick={() => remove(c.id)} className="text-muted-foreground hover:text-destructive">
                    <Trash size={12} />
                  </button>
                )}
              </div>
              <p className="text-sm mt-1 whitespace-pre-wrap">{c.body}</p>
              {c.annotations && c.annotations.length > 0 && (
                <p className="text-[10px] text-muted-foreground mt-1">
                  {c.annotations.length} image pin(s)
                </p>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
