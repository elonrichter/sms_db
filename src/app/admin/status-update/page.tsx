"use client";

import { useEffect, useState } from "react";
import { apiGet, apiPost } from "@/lib/api";
import { Button, Card, Label, Select, Spinner, Textarea } from "@/components/ui";
import { SUBSCRIBER_STATUSES, type SubscriberStatus, type BrandLite } from "@/lib/types";
import { formatNumber } from "@/lib/utils";

type Source = "feedback_import" | "manual_update" | "double_opt_in";

interface PreviewResult {
  total_input: number;
  unique_input: number;
  invalid_count: number;
  matched: number;
  not_in_db: number;
  excluded: number;
  sample_matched: string[];
  sample_excluded: string[];
}

interface CommitResult {
  batch_id: string;
  total_input: number;
  matched: number;
  invalid_count: number;
  not_in_db: number;
  excluded: number;
  excluded_numbers: string[];
}

export default function StatusUpdatePage() {
  const [brands, setBrands] = useState<BrandLite[]>([]);
  const [targetStatus, setTargetStatus] = useState<SubscriberStatus>("opted_out");
  const [source, setSource] = useState<Source>("feedback_import");
  const [brandId, setBrandId] = useState("");
  const [mode, setMode] = useState<"paste" | "file">("paste");
  const [numbers, setNumbers] = useState("");
  const [fileLines, setFileLines] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");

  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [commit, setCommit] = useState<CommitResult | null>(null);
  const [busy, setBusy] = useState<"" | "preview" | "commit">("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiGet<{ brands: BrandLite[] }>("/api/admin/brands")
      .then((d) => setBrands(d.brands))
      .catch(() => {});
  }, []);

  function body() {
    return {
      target_status: targetStatus,
      source,
      brand_id: brandId || null,
      ...(mode === "paste" ? { numbers } : { numbers_list: fileLines }),
    };
  }

  // Any input change invalidates a prior preview so you can't commit a stale match.
  function resetResults() {
    setPreview(null);
    setCommit(null);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    resetResults();
    if (!f) {
      setFileLines([]);
      setFileName("");
      return;
    }
    const text = await f.text();
    setFileName(f.name);
    setFileLines(text.split(/\r?\n/));
  }

  async function runPreview() {
    setBusy("preview");
    setError(null);
    setCommit(null);
    try {
      const data = await apiPost<PreviewResult>("/api/admin/status-update/preview", body());
      setPreview(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Preview failed.");
    } finally {
      setBusy("");
    }
  }

  async function runCommit() {
    setBusy("commit");
    setError(null);
    try {
      const data = await apiPost<CommitResult>("/api/admin/status-update/commit", body());
      setCommit(data);
      setPreview(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Commit failed.");
    } finally {
      setBusy("");
    }
  }

  function downloadExcluded() {
    if (!commit) return;
    const blob = new Blob([commit.excluded_numbers.join("\n")], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `excluded_${commit.batch_id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const brandLabel = brands.find((b) => b.id === brandId)?.name ?? "all brands";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Status Update</h1>
        <p className="mt-1 text-sm text-slate-500">
          Update-only: matched numbers flip status with an audit trail. Numbers not in the
          database are reported and never inserted.
        </p>
      </div>

      <Card className="space-y-4 p-5">
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <Label>Target status</Label>
            <Select
              value={targetStatus}
              onChange={(e) => {
                setTargetStatus(e.target.value as SubscriberStatus);
                resetResults();
              }}
            >
              {SUBSCRIBER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Source</Label>
            <Select
              value={source}
              onChange={(e) => {
                setSource(e.target.value as Source);
                resetResults();
              }}
            >
              <option value="feedback_import">feedback_import</option>
              <option value="manual_update">manual_update</option>
              <option value="double_opt_in">double_opt_in</option>
            </Select>
          </div>
          <div>
            <Label>Brand scope</Label>
            <Select
              value={brandId}
              onChange={(e) => {
                setBrandId(e.target.value);
                resetResults();
              }}
            >
              <option value="">All brands</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="flex gap-2">
          <Button
            variant={mode === "paste" ? "primary" : "secondary"}
            onClick={() => {
              setMode("paste");
              resetResults();
            }}
          >
            Paste numbers
          </Button>
          <Button
            variant={mode === "file" ? "primary" : "secondary"}
            onClick={() => {
              setMode("file");
              resetResults();
            }}
          >
            Upload file
          </Button>
        </div>

        {mode === "paste" ? (
          <div>
            <Label>One number per line (any format — normalized to E.164)</Label>
            <Textarea
              rows={8}
              value={numbers}
              onChange={(e) => {
                setNumbers(e.target.value);
                resetResults();
              }}
              placeholder={"+15551234567\n(555) 234-5678\n5552345679"}
              className="font-mono"
            />
          </div>
        ) : (
          <div>
            <Label>Carrier feedback / opt-out file (.txt / .csv)</Label>
            <input type="file" accept=".txt,.csv,text/plain,text/csv" onChange={onFile} />
            {fileName && (
              <p className="mt-2 text-sm text-slate-500">
                {fileName} — {formatNumber(fileLines.filter((l) => l.trim()).length)} lines
              </p>
            )}
          </div>
        )}

        <div className="flex gap-2">
          <Button onClick={runPreview} disabled={busy !== ""}>
            {busy === "preview" ? <Spinner className="border-white/40 border-t-white" /> : "Preview (dry run)"}
          </Button>
          <Button variant="danger" onClick={runCommit} disabled={!preview || busy !== ""}>
            {busy === "commit" ? (
              <Spinner className="border-white/40 border-t-white" />
            ) : (
              `Commit to ${targetStatus}`
            )}
          </Button>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}
      </Card>

      {preview && (
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-slate-900">Preview</h2>
          <p className="mt-2 text-sm text-slate-700">
            <strong>{formatNumber(preview.matched)}</strong> numbers will be updated to{" "}
            <strong>{targetStatus}</strong> ({brandLabel});{" "}
            <strong>{formatNumber(preview.excluded)}</strong> are not in the database or invalid and
            will be skipped.
          </p>
          <div className="mt-3 grid gap-3 text-sm text-slate-600 sm:grid-cols-3">
            <Stat label="Submitted" value={preview.total_input} />
            <Stat label="Unique valid" value={preview.unique_input} />
            <Stat label="Invalid format" value={preview.invalid_count} />
            <Stat label="Will update (matched)" value={preview.matched} />
            <Stat label="Not in DB" value={preview.not_in_db} />
            <Stat label="Total skipped" value={preview.excluded} />
          </div>
          {preview.sample_excluded.length > 0 && (
            <p className="mt-3 text-xs text-slate-500">
              Sample skipped: {preview.sample_excluded.slice(0, 10).join(", ")}
            </p>
          )}
        </Card>
      )}

      {commit && (
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-slate-900">Committed</h2>
          <p className="mt-2 text-sm text-slate-700">
            Updated <strong>{formatNumber(commit.matched)}</strong> subscribers to{" "}
            <strong>{targetStatus}</strong>. Skipped <strong>{formatNumber(commit.excluded)}</strong>{" "}
            ({formatNumber(commit.not_in_db)} not in DB, {formatNumber(commit.invalid_count)}{" "}
            invalid).
          </p>
          <p className="mt-1 text-xs text-slate-400">Batch {commit.batch_id}</p>
          {commit.excluded_numbers.length > 0 && (
            <Button variant="secondary" className="mt-3" onClick={downloadExcluded}>
              Download excluded ({formatNumber(commit.excluded_numbers.length)})
            </Button>
          )}
        </Card>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-slate-200 px-3 py-2">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-lg font-semibold text-slate-900">{formatNumber(value)}</div>
    </div>
  );
}
