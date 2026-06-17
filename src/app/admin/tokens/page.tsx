"use client";

import { useEffect, useState } from "react";
import { apiGet, apiPatch, apiPost } from "@/lib/api";
import { Button, Card, Input, Label, Select, Spinner } from "@/components/ui";
import { SecretModal } from "@/components/SecretModal";
import { formatTimestamp } from "@/lib/utils";
import type { BrandLite } from "@/lib/types";

interface TokenRow {
  id: string;
  brand_id: string;
  label: string | null;
  token_prefix: string;
  is_active: boolean;
  created_at: string;
  last_used_at: string | null;
  brands: { slug: string; name: string } | { slug: string; name: string }[] | null;
}

function brandName(t: TokenRow): string {
  const b = t.brands;
  if (!b) return "—";
  return Array.isArray(b) ? b[0]?.name ?? "—" : b.name;
}

export default function TokensPage() {
  const [tokens, setTokens] = useState<TokenRow[]>([]);
  const [brands, setBrands] = useState<BrandLite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [brandId, setBrandId] = useState("");
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const [t, b] = await Promise.all([
        apiGet<{ tokens: TokenRow[] }>("/api/admin/tokens"),
        apiGet<{ brands: BrandLite[] }>("/api/admin/brands"),
      ]);
      setTokens(t.tokens);
      setBrands(b.brands);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load tokens.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      apiGet<{ tokens: TokenRow[] }>("/api/admin/tokens"),
      apiGet<{ brands: BrandLite[] }>("/api/admin/brands"),
    ])
      .then(([t, b]) => {
        if (!active) return;
        setTokens(t.tokens);
        setBrands(b.brands);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Failed to load tokens.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!brandId) return;
    setSaving(true);
    setError(null);
    try {
      const res = await apiPost<{ plaintext: string }>("/api/admin/tokens", {
        brand_id: brandId,
        label: label || null,
      });
      setSecret(res.plaintext);
      setLabel("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create token.");
    } finally {
      setSaving(false);
    }
  }

  async function setActive(id: string, isActive: boolean) {
    try {
      await apiPatch(`/api/admin/tokens/${id}`, { is_active: isActive });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update token.");
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold text-slate-900">Brand API Tokens</h1>

      <Card className="p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Create token</h2>
        <form onSubmit={create} className="grid gap-4 md:grid-cols-3">
          <div>
            <Label>Brand</Label>
            <Select value={brandId} onChange={(e) => setBrandId(e.target.value)} required>
              <option value="">Select brand…</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Label (optional)</Label>
            <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="prod form" />
          </div>
          <div className="flex items-end">
            <Button type="submit" disabled={saving || !brandId}>
              {saving ? <Spinner className="border-white/40 border-t-white" /> : "Generate token"}
            </Button>
          </div>
        </form>
      </Card>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Brand</th>
                <th className="px-3 py-2.5">Label</th>
                <th className="px-3 py-2.5">Prefix</th>
                <th className="px-3 py-2.5">Active</th>
                <th className="px-3 py-2.5">Last used</th>
                <th className="px-3 py-2.5">Created</th>
                <th className="px-3 py-2.5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tokens.map((t) => (
                <tr key={t.id}>
                  <td className="px-3 py-2 text-slate-800">{brandName(t)}</td>
                  <td className="px-3 py-2 text-slate-600">{t.label || "—"}</td>
                  <td className="px-3 py-2 font-mono text-slate-600">{t.token_prefix}…</td>
                  <td className="px-3 py-2 text-slate-600">{t.is_active ? "yes" : "revoked"}</td>
                  <td className="px-3 py-2 text-slate-500">{formatTimestamp(t.last_used_at)}</td>
                  <td className="px-3 py-2 text-slate-500">{formatTimestamp(t.created_at)}</td>
                  <td className="px-3 py-2 text-right">
                    {t.is_active ? (
                      <Button variant="danger" onClick={() => setActive(t.id, false)}>
                        Revoke
                      </Button>
                    ) : (
                      <Button variant="secondary" onClick={() => setActive(t.id, true)}>
                        Reactivate
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
              {!loading && tokens.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-slate-400">
                    No tokens yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <SecretModal title="Brand API token" value={secret} onClose={() => setSecret(null)} />
    </div>
  );
}
