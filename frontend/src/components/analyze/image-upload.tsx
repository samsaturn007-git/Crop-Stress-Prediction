"use client";

import { useCallback, useState } from "react";
import { UploadSimple, X, Image as ImageIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface ImageUploadProps {
  file: File | null;
  onFileChange: (file: File | null) => void;
}

export function ImageUpload({ file, onFileChange }: ImageUploadProps) {
  const [dragOver, setDragOver] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  const handleFile = useCallback(
    (f: File) => {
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
    },
    [onFileChange],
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
      <div className="relative rounded-xl overflow-hidden border border-border">
        <img
          src={preview}
          alt="Uploaded crop"
          className="w-full h-48 object-cover"
        />
        <button
          type="button"
          onClick={handleRemove}
          className="absolute top-2 right-2 h-8 w-8 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80 transition-colors"
        >
          <X size={16} />
        </button>
        <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/60 to-transparent p-3">
          <p className="text-xs text-white truncate">{file.name}</p>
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
        "flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 cursor-pointer transition-colors",
        dragOver
          ? "border-primary bg-primary/5"
          : "border-border hover:border-primary/50 hover:bg-muted/50",
      )}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary mb-3">
        {dragOver ? (
          <ImageIcon size={24} />
        ) : (
          <UploadSimple size={24} />
        )}
      </div>
      <p className="text-sm font-medium">
        {dragOver ? "Drop image here" : "Upload crop image"}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        Drag & drop or click to browse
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
