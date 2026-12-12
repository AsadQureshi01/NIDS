import { useState, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  FileSearch,
  Upload,
  FileUp,
  CheckCircle,
  AlertTriangle,
  Clock,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { uploadPcap } from "@/lib/api";

interface AnalysisResult {
  id: string;
  filename: string;
  size: string;
  packets: number;
  duration: string;
  alerts: number;
  status: "completed" | "error";
  threats: { type: string; count: number; severity: string }[];
}

export default function PcapAnalyzer() {
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [results, setResults] = useState<AnalysisResult[]>([]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(Array.from(e.dataTransfer.files));
  }, []);

  const handleFiles = async (files: File[]) => {
    const pcapFiles = files.filter(
      (f) => f.name.endsWith(".pcap") || f.name.endsWith(".pcapng")
    );

    if (pcapFiles.length === 0) {
      toast.error("Invalid file type", {
        description: "Please upload .pcap or .pcapng files",
      });
      return;
    }

    const file = pcapFiles[0];

    try {
      setIsAnalyzing(true);
      setUploadProgress(30);

      await uploadPcap(file); // 🔥 BACKEND CALL

      setUploadProgress(100);

      const result: AnalysisResult = {
        id: Date.now().toString(),
        filename: file.name,
        size: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
        packets: 0,
        duration: "N/A",
        alerts: 0,
        status: "completed",
        threats: [],
      };

      setResults((prev) => [result, ...prev]);

      toast.success("PCAP analysis completed", {
        description: "File successfully analyzed by backend",
      });
    } catch (err) {
      toast.error("PCAP analysis failed", {
        description: "Backend error occurred",
      });
    } finally {
      setIsAnalyzing(false);
      setUploadProgress(0);
    }
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
          <FileSearch className="h-6 w-6 text-primary" />
          PCAP Analyzer
        </h1>
        <p className="text-muted-foreground">
          Upload and analyze packet capture files for suspicious activity
        </p>
      </div>

      {/* Upload Zone */}
      <Card variant="glass">
        <CardContent className="p-6">
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl p-12 text-center transition-all ${
              isDragging
                ? "border-primary bg-primary/10"
                : "border-border hover:border-primary/50"
            }`}
          >
            <div className="flex flex-col items-center gap-4">
              <div
                className={`h-16 w-16 rounded-full flex items-center justify-center ${
                  isDragging ? "bg-primary/20" : "bg-secondary"
                }`}
              >
                <Upload className="h-8 w-8 text-primary" />
              </div>
              <div>
                <p className="text-lg font-medium text-foreground">
                  Drop your PCAP files here
                </p>
                <p className="text-sm text-muted-foreground">
                  or click to browse • Supports .pcap and .pcapng
                </p>
              </div>
              <input
                type="file"
                accept=".pcap,.pcapng"
                className="hidden"
                id="file-upload"
                onChange={(e) => handleFiles(Array.from(e.target.files || []))}
              />
              <label htmlFor="file-upload">
                <Button variant="cyber" asChild>
                  <span>
                    <FileUp className="h-4 w-4 mr-2" />
                    Select File
                  </span>
                </Button>
              </label>
            </div>
          </div>

          {isAnalyzing && (
            <div className="mt-6 space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">
                  Analyzing packets…
                </span>
                <span className="font-mono text-primary">
                  {uploadProgress}%
                </span>
              </div>
              <Progress value={uploadProgress} className="h-2" />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Results */}
      {results.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-foreground">
            Analysis Results
          </h2>

          {results.map((result) => (
            <Card key={result.id} variant="glass">
              <CardContent className="p-6 flex items-center justify-between">
                <div>
                  <p className="font-medium">{result.filename}</p>
                  <p className="text-sm text-muted-foreground">{result.size}</p>
                </div>
                <Badge variant="success" className="flex items-center gap-1">
                  <CheckCircle className="h-3 w-3" />
                  completed
                </Badge>
                <Button variant="ghost" size="icon">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
