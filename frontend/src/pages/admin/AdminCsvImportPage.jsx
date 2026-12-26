import { useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
} from "lucide-react";
import { adminService } from "@/services/admin.service";
import { getApiErrorMessage } from "@/utils/formatters";
import { Button } from "@/components/ui/button";
import { FadeUp } from "@/components/common/MotionPrimitives";

const SAMPLE_CSV = `displayName,email,phone,bio,niches,city,state,serviceableCities,platformName,platformHandle,followers,profileUrl,promotionModes,startingPriceINR,whatsappNumber,businessEmail,instagramDmUrl
Riya Desai,riya.sample@example.com,+919825099901,"Surat based jewelry and bridal fashion creator helping local showrooms drive store visits.",jewelry|fashion|bridal,surat,gujarat,surat|navsari|vapi,instagram,@riya.sample.surat,48000,https://instagram.com/riya.sample.surat,PHYSICAL_VISIT|ONLINE,3500,+919825099901,,
Karan Patel,karan.sample@example.com,+919825099902,"Ahmedabad street food and cafe reviewer covering weekend openings and menu launches.",food|cafes|lifestyle,ahmedabad,gujarat,ahmedabad|gandhinagar,instagram,@karan.sample.amd,62000,https://instagram.com/karan.sample.amd,PHYSICAL_VISIT|ONLINE,4500,,karan.sample@example.com,https://instagram.com/direct/t/karan.sample.amd`;

export default function AdminCsvImportPage() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);

  const handleDownloadTemplate = () => {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "sample-influencers-template.csv");
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleSelectFile = (selected) => {
    if (!selected) return;
    if (!selected.name.toLowerCase().endsWith(".csv")) {
      toast.error("Please select a .csv file.");
      return;
    }
    setFile(selected);
    setResult(null);
  };

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    try {
      const summary = await adminService.bulkImportCsv(file);
      setResult(summary);
      toast.success(`Imported ${summary?.importedCount || 0} creator(s)!`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "CSV import failed"));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <FadeUp className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Bulk CSV Import
          </h1>
          <p className="text-sm text-muted-foreground">
            Onboard creators in bulk without payment verification. Use pipe (|) to
            separate multiple niches, cities, or promotion modes.
          </p>
        </div>

        <Button variant="outline" onClick={handleDownloadTemplate}>
          <Download className="h-4 w-4" />
          Download Sample CSV Template
        </Button>
      </FadeUp>

      {/* Drag & Drop Upload Box */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleSelectFile(e.dataTransfer.files?.[0]);
        }}
        onClick={() => inputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-12 text-center transition-colors ${
          dragging
            ? "border-primary bg-primary/10"
            : "border-border bg-card hover:border-primary/40"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => handleSelectFile(e.target.files?.[0])}
        />
        <FileSpreadsheet className="h-10 w-10 text-primary" />
        <h2 className="mt-3 font-heading text-base font-semibold text-foreground">
          {file ? file.name : "Drop your CSV file here, or click to browse"}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {file
            ? `${(file.size / 1024).toFixed(1)} KB • Ready to upload`
            : "Maximum file size: 5 MB (.csv only)"}
        </p>
      </div>

      <div className="flex justify-end">
        <Button
          variant="primary"
          size="lg"
          disabled={!file || uploading}
          onClick={handleUpload}
        >
          {uploading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Importing...
            </>
          ) : (
            <>
              <Upload className="h-4 w-4" />
              Start Bulk Import
            </>
          )}
        </Button>
      </div>

      {/* Results Report */}
      {result && (
        <div className="space-y-4 rounded-2xl border border-border bg-card p-6">
          <h2 className="font-heading text-lg font-semibold text-foreground">
            Import Results
          </h2>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-border bg-inset p-4">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                Total Rows
              </p>
              <p className="mt-1 font-heading text-2xl font-bold tabular-nums text-foreground">
                {result.totalRows ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4">
              <p className="text-[11px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Imported
              </p>
              <p className="mt-1 flex items-center gap-1.5 font-heading text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-5 w-5" />
                {result.importedCount ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-destructive/25 bg-destructive/10 p-4">
              <p className="text-[11px] uppercase tracking-wider text-destructive">
                Skipped / Failed
              </p>
              <p className="mt-1 flex items-center gap-1.5 font-heading text-2xl font-bold tabular-nums text-destructive">
                <AlertCircle className="h-5 w-5" />
                {result.skippedCount ?? 0}
              </p>
            </div>
          </div>

          {result.errors?.length > 0 && (
            <div className="space-y-2 pt-2">
              <p className="text-xs font-semibold text-foreground">
                Row-Level Issues ({result.errors.length})
              </p>
              <div className="max-h-60 overflow-y-auto rounded-xl border border-border divide-y divide-border/70">
                {result.errors.map((err, i) => (
                  <div
                    key={i}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs"
                  >
                    <span className="font-semibold text-foreground">
                      Row {err.row}
                      {err.email ? ` (${err.email})` : ""}
                    </span>
                    <span className="text-destructive">{err.reason}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
