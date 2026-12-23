import React, { useCallback, useEffect, useState } from 'react';
import { Edit2, Pin, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { apiFetch, ApiError } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  inputClass,
  Modal,
  PageHeader,
} from '../components/UI';

type Category = 'GENERAL' | 'ACADEMIC' | 'EXAM' | 'ADMISSION' | 'EVENT';

interface CircularItem {
  _id: string;
  titleEn: string;
  titleHi?: string;
  bodyEn: string;
  bodyHi?: string;
  category: Category;
  isPublished: boolean;
  isPinned: boolean;
  publishedAt?: string;
  createdAt?: string;
}

const emptyForm = {
  titleEn: '',
  titleHi: '',
  bodyEn: '',
  bodyHi: '',
  category: 'GENERAL' as Category,
  isPublished: true,
  isPinned: false,
};

const catTone = (cat: Category): 'navy' | 'brass' | 'forest' | 'oxblood' | 'amber' => {
  switch (cat) {
    case 'EXAM':
      return 'oxblood';
    case 'ADMISSION':
      return 'brass';
    case 'ACADEMIC':
      return 'navy';
    case 'EVENT':
      return 'forest';
    default:
      return 'amber';
  }
};

export const CircularsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { lang, t } = useI18n();
  const canWrite = hasPermission('circulars:write');

  const [items, setItems] = useState<CircularItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CircularItem | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ circulars: CircularItem[] } | CircularItem[]>('/api/admin/circulars');
      setItems(Array.isArray(res) ? res : res.circulars || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load circulars.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (c: CircularItem) => {
    setEditing(c);
    setForm({
      titleEn: c.titleEn,
      titleHi: c.titleHi || '',
      bodyEn: c.bodyEn,
      bodyHi: c.bodyHi || '',
      category: c.category,
      isPublished: c.isPublished,
      isPinned: c.isPinned,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFormError('');
    try {
      if (editing) {
        await apiFetch(`/api/admin/circulars/${editing._id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        setSuccess('Circular updated.');
      } else {
        await apiFetch('/api/admin/circulars', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        setSuccess('Circular created.');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to save circular.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (c: CircularItem, field: 'isPublished' | 'isPinned') => {
    setError('');
    try {
      await apiFetch(`/api/admin/circulars/${c._id}`, {
        method: 'PUT',
        body: JSON.stringify({ [field]: !c[field] }),
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update circular.');
    }
  };

  const handleDelete = async (c: CircularItem) => {
    if (!window.confirm(`Delete circular "${c.titleEn}"?`)) return;
    setError('');
    try {
      await apiFetch(`/api/admin/circulars/${c._id}`, { method: 'DELETE' });
      setSuccess('Circular deleted.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to delete circular.');
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow={t('administration')}
        title={t('circulars')}
        subtitle="Bilingual (English / Hindi) institutional circulars, notices, and academic orders."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" />
              {t('refresh')}
            </Button>
            {canWrite && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" />
                New Circular
              </Button>
            )}
          </>
        }
      />

      {error && <div className="mb-4"><Alert tone="error">{error}</Alert></div>}
      {success && <div className="mb-4"><Alert tone="success">{success}</Alert></div>}

      {loading ? (
        <p className="text-sm text-muted">{t('loading')}</p>
      ) : items.length === 0 ? (
        <EmptyState
          title="No circulars published"
          description="Publish official notices in English and Hindi for students, faculty, and the public portal."
          action={
            canWrite ? (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" />
                Create First Circular
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {items.map((c) => {
            const title = lang === 'hi' && c.titleHi ? c.titleHi : c.titleEn;
            const body = lang === 'hi' && c.bodyHi ? c.bodyHi : c.bodyEn;
            return (
              <Card key={c._id} className="p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={catTone(c.category)}>{c.category}</Badge>
                      <Badge tone={c.isPublished ? 'forest' : 'stone'}>
                        {c.isPublished ? 'Published' : 'Draft'}
                      </Badge>
                      {c.isPinned && <Badge tone="brass">Pinned</Badge>}
                      {(c.publishedAt || c.createdAt) && (
                        <span className="text-xs text-muted">
                          {new Date(c.publishedAt || c.createdAt || '').toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      )}
                    </div>
                    <h3 className="font-serif text-2xl font-semibold text-navy">{title}</h3>
                    {lang === 'en' && c.titleHi && (
                      <p className="text-xs text-muted">{c.titleHi}</p>
                    )}
                    <p className="whitespace-pre-line text-sm leading-relaxed text-ink/85">{body}</p>
                  </div>

                  {canWrite && (
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleToggle(c, 'isPublished')}
                      >
                        {c.isPublished ? 'Unpublish' : 'Publish'}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleToggle(c, 'isPinned')}
                        title="Toggle pin"
                      >
                        <Pin className={`h-3.5 w-3.5 ${c.isPinned ? 'text-brass' : ''}`} />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => openEdit(c)}>
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => void handleDelete(c)}>
                        <Trash2 className="h-3.5 w-3.5 text-oxblood" />
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Circular' : 'Publish New Circular'}
        onClose={() => setModalOpen(false)}
        wide
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <Alert tone="error">{formError}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Title (English)" htmlFor="c-ten" required>
              <input
                id="c-ten"
                className={inputClass}
                required
                value={form.titleEn}
                onChange={(e) => setForm({ ...form, titleEn: e.target.value })}
              />
            </Field>
            <Field label="शीर्षक (हिन्दी)" htmlFor="c-thi">
              <input
                id="c-thi"
                className={inputClass}
                value={form.titleHi}
                onChange={(e) => setForm({ ...form, titleHi: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Body (English)" htmlFor="c-ben" required>
            <textarea
              id="c-ben"
              rows={4}
              className={inputClass}
              required
              value={form.bodyEn}
              onChange={(e) => setForm({ ...form, bodyEn: e.target.value })}
            />
          </Field>
          <Field label="विवरण (हिन्दी)" htmlFor="c-bhi">
            <textarea
              id="c-bhi"
              rows={3}
              className={inputClass}
              value={form.bodyHi}
              onChange={(e) => setForm({ ...form, bodyHi: e.target.value })}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Category" htmlFor="c-cat" required>
              <select
                id="c-cat"
                className={inputClass}
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as Category })}
              >
                <option value="GENERAL">GENERAL</option>
                <option value="ACADEMIC">ACADEMIC</option>
                <option value="EXAM">EXAM</option>
                <option value="ADMISSION">ADMISSION</option>
                <option value="EVENT">EVENT</option>
              </select>
            </Field>
            <label className="mt-5 flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={form.isPublished}
                onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
                className="accent-navy"
              />
              Published on portal
            </label>
            <label className="mt-5 flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={form.isPinned}
                onChange={(e) => setForm({ ...form, isPinned: e.target.checked })}
                className="accent-navy"
              />
              Pin to top
            </label>
          </div>
          <div className="flex justify-end gap-2 border-t border-hairline pt-4">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              {t('cancel')}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving...' : t('save')}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
