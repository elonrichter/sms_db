"use client";

import { useEffect, useState } from "react";
import { apiGet, apiPatch, apiPost } from "@/lib/api";
import { Button, Card, Input, Label, Select, Spinner } from "@/components/ui";
import { SecretModal } from "@/components/SecretModal";
import { formatTimestamp } from "@/lib/utils";
import type { AppRole } from "@/lib/types";

interface UserRow {
  id: string;
  nickname: string;
  role: AppRole;
  is_active: boolean;
  created_at: string;
  last_login_at: string | null;
}

export default function UsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [nickname, setNickname] = useState("");
  const [role, setRole] = useState<AppRole>("user");
  const [saving, setSaving] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const d = await apiGet<{ users: UserRow[] }>("/api/admin/users");
      setUsers(d.users);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    apiGet<{ users: UserRow[] }>("/api/admin/users")
      .then((d) => {
        if (active) setUsers(d.users);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Failed to load users.");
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
      const res = await apiPost<{ password: string }>("/api/admin/users", { nickname, role });
      setSecret(res.password);
      setNickname("");
      setRole("user");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create user.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(u: UserRow) {
    try {
      await apiPatch(`/api/admin/users/${u.id}`, { is_active: !u.is_active });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update user.");
    }
  }

  async function resetPassword(u: UserRow) {
    try {
      const res = await apiPatch<{ password: string }>(`/api/admin/users/${u.id}`, {
        reset_password: true,
      });
      setSecret(res.password);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to reset password.");
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold text-slate-900">Users</h1>

      <Card className="p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Create user</h2>
        <form onSubmit={create} className="grid gap-4 md:grid-cols-3">
          <div>
            <Label>Nickname</Label>
            <Input value={nickname} onChange={(e) => setNickname(e.target.value)} required />
          </div>
          <div>
            <Label>Role</Label>
            <Select value={role} onChange={(e) => setRole(e.target.value as AppRole)}>
              <option value="user">user</option>
              <option value="super_admin">super_admin</option>
            </Select>
          </div>
          <div className="flex items-end">
            <Button type="submit" disabled={saving}>
              {saving ? (
                <Spinner className="border-white/40 border-t-white" />
              ) : (
                "Create & generate password"
              )}
            </Button>
          </div>
        </form>
        <p className="mt-2 text-xs text-slate-500">
          A strong password is generated and shown once. Only its argon2id hash is stored.
        </p>
      </Card>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Nickname</th>
                <th className="px-3 py-2.5">Role</th>
                <th className="px-3 py-2.5">Active</th>
                <th className="px-3 py-2.5">Last login</th>
                <th className="px-3 py-2.5">Created</th>
                <th className="px-3 py-2.5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-3 py-2 font-medium text-slate-800">{u.nickname}</td>
                  <td className="px-3 py-2 text-slate-600">{u.role}</td>
                  <td className="px-3 py-2 text-slate-600">{u.is_active ? "yes" : "disabled"}</td>
                  <td className="px-3 py-2 text-slate-500">{formatTimestamp(u.last_login_at)}</td>
                  <td className="px-3 py-2 text-slate-500">{formatTimestamp(u.created_at)}</td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-2">
                      <Button variant="secondary" onClick={() => resetPassword(u)}>
                        Reset password
                      </Button>
                      <Button
                        variant={u.is_active ? "danger" : "secondary"}
                        onClick={() => toggleActive(u)}
                      >
                        {u.is_active ? "Disable" : "Enable"}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && users.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-slate-400">
                    No users yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <SecretModal title="User password" value={secret} onClose={() => setSecret(null)} />
    </div>
  );
}
