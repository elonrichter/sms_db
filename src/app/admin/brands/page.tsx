"use client";

import { useEffect, useState } from "react";
import { apiGet, apiPost } from "@/lib/api";
import { Button, Card, Input, Label, Spinner } from "@/components/ui";

interface Brand {
  id: string;
  slug: string;
  name: string;
  is_active: boolean;
}

export default function BrandsPage() {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [domain, setDomain] = useState("");
  const [vertical, setVertical] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const d = await apiGet<{ brands: Brand[] }>("/api/admin/brands");
      setBrands(d.brands);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load brands.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    apiGet<{ brands: Brand[] }>("/api/admin/brands")
      .then((d) => {
        if (active) setBrands(d.brands);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Failed to load brands.");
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
    setSaving(true);
    setError(null);
    try {
      await apiPost("/api/admin/brands", {
        slug,
        name,
        domain: domain || null,
        vertical: vertical || null,
      });
      setSlug("");
      setName("");
      setDomain("");
      setVertical("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create brand.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold text-slate-900">Brands</h1>

      <Card className="p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Add brand</h2>
        <form onSubmit={create} className="grid gap-4 md:grid-cols-4">
          <div>
            <Label>Slug</Label>
            <Input
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase())}
              placeholder="acme"
              required
            />
          </div>
          <div>
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Acme" required />
          </div>
          <div>
            <Label>Domain (optional)</Label>
            <Input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="acme.com" />
          </div>
          <div>
            <Label>Vertical (optional)</Label>
            <Input value={vertical} onChange={(e) => setVertical(e.target.value)} />
          </div>
          <div className="md:col-span-4">
            <Button type="submit" disabled={saving}>
              {saving ? <Spinner className="border-white/40 border-t-white" /> : "Create brand"}
            </Button>
          </div>
        </form>
      </Card>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <Card className="overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2.5">Name</th>
              <th className="px-3 py-2.5">Slug</th>
              <th className="px-3 py-2.5">Active</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {brands.map((b) => (
              <tr key={b.id}>
                <td className="px-3 py-2 text-slate-800">{b.name}</td>
                <td className="px-3 py-2 font-mono text-slate-600">{b.slug}</td>
                <td className="px-3 py-2 text-slate-600">{b.is_active ? "yes" : "no"}</td>
              </tr>
            ))}
            {!loading && brands.length === 0 && (
              <tr>
                <td colSpan={3} className="px-3 py-8 text-center text-slate-400">
                  No brands yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
