"use client";

import { useState } from "react";
import { toast } from "sonner";
import { SpinnerGap, MapPin, MagnifyingGlass } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ImageUpload } from "./image-upload";
import { CropSelector } from "./crop-selector";
import { analyzeImage } from "@/lib/api";
import type { AnalysisResult } from "@/types";

interface AnalysisFormProps {
  onResult: (result: AnalysisResult) => void;
  isAnalyzing: boolean;
  setIsAnalyzing: (v: boolean) => void;
}

export function AnalysisForm({ onResult, isAnalyzing, setIsAnalyzing }: AnalysisFormProps) {
  const [file, setFile] = useState<File | null>(null);
  const [crop, setCrop] = useState("generic");
  const [lat, setLat] = useState("");
  const [lon, setLon] = useState("");

  const canSubmit = file && lat && lon && !isAnalyzing;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !lat || !lon) return;

    const latNum = parseFloat(lat);
    const lonNum = parseFloat(lon);
    if (isNaN(latNum) || latNum < -90 || latNum > 90) {
      toast.error("Latitude must be between -90 and 90");
      return;
    }
    if (isNaN(lonNum) || lonNum < -180 || lonNum > 180) {
      toast.error("Longitude must be between -180 and 180");
      return;
    }

    setIsAnalyzing(true);
    try {
      const formData = new FormData();
      formData.append("image", file);
      formData.append("crop_name", crop);
      formData.append("latitude", latNum.toString());
      formData.append("longitude", lonNum.toString());

      const result = await analyzeImage(formData);
      onResult(result);
      toast.success("Analysis complete!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Analysis failed. Please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  }

  function handleGeolocate() {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(4));
        setLon(pos.coords.longitude.toFixed(4));
        toast.success("Location detected!");
      },
      () => toast.error("Unable to get your location"),
    );
  }

  function handleUseSample() {
    setLat("28.6139");
    setLon("77.2090");
    setCrop("tomato");
    toast.info("Sample location set (New Delhi, India)");
  }

  return (
    <Card className="sticky top-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MagnifyingGlass size={20} className="text-primary" />
          Analysis Input
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          <ImageUpload file={file} onFileChange={setFile} />

          <CropSelector value={crop} onChange={setCrop} />

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-medium">Location</Label>
              <div className="flex gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={handleGeolocate}
                >
                  <MapPin size={12} className="mr-1" />
                  My Location
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={handleUseSample}
                >
                  Sample
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Input
                  placeholder="Latitude"
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  type="number"
                  step="any"
                  min={-90}
                  max={90}
                />
              </div>
              <div>
                <Input
                  placeholder="Longitude"
                  value={lon}
                  onChange={(e) => setLon(e.target.value)}
                  type="number"
                  step="any"
                  min={-180}
                  max={180}
                />
              </div>
            </div>
          </div>

          <Button
            type="submit"
            className="w-full font-semibold"
            size="lg"
            disabled={!canSubmit}
          >
            {isAnalyzing ? (
              <>
                <SpinnerGap size={16} className="mr-2 animate-spin" />
                Analyzing...
              </>
            ) : (
              <>
                <MagnifyingGlass size={16} className="mr-2" />
                Analyze Crop
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
