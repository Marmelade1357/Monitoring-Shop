import { ChangeEvent, Fragment, FormEvent, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import ConfirmModal from "../components/ConfirmModal";
import type { AdminCategoryRow, AdminProductRow, AdminTargetRow, AdminUserRow } from "@/types/api";

type Tab = "users" | "targets" | "products" | "settings";

export default function Admin() {
  const [tab, setTab] = useState<Tab>("users");
  return (
    <div className="page">
      <div className="tabs">
        <button className={tab === "users" ? "active" : ""} onClick={() => setTab("users")}>
          Benutzer
        </button>
        <button className={tab === "targets" ? "active" : ""} onClick={() => setTab("targets")}>
          Wochenziele
        </button>
        <button className={tab === "products" ? "active" : ""} onClick={() => setTab("products")}>
          Produkte
        </button>
        <button className={tab === "settings" ? "active" : ""} onClick={() => setTab("settings")}>
          Einstellungen
        </button>
      </div>
      {tab === "users" && <UsersTab />}
      {tab === "targets" && <TargetsTab />}
      {tab === "products" && <ProductsTab />}
      {tab === "settings" && <SettingsTab />}
    </div>
  );
}

function UsersTab() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [resetForId, setResetForId] = useState<number | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{
    user: AdminUserRow;
    kind: "reject" | "remove";
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function reload() {
    setLoading(true);
    api
      .get<AdminUserRow[]>("/admin/users")
      .then(setUsers)
      .finally(() => setLoading(false));
  }

  useEffect(reload, []);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  }

  async function approve(u: AdminUserRow) {
    await api.post(`/admin/users/${u.id}/approve`);
    reload();
  }

  async function confirmDelete() {
    if (!confirmTarget) return;
    const { user } = confirmTarget;
    setConfirmTarget(null);
    try {
      await api.del(`/admin/users/${user.id}`);
      reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Fehler beim Löschen.");
    }
  }

  const pending = users.filter((u) => u.pending_approval);
  const others = users.filter((u) => !u.pending_approval);

  return (
    <div>
      {loading && <div className="muted">Lädt…</div>}

      {!loading && pending.length > 0 && (
        <>
          <div className="group-title">Neue Registrierungen</div>
          {pending.map((u) => (
            <div className="card" key={u.id}>
              <div className="product-row">
                <div>
                  <div className="name">{u.display_name}</div>
                  <div className="muted">@{u.username}</div>
                </div>
                <span className="muted">wartet auf Freischaltung</span>
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <button
                  className="btn btn-primary btn-sm"
                  style={{ marginTop: 0 }}
                  onClick={() => approve(u)}
                >
                  Freischalten
                </button>
                <button
                  className="btn btn-danger btn-sm"
                  onClick={() => setConfirmTarget({ user: u, kind: "reject" })}
                >
                  Ablehnen
                </button>
              </div>
            </div>
          ))}
          <div className="group-title">Alle Benutzer</div>
        </>
      )}

      {!loading &&
        others.map((u) => (
          <div className="card" key={u.id}>
            <div className="product-row">
              <div>
                <div className="name">
                  {u.display_name} {u.role === "admin" && <span className="muted">· Admin</span>}
                </div>
                <div className="muted">@{u.username}</div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setResetForId(resetForId === u.id ? null : u.id)}
              >
                Passwort zurücksetzen
              </button>
              <button
                className="btn btn-danger btn-sm"
                onClick={() => setConfirmTarget({ user: u, kind: "remove" })}
              >
                Löschen
              </button>
            </div>
            {resetForId === u.id && <ResetPasswordForm userId={u.id} onDone={() => setResetForId(null)} />}
          </div>
        ))}

      {!showCreate && (
        <button className="btn btn-primary" style={{ marginTop: 6 }} onClick={() => setShowCreate(true)}>
          + Mitarbeiter anlegen
        </button>
      )}
      {showCreate && (
        <CreateUserForm
          onDone={() => {
            setShowCreate(false);
            reload();
          }}
          onCancel={() => setShowCreate(false)}
        />
      )}

      {confirmTarget && (
        <ConfirmModal
          message={
            confirmTarget.kind === "reject"
              ? `Sicher, dass ${confirmTarget.user.display_name}s Registrierung abgelehnt werden soll?`
              : `Sicher, dass ${confirmTarget.user.display_name}s Zugang gelöscht werden soll?`
          }
          confirmLabel={confirmTarget.kind === "reject" ? "Ablehnen" : "Löschen"}
          danger
          onConfirm={confirmDelete}
          onCancel={() => setConfirmTarget(null)}
        />
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function ResetPasswordForm({ userId, onDone }: { userId: number; onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.post(`/admin/users/${userId}/reset-password`, { newPassword: password });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Fehler.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ marginTop: 10 }}>
      <label>Neues Passwort</label>
      <input
        type="text"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
        minLength={4}
      />
      {error && <p className="error-text">{error}</p>}
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <button className="btn btn-secondary btn-sm" type="submit" disabled={busy}>
          Speichern
        </button>
        <button className="btn btn-secondary btn-sm" type="button" onClick={onDone}>
          Abbrechen
        </button>
      </div>
    </form>
  );
}

function CreateUserForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"employee" | "admin">("employee");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.post("/admin/users", { username, displayName, password, role });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Fehler.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={submit} style={{ marginTop: 10 }}>
      <label>Name</label>
      <input type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
      <label>Benutzername (Login)</label>
      <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} required />
      <label>Passwort</label>
      <input
        type="text"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
        minLength={4}
      />
      <label>Rolle</label>
      <select value={role} onChange={(e) => setRole(e.target.value as "employee" | "admin")}>
        <option value="employee">Mitarbeiter</option>
        <option value="admin">Admin</option>
      </select>
      {error && <p className="error-text">{error}</p>}
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button className="btn btn-secondary btn-sm" type="submit" disabled={busy}>
          Anlegen
        </button>
        <button className="btn btn-secondary btn-sm" type="button" onClick={onCancel}>
          Abbrechen
        </button>
      </div>
    </form>
  );
}

