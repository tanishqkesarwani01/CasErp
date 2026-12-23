import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { apiFetch } from '../api';
import { useI18n } from '../i18n';
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  inputClass,
  PageHeader,
  TableWrap,
  Td,
  Th,
} from '../components/UI';

interface AuditItem {
  _id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  ip?: string;
  createdAt: string;
}

export const AuditPage: React.FC = () => {
  const { t } = useI18n();
  const [events, setEvents] = useState<AuditItem[]>([]);
  const [search, setSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('q', search.trim());
      if (entityFilter.trim()) qs.set('entityType', entityFilter.trim());
      const res = await apiFetch<{ events: AuditItem[] } | AuditItem[]>(`/api/admin/audit?${qs.toString()}`);
      setEvents(Array.isArray(res) ? res : res.events || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load audit log.');
    } finally {
      setLoading(false);
    }
  }, [search, entityFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <PageHeader
        eyebrow={t('governance')}
        title={t('auditLogs')}
        subtitle="Immutable, read-only ledger of administrative, academic, admission, examination, and financial events."
        actions={
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" />
            {t('refresh')}
          </Button>
        }
      />

      {error && <div className="mb-4"><Alert tone="error">{error}</Alert></div>}

      <div className="mb-4 grid gap-3 border border-hairline bg-white p-4 sm:grid-cols-3">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
          <input
            className={`${inputClass} pl-9`}
            placeholder="Search by actor email, action, or summary..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <input
          className={inputClass}
          placeholder="Entity type (e.g., User, FeeReceipt)"
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
        />
      </div>

      {loading ? (
        <p className="text-sm text-muted">{t('loading')}</p>
      ) : events.length === 0 ? (
        <EmptyState
          title="No matching audit events"
          description="System mutations and governance events are automatically recorded in this ledger."
        />
      ) : (
        <TableWrap>
          <thead>
            <tr>
              <Th>Timestamp</Th>
              <Th>Actor</Th>
              <Th>Action</Th>
              <Th>Entity</Th>
              <Th>Summary</Th>
            </tr>
          </thead>
          <tbody>
            {events.map((ev) => (
              <tr key={ev._id} className="hover:bg-paper/60">
                <Td className="whitespace-nowrap font-mono text-[11px] text-muted tabular-nums">
                  {new Date(ev.createdAt).toLocaleString('en-IN')}
                </Td>
                <Td className="text-xs">
                  <p className="font-medium text-navy">{ev.actorEmail}</p>
                  <p className="text-[11px] text-muted">{ev.actorRole}</p>
                </Td>
                <Td>
                  <Badge tone="navy">{ev.action}</Badge>
                </Td>
                <Td className="text-xs text-muted">{ev.entityType}</Td>
                <Td className="text-xs text-ink">{ev.summary}</Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}
    </div>
  );
};
