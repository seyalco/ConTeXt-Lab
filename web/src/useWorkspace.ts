import { useEffect, useRef, useState } from "react";
import { json, payload } from "./api";
import type { Workspace } from "./types";
export function useWorkspace(onError: (message: string) => void) {
  const [value, setValue] = useState<Workspace>();
  const live = useRef<Workspace | undefined>(undefined);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const count = useRef(0),
    saved = useRef(0),
    busy = useRef(false);
  useEffect(() => {
    let active = true;
    json<Workspace>("/api/workspace")
      .then((w) => {
        if (active) {
          live.current = w;
          setValue(w);
        }
      })
      .catch((e) => {
        if (active) setLoadError(String(e));
      });
    return () => {
      active = false;
    };
  }, []);
  function change(update: (old: Workspace) => Workspace) {
    if (!live.current) return;
    const next = update(live.current);
    live.current = next;
    setValue(next);
    count.current++;
    setDirty(true);
  }
  async function save() {
    if (!live.current) throw new Error("Workspace is not loaded");
    if (busy.current) throw new Error("A save is already in progress.");
    if (count.current === saved.current) return live.current;
    busy.current = true;
    setSaving(true);
    const stamp = count.current;
    try {
      const result = await json<Workspace>(
        "/api/workspace",
        payload("PUT", structuredClone(live.current)),
      );
      const next = { ...live.current, revision: result.revision };
      live.current = next;
      setValue(next);
      saved.current = stamp;
      setDirty(count.current !== stamp);
      if (count.current !== stamp)
        throw new Error(
          "Content changed during saving. Save again before building or exporting.",
        );
      return next;
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  const saveRef = useRef(save);
  saveRef.current = save;
  const errorRef = useRef(onError);
  errorRef.current = onError;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void saveRef
          .current()
          .catch((e) =>
            errorRef.current(e instanceof Error ? e.message : String(e)),
          );
      }
    };
    const leave = (e: BeforeUnloadEvent) => {
      if (count.current !== saved.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    document.addEventListener("keydown", key);
    window.addEventListener("beforeunload", leave);
    return () => {
      document.removeEventListener("keydown", key);
      window.removeEventListener("beforeunload", leave);
    };
  }, []);
  return { value, live, dirty, saving, loadError, change, save, count };
}
