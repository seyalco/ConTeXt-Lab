import { apiURL } from "./api";
import { useState } from "react";
import type { Asset } from "./types";
export function MediaPanel({
  assets,
  onUpload,
  onInsert,
  onError,
}: {
  assets: Asset[];
  onUpload: (file: File) => Promise<void>;
  onInsert: (asset: Asset, caption: string, width: number) => void;
  onError: (message: string) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [selected, setSelected] = useState("");
  const [caption, setCaption] = useState("");
  const [width, setWidth] = useState(80);
  const asset = assets.find((a) => a.id === selected);
  return (
    <div className="library-panel">
      <div className="library-heading">
        <div>
          <h3>Images & media</h3>
          <p>
            PNG or JPEG · up to 5 MiB per image. Original files are preserved.
          </p>
        </div>
        <label className="button secondary upload-label">
          {uploading ? "Uploading…" : "Upload image"}
          <input
            aria-label="Upload image"
            type="file"
            accept="image/png,image/jpeg"
            disabled={uploading}
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              setUploading(true);
              try {
                await onUpload(file);
              } catch (error) {
                onError(error instanceof Error ? error.message : String(error));
              } finally {
                setUploading(false);
                event.target.value = "";
              }
            }}
          />
        </label>
      </div>
      {!assets.length && (
        <p className="empty">
          Add an image to use it as a figure in your book.
        </p>
      )}
      <div className="asset-grid">
        {assets.map((a) => (
          <button
            key={a.id}
            className={`asset-card${a.id === selected ? " selected" : ""}`}
            onClick={() => {
              setSelected(a.id);
              setCaption(a.name);
            }}
          >
            <img src={apiURL(`/api/assets/${a.id}`)} alt="" />
            <strong dir="auto">{a.name}</strong>
            <small>
              {a.width} × {a.height} · {Math.ceil(a.size / 1024)} KiB
            </small>
          </button>
        ))}
      </div>
      {asset && (
        <div className="insertion-form">
          <label>
            Caption
            <input
              aria-label="Figure caption"
              value={caption}
              dir="auto"
              onChange={(e) => setCaption(e.target.value)}
            />
          </label>
          <label>
            Width of text area
            <select
              aria-label="Figure width"
              value={width}
              onChange={(e) => setWidth(Number(e.target.value))}
            >
              {[25, 50, 80, 100].map((n) => (
                <option key={n} value={n}>
                  {n}%
                </option>
              ))}
            </select>
          </label>
          <button
            className="button primary"
            onClick={() => onInsert(asset, caption, width)}
          >
            Insert figure in book
          </button>
        </div>
      )}
    </div>
  );
}
