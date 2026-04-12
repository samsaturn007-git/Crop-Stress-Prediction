"use client";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CROPS } from "@/lib/constants";

interface CropSelectorProps {
  value: string;
  onChange: (value: string) => void;
}

export function CropSelector({ value, onChange }: CropSelectorProps) {
  return (
    <div className="space-y-2">
      <Label className="text-sm font-medium">Crop Type</Label>
      <Select value={value} onValueChange={(v) => { if (v) onChange(v); }}>
        <SelectTrigger>
          <SelectValue placeholder="Select a crop" />
        </SelectTrigger>
        <SelectContent>
          {CROPS.map((crop) => (
            <SelectItem key={crop.value} value={crop.value}>
              {crop.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
