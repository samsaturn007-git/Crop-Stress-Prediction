"use client";

import { useCallback, useState } from "react";
import exifr from "exifr";
import { UploadSimple, X, Image as ImageIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export interface ExifMetadata {
  latitude?: number;
  longitude?: number;
  capturedAt?: string; // ISO string
}

interface ImageUploadProps {
  file: File | null;
  onFileChange: (file: File | null) => void;
  onExif?: (meta: ExifMetadata) => void;
}

export function ImageUpload({ file, onFileChange, onExif }: ImageUploadProps) {
  const [dragOver, setDragOver] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  const handleFile = useCallback(
    async (f: File) => {
      if (!f.type.startsWith("image/")) {
        toast.error("Please upload an image file");
        return;
      }
      if (f.size > 10 * 1024 * 1024) {
        toast.error("Image must be under 10MB");
        return;
      }
      onFileChange(f);
      const reader = new FileReader();
      reader.onload = (e) => setPreview(e.target?.result as string);
      reader.readAsDataURL(f);

      try {
        const parsed = await exifr.parse(f, { gps: true, pick: ["DateTimeOriginal"] });
        const meta: ExifMetadata = {};
        if (parsed?.latitude != null && parsed?.longitude != null) {
          meta.latitude = parsed.latitude;
          meta.longitude = parsed.longitude;
        }
        if (parsed?.DateTimeOriginal instanceof Date) {
          meta.capturedAt = parsed.DateTimeOriginal.toISOString();
        }
        if (onExif) onExif(meta);
        if (meta.latitude != null) {
          toast.success("📍 Location auto-detected from photo");
        } else {
          toast.info("No GPS in photo — enter location manually");
        }
      } catch {
        if (onExif) onExif({});
      }
    },
    [onFileChange, onExif],
  );

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f) handleFile(f);
  }

  function handleRemove() {
    onFileChange(null);
    setPreview(null);
  }

  if (file && preview) {
    return (
      <div className="relative rounded-2xl overflow-hidden shadow-[var(--shadow-ambient)]">
        <img
          src={preview}
          alt="Uploaded crop"
          className="w-full h-48 object-cover"
        />
        <button
          type="button"
          onClick={handleRemove}
          className="absolute top-3 right-3 h-8 w-8 rounded-xl glass-dark text-white flex items-center justify-center hover:bg-black/60 transition-all duration-200"
        >
          <X size={14} />
        </button>
        <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/60 to-transparent p-4">
          <p className="text-xs text-white/80 truncate font-medium">{file.name}</p>
        </div>
      </div>
    );
  }

  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl p-8 cursor-pointer transition-all duration-200",
        dragOver
          ? "bg-primary/5 shadow-[0_0_0_2px_oklch(0.40_0.12_155)]"
          : "bg-surface-container-low hover:bg-surface-container shadow-[var(--shadow-ambient)]",
      )}
    >
      <div className={cn(
        "flex h-14 w-14 items-center justify-center rounded-2xl mb-3 transition-all duration-200",
        dragOver ? "bg-primary/15 scale-110" : "bg-primary/8",
      )}>
        {dragOver ? (
          <ImageIcon size={26} className="text-primary" weight="duotone" />
        ) : (
          <UploadSimple size={26} className="text-primary" weight="duotone" />
        )}
      </div>
      <p className="text-sm font-semibold text-foreground">
        {dragOver ? "Drop image here" : "Drag & drop or browse"}
      </p>
      <p className="mt-1 text-xs text-muted-foreground/50">
        JPG, PNG up to 10MB
      </p>
      <input
        type="file"
        accept="image/*"
        onChange={handleInputChange}
        className="hidden"
      />
    </label>
  );
}
