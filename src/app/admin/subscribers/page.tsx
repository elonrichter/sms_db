"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiGet } from "@/lib/api";
import { Button, Card, Input, Select, Spinner, StatusBadge } from "@/components/ui";
import { Modal } from "@/components/Modal";
import { SUBSCRIBER_STATUSES, type SubscriberStatus, type BrandLite } from "@/lib/types";
import { formatNumber, formatTimestamp } from "@/lib/utils";

interface SubscriberRow {
  id: string;
  phone_e164: string;
  first_name: string | null;
  last_name: string | null;
  country: string | null;
  status: SubscriberStatus;
  source: string;
  opted_in_at: string | null;
  opted_out_at: string | null;
  status_updated_at: string;
  created_at: string;
  brands: { slug: string; name: string } | { slug: string; name: string }[] | null;
}

interface ListResponse {
  total: number;
  rows: SubscriberRow[];
  next_cursor: string | null;
}

function brandName(row: SubscriberRow): string {
  const b = row.brands;
  if (!b) return "—";
  return Array.isArray(b) ? b[0]?.name ?? "—" : b.name;
}

export default function SubscribersPage() {
  const [brands, setBrands] = useState<BrandLite[]>([]);
  const [statuses, setStatuses] = useState<SubscriberStatus[]>([]);
  const [brandId, setBrandId] = useState("");
  const [phone, setPhone] = useState("");
  const [sort, setSort] = useState<"created_at" | "status_updated_at">("created_at");
  const [dir, setDir] = useState<"asc" | "desc">("desc");

  const [rows, setRows] = useState<SubscriberRow[]>([]);
  const [total, setTotal] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

  useEffect(() => {
    apiGet<{ brands: BrandLite[] }>("/api/admin/brands")
      .then((d) => setBrands(d.brands))
      .catch(() => {});
  }, []);

  const buildParams = useCallback(
    (cursor: string | null) => {
      const p = new URLSearchParams();
      for (const s of statuses) p.append("status", s);
      if (brandId) p.set("brand_id", brandId);
      if (phone.trim()) p.set("phone", phone.trim());
      p.set("sort", sort);
      p.set("dir", dir);
      p.set("limit", "100");
      if (cursor) p.set("cursor", cursor);
      return p;
    },
    [statuses, brandId, phone, sort, dir]
  );

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiGet<ListResponse>(`/api/admin/subscribers?${buildParams(null)}`);
      setRows(data.rows);
      setTotal(data.total);
      setNextCursor(data.next_cursor);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load.");
    } finally {
      setLoading(false);
    }
  }, [buildParams]);

  // Debounced reload on any filter change.
  useEffect(() => {
    const t = setTimeout(reload, 250);
    return () => clearTimeout(t);
  }, [reload]);

  async function loadMore() {
    if (!nextCursor) return;
    setLoadingMore(true);
    try {
      const data = await apiGet<ListResponse>(`/api/admin/subscribers?${buildParams(nextCursor)}`);
      setRows((prev) => [...prev, ...data.rows]);
      setTotal(data.total);
      setNextCursor(data.next_cursor);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load more.");
    } finally {
      setLoadingMore(false);
    }
  }

  function toggleStatus(s: SubscriberStatus) {
    setStatuses((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  }

  const filterSummary = useMemo(() => {
    const parts: string[] = [];
    parts.push(`status=${statuses.length ? statuses.join(", ") : "any"}`);
    const b = brands.find((x) => x.id === brandId);
    parts.push(`brand=${b ? b.name : "all"}`);
    if (phone.trim()) parts.push(`phone~${phone.trim()}`);
    parts.push(`sort=${sort} ${dir}`);
    return parts.join(" · ");
  }, [statuses, brandId, brands, phone, sort, dir]);

  function confirmExport() {
    window.location.href = `/api/admin/subscribers/export?${buildParams(null)}`;
    setExportOpen(false);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Subscribers</h1>
          <p className="mt-1 text-sm text-slate-500">
            {loading ? "Counting…" : `${formatNumber(total)} matching the current filters`}
          </p>
        </div>
        <Button onClick={() => setExportOpen(true)} disabled={loading || total === 0}>
          Export CSV
        </Button>
      </div>

      <Card className="p-4">
        <div className="grid gap-4 md:grid-cols-4">
          <div>
            <p className="mb-1 text-sm font-medium text-slate-700">Status</p>
            <div className="flex flex-wrap gap-2">
              {SUBSCRIBER_STATUSES.map((s) => (
                <label
                  key={s}
                  className="flex cursor-pointer items-center gap-1.5 text-sm text-slate-700"
                >
                  <input
                    type="checkbox"
                    checked={statuses.includes(s)}
                    onChange={() => toggleStatus(s)}
                  />
                  {s}
                </label>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1 text-sm font-medium text-slate-700">Brand</p>
            <Select value={brandId} onChange={(e) => setBrandId(e.target.value)}>
              <option value="">All brands</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <p className="mb-1 text-sm font-medium text-slate-700">Phone search</p>
            <Input
              placeholder="exact or suffix"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div>
            <p className="mb-1 text-sm font-medium text-slate-700">Sort</p>
            <div className="flex gap-2">
              <Select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
                <option value="created_at">created_at</option>
                <option value="status_updated_at">status_updated_at</option>
              </Select>
              <Select value={dir} onChange={(e) => setDir(e.target.value as typeof dir)}>
                <option value="desc">desc</option>
                <option value="asc">asc</option>
              </Select>
            </div>
          </div>
        </div>
      </Card>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Phone</th>
                <th className="px-3 py-2.5">Name</th>
                <th className="px-3 py-2.5">Brand</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Source</th>
                <th className="px-3 py-2.5">Opted in</th>
                <th className="px-3 py-2.5">Opted out</th>
                <th className="px-3 py-2.5">Status updated</th>
                <th className="px-3 py-2.5">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-slate-800">
                    {r.phone_e164}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                    {[r.first_name, r.last_name].filter(Boolean).join(" ") || "—"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-700">{brandName(r)}</td>
                  <td className="px-3 py-2">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-600">{r.source}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-500">
                    {formatTimestamp(r.opted_in_at)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-500">
                    {formatTimestamp(r.opted_out_at)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-500">
                    {formatTimestamp(r.status_updated_at)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-500">
                    {formatTimestamp(r.created_at)}
                  </td>
                </tr>
              ))}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-3 py-10 text-center text-slate-400">
                    No subscribers match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 px-3 py-3 text-sm text-slate-500">
          <span>
            Showing {formatNumber(rows.length)} of {formatNumber(total)}
            {loading && <Spinner className="ml-2 align-middle" />}
          </span>
          {nextCursor && (
            <Button variant="secondary" onClick={loadMore} disabled={loadingMore}>
              {loadingMore ? "Loading…" : "Load more"}
            </Button>
          )}
        </div>
      </Card>

      <Modal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Export subscribers"
        footer={
          <>
            <Button variant="secondary" onClick={() => setExportOpen(false)}>
              Cancel
            </Button>
            <Button onClick={confirmExport}>Export {formatNumber(total)}</Button>
          </>
        }
      >
        <p>
          You are about to export <strong>{formatNumber(total)}</strong> subscribers matching:
        </p>
        <p className="mt-2 rounded-md bg-slate-50 px-3 py-2 font-mono text-xs text-slate-600">
          {filterSummary}
        </p>
        <p className="mt-3 text-xs text-slate-500">
          The file streams directly from the database with all columns and the active filters
          applied.
        </p>
      </Modal>
    </div>
  );
}