// Ein Wochenziel gilt für ALLE Kalenderwochen gleichzeitig (kein Verlauf pro Woche
// mehr) - eine Änderung hier wirkt sich sofort auf jede Woche (vergangen wie zukünftig)
// aus, genau wie in der Excel-Vorlage.
function TargetsTab() {
  const [targets, setTargets] = useState<AdminTargetRow[]>([]);
  const [loading, setLoading] = useState(true);
  const debounceTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  function reload() {
    setLoading(true);
    api
      .get<{ targets: AdminTargetRow[] }>("/admin/week/targets")
      .then((res) => setTargets(res.targets))
      .finally(() => setLoading(false));
  }

  useEffect(reload, []);

  // Nutzt die funktionale Form von setTargets, um den zusammengeführten Wert synchron
  // (im gleichen Tick) zu bekommen - so bleibt der debounced Speichervorgang auch bei
  // schnellem Tippen in mehreren Feldern hintereinander garantiert aktuell.
  function save(productId: number, patch: Partial<AdminTargetRow>) {
    let merged: AdminTargetRow | undefined;
    setTargets((prev) =>
      prev.map((t) => {
        if (t.productId !== productId) return t;
        merged = { ...t, ...patch };
        return merged;
      })
    );
    clearTimeout(debounceTimers.current[productId]);
    debounceTimers.current[productId] = setTimeout(async () => {
      if (!merged) return;
      await api.put("/admin/week/targets", {
        productId,
        targetQty: merged.targetQty,
        customerRateGoal: merged.customerRateGoal,
      });
    }, 500);
  }

  return (
    <div>
      <p className="muted">Änderungen gelten sofort für alle Kalenderwochen (vergangen wie zukünftig).</p>
      {loading && <div className="muted">Lädt…</div>}
      {!loading && (
        <div className="table-scroll">
          <table className="week-table simple-table">
            <thead>
              <tr>
                <th className="col-name">Produkt</th>
                <th>Ziel (Woche)</th>
                <th>Kundenrate Soll</th>
              </tr>
            </thead>
            <tbody>
              {targets.map((row) => (
                <tr key={row.productId}>
                  <td className="col-name">
                    {row.name}
                    {row.isComputed && <span className="muted"> · inkl. Erstkarte + Zweitkarte PK</span>}
                  </td>
                  <td>
                    <input
                      type="number"
                      className="cell-input cell-input-wide"
                      value={row.targetQty}
                      onChange={(e) => save(row.productId, { targetQty: Number(e.target.value) })}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      className="cell-input cell-input-wide"
                      value={row.customerRateGoal}
                      onChange={(e) => save(row.productId, { customerRateGoal: Number(e.target.value) })}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// Kategorien und Produkte selbst verwalten - Kategorien sind im Kern nur ein Name (der
// als group_name bei den Produkten wiederverwendet wird, siehe Backend), eine Kategorie
// lässt sich erst löschen, wenn kein Produkt mehr darin ist (schützt davor, dass Produkte
// "herrenlos" werden). Wochenziel/Kundenrate werden bewusst weiter im Tab "Wochenziele"
// gepflegt, hier geht es nur um Name/Kategorie/Status.
function ProductsTab() {
  const [categories, setCategories] = useState<AdminCategoryRow[]>([]);
  const [products, setProducts] = useState<AdminProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [renameCategoryId, setRenameCategoryId] = useState<number | null>(null);
  const [editProductId, setEditProductId] = useState<number | null>(null);
  const [confirmDeleteCategory, setConfirmDeleteCategory] = useState<AdminCategoryRow | null>(null);
  const [confirmDeleteProduct, setConfirmDeleteProduct] = useState<AdminProductRow | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function reload() {
    setLoading(true);
    Promise.all([
      api.get<AdminCategoryRow[]>("/admin/categories"),
      api.get<AdminProductRow[]>("/admin/products"),
    ])
      .then(([cats, prods]) => {
        setCategories(cats);
        setProducts(prods);
      })
      .finally(() => setLoading(false));
  }

  useEffect(reload, []);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }

  async function doDeleteCategory() {
    if (!confirmDeleteCategory) return;
    const cat = confirmDeleteCategory;
    setConfirmDeleteCategory(null);
    try {
      await api.del(`/admin/categories/${cat.id}`);
      reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Fehler beim Löschen.");
    }
  }

  async function doDeleteProduct() {
    if (!confirmDeleteProduct) return;
    const p = confirmDeleteProduct;
    setConfirmDeleteProduct(null);
    try {
      const res = await api.del<{ ok: boolean; deactivatedInstead: boolean }>(`/admin/products/${p.id}`);
      showToast(
        res.deactivatedInstead
          ? `„${p.name}“ hat schon erfasste Absätze und wurde deaktiviert statt gelöscht.`
          : `„${p.name}“ gelöscht.`
      );
      reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Fehler beim Löschen.");
    }
  }

  const unassigned = products.filter((p) => !categories.some((c) => c.name === p.group_name));

  return (
    <div>
      <div className="group-title">Kategorien</div>
      <div className="card">
        {loading && <div className="muted">Lädt…</div>}
        {!loading && categories.length === 0 && (
          <p className="muted" style={{ margin: 0 }}>
            Noch keine Kategorien angelegt.
          </p>
        )}
        {!loading &&
          categories.map((c) => {
            const count = products.filter((p) => p.group_name === c.name).length;
            return (
              <div key={c.id} style={{ marginBottom: 10 }}>
                <div className="product-row">
                  <div className="name">{c.name}</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="muted">
                      {count} Produkt{count === 1 ? "" : "e"}
                    </span>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => setRenameCategoryId(renameCategoryId === c.id ? null : c.id)}
                    >
                      Umbenennen
                    </button>
                    <button
                      className="btn btn-danger btn-sm"
                      disabled={count > 0}
                      title={count > 0 ? "Erst alle Produkte daraus verschieben oder löschen." : undefined}
                      onClick={() => setConfirmDeleteCategory(c)}
                    >
                      Löschen
                    </button>
                  </div>
                </div>
                {renameCategoryId === c.id && (
                  <RenameCategoryForm
                    category={c}
                    onDone={() => {
                      setRenameCategoryId(null);
                      reload();
                    }}
                    onCancel={() => setRenameCategoryId(null)}
                  />
                )}
              </div>
            );
          })}

        {!showAddCategory && (
          <button className="btn btn-secondary btn-sm" onClick={() => setShowAddCategory(true)}>
            + Kategorie anlegen
          </button>
        )}
        {showAddCategory && (
          <AddCategoryForm
            onDone={() => {
              setShowAddCategory(false);
              reload();
            }}
            onCancel={() => setShowAddCategory(false)}
          />
        )}
      </div>

      <div className="group-title">Produkte</div>

      {/* Kompakte Tabelle statt einer Karte pro Produkt - bei 20+ Produkten war die
          Karten-Liste ein langes Scrollen ohne Überblick. Gleiches Prinzip wie die
          Wochentabellen (Kategorie als Gruppenzeile, siehe .group-row), damit sich auf
          einen Blick sehen lässt, was wo einsortiert ist. */}
      {!loading && (categories.length > 0 || unassigned.length > 0) && (
        <div className="table-scroll">
          <table className="week-table simple-table products-table">
            <thead>
              <tr>
                <th className="col-name">Produkt</th>
                <th>Status</th>
                <th>Aktionen</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => {
                const items = products.filter((p) => p.group_name === c.name);
                if (items.length === 0) return null;
                return (
                  <Fragment key={c.id}>
                    <tr className="group-row">
                      <td colSpan={3}>{c.name}</td>
                    </tr>
                    {items.map((p) => (
                      <ProductRow
                        key={p.id}
                        product={p}
                        categories={categories}
                        editing={editProductId === p.id}
                        onEditToggle={() => setEditProductId(editProductId === p.id ? null : p.id)}
                        onSaved={() => {
                          setEditProductId(null);
                          reload();
                        }}
                        onDeleteRequest={() => setConfirmDeleteProduct(p)}
                      />
                    ))}
                  </Fragment>
                );
              })}

              {unassigned.length > 0 && (
                <Fragment>
                  <tr className="group-row">
                    <td colSpan={3}>Ohne Kategorie</td>
                  </tr>
                  {unassigned.map((p) => (
                    <ProductRow
                      key={p.id}
                      product={p}
                      categories={categories}
                      editing={editProductId === p.id}
                      onEditToggle={() => setEditProductId(editProductId === p.id ? null : p.id)}
                      onSaved={() => {
                        setEditProductId(null);
                        reload();
                      }}
                      onDeleteRequest={() => setConfirmDeleteProduct(p)}
                    />
                  ))}
                </Fragment>
              )}
            </tbody>
          </table>
        </div>
      )}

      {!loading && categories.length === 0 && (
        <p className="muted">Lege zuerst eine Kategorie an, bevor du Produkte hinzufügst.</p>
      )}
      {!loading && categories.length > 0 && products.length === 0 && (
        <p className="muted">Noch keine Produkte angelegt.</p>
      )}

      {!showAddProduct && categories.length > 0 && (
        <button className="btn btn-primary" style={{ marginTop: 14 }} onClick={() => setShowAddProduct(true)}>
          + Produkt hinzufügen
        </button>
      )}
      {showAddProduct && (
        <AddProductForm
          categories={categories}
          onDone={() => {
            setShowAddProduct(false);
            reload();
          }}
          onCancel={() => setShowAddProduct(false)}
        />
      )}

      {confirmDeleteCategory && (
        <ConfirmModal
          message={`Kategorie „${confirmDeleteCategory.name}“ wirklich löschen?`}
          confirmLabel="Löschen"
          danger
          onConfirm={doDeleteCategory}
          onCancel={() => setConfirmDeleteCategory(null)}
        />
      )}
      {confirmDeleteProduct && (
        <ConfirmModal
          message={`Produkt „${confirmDeleteProduct.name}“ wirklich löschen?\nFalls dazu schon Absätze erfasst wurden, wird es stattdessen nur deaktiviert - die Historie bleibt dann erhalten.`}
          confirmLabel="Löschen"
          danger
          onConfirm={doDeleteProduct}
          onCancel={() => setConfirmDeleteProduct(null)}
        />
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function AddCategoryForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.post("/admin/categories", { name });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Fehler.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ marginTop: 10 }}>
      <label>Name der Kategorie</label>
      <input type="text" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
      {error && <p className="error-text">{error}</p>}
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <button className="btn btn-secondary btn-sm" type="submit" disabled={busy}>
          Anlegen
        </button>
        <button className="btn btn-secondary btn-sm" type="button" onClick={onCancel}>
          Abbrechen
        </button>
      </div>
    </form>
  );
}

function RenameCategoryForm({
  category,
  onDone,
  onCancel,
}: {
  category: AdminCategoryRow;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(category.name);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.patch(`/admin/categories/${category.id}`, { name });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Fehler.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ marginTop: 8 }}>
      <input type="text" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
      {error && <p className="error-text">{error}</p>}
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <button className="btn btn-secondary btn-sm" type="submit" disabled={busy}>
          Speichern
        </button>
        <button className="btn btn-secondary btn-sm" type="button" onClick={onCancel}>
          Abbrechen
        </button>
      </div>
    </form>
  );
}

function ProductRow({
  product,
  categories,
  editing,
  onEditToggle,
  onSaved,
  onDeleteRequest,
}: {
  product: AdminProductRow;
  categories: AdminCategoryRow[];
  editing: boolean;
  onEditToggle: () => void;
  onSaved: () => void;
  onDeleteRequest: () => void;
}) {
  return (
    <>
      <tr>
        <td className="col-name">{product.name}</td>
        <td>
          {product.active ? (
            <span className="muted">Aktiv</span>
          ) : (
            <span className="muted" style={{ color: "var(--bad)" }}>
              Deaktiviert
            </span>
          )}
        </td>
        <td>
          <div style={{ display: "flex", gap: 6, justifyContent: "center" }}>
            <button className="btn btn-secondary btn-sm" onClick={onEditToggle}>
              {editing ? "Schließen" : "Bearbeiten"}
            </button>
            <button className="btn btn-danger btn-sm" onClick={onDeleteRequest}>
              Löschen
            </button>
          </div>
        </td>
      </tr>
      {editing && (
        <tr className="edit-row">
          <td colSpan={3}>
            <EditProductForm
              product={product}
              categories={categories}
              onDone={onSaved}
              onCancel={onEditToggle}
            />
          </td>
        </tr>
      )}
    </>
  );
}

function EditProductForm({
  product,
  categories,
  onDone,
  onCancel,
}: {
  product: AdminProductRow;
  categories: AdminCategoryRow[];
  onDone: () => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(product.name);
  const [groupName, setGroupName] = useState(product.group_name);
  const [active, setActive] = useState(!!product.active);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.patch(`/admin/products/${product.id}`, { name, groupName, active: active ? 1 : 0 });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Fehler.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="card"
      onSubmit={submit}
      style={{ margin: 0, textAlign: "left", whiteSpace: "normal", maxWidth: 360 }}
    >
      <label>Name</label>
      <input type="text" value={name} onChange={(e) => setName(e.target.value)} required />
      <label>Kategorie</label>
      <select value={groupName} onChange={(e) => setGroupName(e.target.value)}>
        {!categories.some((c) => c.name === groupName) && (
          <option value={groupName}>{groupName || "(ohne Kategorie)"}</option>
        )}
        {categories.map((c) => (
          <option key={c.id} value={c.name}>
            {c.name}
          </option>
        ))}
      </select>
      <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 14 }}>
        <input
          type="checkbox"
          checked={active}
          onChange={(e) => setActive(e.target.checked)}
          style={{ width: "auto" }}
        />
        Aktiv (in Absätze/Aufschlüsselung sichtbar)
      </label>
      {error && <p className="error-text">{error}</p>}
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button className="btn btn-secondary btn-sm" type="submit" disabled={busy}>
          Speichern
        </button>
        <button className="btn btn-secondary btn-sm" type="button" onClick={onCancel}>
          Abbrechen
        </button>
      </div>
    </form>
  );
}

