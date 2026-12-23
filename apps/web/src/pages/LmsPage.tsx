import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Download,
  ExternalLink,
  FileText,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch, downloadFile } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  inputClass,
} from '../components/UI';

interface OfferingOpt {
  _id: string;
  section?: string;
  courseId?: { _id?: string; code?: string; title?: string } | string;
}

interface CourseNote {
  _id: string;
  title: string;
  description?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  externalUrl?: string;
  offeringId?: OfferingOpt | string;
  uploadedBy?: { _id?: string; name?: string } | string;
  createdAt?: string;
}

function offeringLabel(o?: OfferingOpt | string): string {
  if (!o || typeof o === 'string') return 'Course Offering';
  const c = typeof o.courseId === 'object' && o.courseId ? o.courseId : null;
  return `${c?.code || 'COURSE'} — ${c?.title || 'Subject'}${o.section ? ` (Sec ${o.section})` : ''}`;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const LmsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { t } = useI18n();

  const canWrite = hasPermission('lms:write');

  const [offerings, setOfferings] = useState<OfferingOpt[]>([]);
  const [notes, setNotes] = useState<CourseNote[]>([]);
  const [filterOfferingId, setFilterOfferingId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Upload modal
  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState<'file' | 'url'>('file');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    offeringId: '',
    title: '',
    description: '',
    externalUrl: '',
  });

  const loadOfferings = useCallback(async () => {
    try {
      const res = await apiFetch<any>('/api/academic/offerings');
      const list = Array.isArray(res) ? res : res?.offerings ?? res?.items ?? [];
      setOfferings(list);
    } catch {
      // non-fatal
    }
  }, []);

  const loadNotes = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const q = filterOfferingId ? `?offeringId=${encodeURIComponent(filterOfferingId)}` : '';
      const res = await apiFetch<any>(`/api/lms/notes${q}`);
      const list: CourseNote[] = Array.isArray(res) ? res : res?.notes ?? res?.items ?? [];
      setNotes(list);
    } catch (err: any) {
      setError(err?.message || 'Failed to load course notes.');
    } finally {
      setLoading(false);
    }
  }, [filterOfferingId]);

  useEffect(() => {
    void loadOfferings();
  }, [loadOfferings]);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!form.offeringId || !form.title.trim()) {
      setError('Please select a course offering and enter a title.');
      return;
    }

    setUploading(true);
    try {
      if (mode === 'file') {
        if (!selectedFile) {
          setError('Please choose a file to upload.');
          setUploading(false);
          return;
        }
        const fd = new FormData();
        fd.append('offeringId', form.offeringId);
        fd.append('title', form.title.trim());
        fd.append('description', form.description.trim());
        fd.append('file', selectedFile);
        await apiFetch('/api/lms/notes', { method: 'POST', body: fd });
      } else {
        if (!form.externalUrl.trim()) {
          setError('Please provide a valid external resource URL.');
          setUploading(false);
          return;
        }
        await apiFetch('/api/lms/notes', {
          method: 'POST',
          body: JSON.stringify({
            offeringId: form.offeringId,
            title: form.title.trim(),
            description: form.description.trim(),
            externalUrl: form.externalUrl.trim(),
          }),
        });
      }

      setModalOpen(false);
      setForm({ offeringId: '', title: '', description: '', externalUrl: '' });
      setSelectedFile(null);
      setSuccess('Course material published successfully.');
      await loadNotes();
    } catch (err: any) {
      setError(err?.message || 'Failed to upload course note.');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (note: CourseNote) => {
    setDownloadingId(note._id);
    setError('');
    try {
      await downloadFile(
        `/api/lms/notes/${encodeURIComponent(note._id)}/download`,
        note.fileName || `${note.title}.pdf`
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to download course material.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDelete = async (noteId: string) => {
    setError('');
    setSuccess('');
    try {
      await apiFetch(`/api/lms/notes/${encodeURIComponent(noteId)}`, { method: 'DELETE' });
      setSuccess('Course note removed.');
      await loadNotes();
    } catch (err: any) {
      setError(err?.message || 'Failed to delete course note.');
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Learning Repository"
        title={t('lms')}
        subtitle="Browse lecture notes, syllabi, lab manuals, and curated reading links organized by course offering."
        actions={
          canWrite && (
            <Button
              onClick={() => {
                setForm((f) => ({ ...f, offeringId: filterOfferingId || f.offeringId }));
                setModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Upload Material
            </Button>
          )
        }
      />

      {error && (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      {success && (
        <div className="mb-4">
          <Alert tone="success">{success}</Alert>
        </div>
      )}

      <Card className="mb-6 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full max-w-md">
            <Field label="Filter by Course Offering" htmlFor="lms-offering">
              <select
                id="lms-offering"
                value={filterOfferingId}
                onChange={(e) => setFilterOfferingId(e.target.value)}
                className={inputClass}
              >
                <option value="">All Accessible Offerings</option>
                {offerings.map((o) => (
                  <option key={o._id} value={o._id}>
                    {offeringLabel(o)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <p className="text-xs text-muted tabular-nums">
            {notes.length} resource{notes.length === 1 ? '' : 's'} listed
          </p>
        </div>
      </Card>

      {loading ? (
        <Card className="p-8 text-center text-sm text-muted">{t('loading')}</Card>
      ) : notes.length === 0 ? (
        <EmptyState
          title="No course materials available"
          description={
            canWrite
              ? 'Upload a lecture handout, PDF note, or external reading link for your students.'
              : 'Course notes and handouts uploaded by your instructors will appear here.'
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {notes.map((note) => {
            const uploader =
              typeof note.uploadedBy === 'object' && note.uploadedBy ? note.uploadedBy.name : '';
            const hasFile = Boolean(note.fileName);
            return (
              <Card key={note._id} className="flex flex-col justify-between p-5">
                <div>
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-brass">
                      {hasFile ? (
                        <FileText className="h-4 w-4 shrink-0" />
                      ) : (
                        <BookOpen className="h-4 w-4 shrink-0" />
                      )}
                      <span className="text-[11px] font-semibold uppercase tracking-[0.1em]">
                        {offeringLabel(note.offeringId).split(' — ')[0]}
                      </span>
                    </div>
                    <Badge tone={hasFile ? 'navy' : 'brass'}>
                      {hasFile ? 'DOCUMENT' : 'LINK'}
                    </Badge>
                  </div>

                  <h3 className="font-serif text-xl font-semibold text-navy">{note.title}</h3>
                  {note.description && (
                    <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-muted">
                      {note.description}
                    </p>
                  )}

                  <div className="mt-3 space-y-1 text-[11px] text-muted">
                    {note.fileName && (
                      <p className="truncate font-mono">
                        {note.fileName}
                        {note.sizeBytes ? ` (${formatBytes(note.sizeBytes)})` : ''}
                      </p>
                    )}
                    {uploader && <p>Posted by {uploader}</p>}
                    {note.createdAt && (
                      <p className="tabular-nums">
                        {new Date(note.createdAt).toLocaleDateString()}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
                  <div className="flex items-center gap-2">
                    {hasFile && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={downloadingId === note._id}
                        onClick={() => void handleDownload(note)}
                      >
                        <Download className="h-3.5 w-3.5" />
                        {downloadingId === note._id ? 'Downloading...' : 'Download'}
                      </Button>
                    )}
                    {note.externalUrl && (
                      <a
                        href={note.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 border border-hairline bg-white px-3 py-1.5 text-xs font-medium text-navy hover:bg-stone"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open Link
                      </a>
                    )}
                  </div>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(note._id)}
                      className="p-1.5 text-muted hover:text-oxblood"
                      title="Delete material"
                      aria-label="Delete material"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Upload Modal */}
      <Modal open={modalOpen} title="Upload Course Material" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleUpload} className="space-y-4">
          <Field label="Course Offering" required>
            <select
              required
              value={form.offeringId}
              onChange={(e) => setForm((f) => ({ ...f, offeringId: e.target.value }))}
              className={inputClass}
            >
              <option value="">Select offering...</option>
              {offerings.map((o) => (
                <option key={o._id} value={o._id}>
                  {offeringLabel(o)}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Resource Title" required>
            <input
              required
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="e.g. Unit 3 — Graph Algorithms Lecture Notes"
              className={inputClass}
            />
          </Field>

          <Field label="Description (Optional)">
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Brief overview of the material..."
              className={inputClass}
            />
          </Field>

          <div className="flex items-center gap-4 border-t border-hairline pt-3 text-xs">
            <label className="flex items-center gap-1.5 font-medium text-ink">
              <input
                type="radio"
                checked={mode === 'file'}
                onChange={() => setMode('file')}
              />
              Upload File
            </label>
            <label className="flex items-center gap-1.5 font-medium text-ink">
              <input
                type="radio"
                checked={mode === 'url'}
                onChange={() => setMode('url')}
              />
              External URL
            </label>
          </div>

          {mode === 'file' ? (
            <Field label="Attachment File" required hint="PDF, DOC, PPT, TXT, or ZIP.">
              <input
                type="file"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                className="w-full border border-hairline bg-paper px-3 py-2 text-xs text-ink"
              />
            </Field>
          ) : (
            <Field label="External Resource URL" required>
              <input
                type="url"
                required
                value={form.externalUrl}
                onChange={(e) => setForm((f) => ({ ...f, externalUrl: e.target.value }))}
                placeholder="https://..."
                className={inputClass}
              />
            </Field>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              {t('cancel')}
            </Button>
            <Button type="submit" disabled={uploading}>
              <Upload className="h-4 w-4" />
              {uploading ? 'Uploading...' : 'Publish Note'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