function AddProductForm({
  categories,
  onDone,
  onCancel,
}: {
  categories: AdminCategoryRow[];
  onDone: () => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [groupName, setGroupName] = useState(categories[0]?.name || "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.post("/admin/products", { name, groupName });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Fehler.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={submit} style={{ marginTop: 10 }}>
      <label>Name</label>
      <input type="text" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
      <label>Kategorie</label>
      <select value={groupName} onChange={(e) => setGroupName(e.target.value)}>
        {categories.map((c) => (
          <option key={c.id} value={c.name}>
            {c.name}
          </option>
        ))}
      </select>
      <p className="muted" style={{ marginTop: 10 }}>
        Wochenziel und Kundenrate lassen sich danach im Tab „Wochenziele“ setzen (starten bei 0).
      </p>
      {error && <p className="error-text">{error}</p>}
      <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
        <button className="btn btn-secondary btn-sm" type="submit" disabled={busy}>
          Anlegen
        </button>
        <button className="btn btn-secondary btn-sm" type="button" onClick={onCancel}>
          Abbrechen
        </button>
      </div>
    </form>
  );
}

// Bild für die "Provisionierung"-Seite hochladen (für alle Nutzer sichtbar). Zeigt eine
// Vorschau des aktuell gespeicherten Bilds, falls schon eins hochgeladen wurde.
function SettingsTab() {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [hasImage, setHasImage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function reload() {
    setLoading(true);
    api
      .getBlob("/provisionierung")
      .then(({ blob }) => {
        setPreviewUrl(URL.createObjectURL(blob));
        setHasImage(true);
      })
      .catch(() => setHasImage(false))
      .finally(() => setLoading(false));
  }

  useEffect(reload, []);

  async function onFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      await api.putBlob("/admin/provisionierung", file);
      reload();
      setToast("Bild gespeichert.");
      setTimeout(() => setToast(null), 1800);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Hochladen fehlgeschlagen.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div>
      <div className="card">
        <div className="name" style={{ marginBottom: 8 }}>
          Provisionierung
        </div>
        <p className="muted" style={{ marginTop: 0 }}>
          Dieses Bild sehen alle Mitarbeiter unter „Provisionierung“. Erlaubt sind PNG, JPEG, WEBP oder GIF
          (max. 8 MB).
        </p>

        {loading && <div className="muted">Lädt…</div>}
        {!loading && hasImage && previewUrl && (
          <div className="provisionierung-card" style={{ marginBottom: 14 }}>
            <img src={previewUrl} alt="Aktuelles Provisionierungs-Bild" />
          </div>
        )}
        {!loading && !hasImage && <p className="muted">Noch kein Bild hochgeladen.</p>}

        <label
          htmlFor="provisionierung-upload"
          className="btn btn-secondary"
          style={{ display: "inline-flex" }}
        >
          {uploading ? "Wird hochgeladen…" : hasImage ? "Bild ersetzen" : "Bild hochladen"}
        </label>
        <input
          id="provisionierung-upload"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={onFileChange}
          disabled={uploading}
          style={{ display: "none" }}
        />

        {error && <p className="error-text">{error}</p>}
      </div>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
