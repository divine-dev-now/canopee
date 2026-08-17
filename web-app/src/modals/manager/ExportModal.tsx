// Modale manager pour exporter les missions (période ou sélection) par email, avec téléchargement réel du fichier Excel.
import { useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { useAppData } from '../../context/AppDataContext';
import { downloadMissionsXlsx, downloadMissionsRoutingPdf } from '../../api/exportMissions';
import { ExportMissionsInput } from '../../types';

export function ExportModal({ onClose }: { onClose: () => void }) {
  const { missions, exportMissions, showToast } = useAppData();
  const [tab, setTab] = useState<'period' | 'selection'>('period');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [emails, setEmails] = useState('');
  const [sending, setSending] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const selectedCount = missions.filter((m) => m.checked).length;

  const buildInput = (): ExportMissionsInput => ({
    mode: tab,
    from: tab === 'period' ? from : undefined,
    to: tab === 'period' ? to : undefined,
    missionIds: tab === 'selection' ? missions.filter((m) => m.checked).map((m) => m.id) : undefined,
    emails
  });

  const submit = async () => {
    setSending(true);
    await exportMissions(buildInput());
    setSending(false);
    onClose();
  };

  // Téléchargement RÉEL du fichier (.xlsx généré côté backend, voir
  // api/exportMissions.ts::downloadMissionsXlsx) — distinct de "Envoyer" qui
  // reste une confirmation d'email simulée. Nécessite que le backend tourne.
  const downloadFile = async () => {
    setDownloading(true);
    try {
      await downloadMissionsXlsx(buildInput());
    } catch {
      showToast('Téléchargement impossible — le backend FastAPI doit être démarré pour générer le fichier.');
    } finally {
      setDownloading(false);
    }
  };

  // Routing "Missions en cours" au format PDF (document interne mis en forme).
  const downloadRoutingPdf = async () => {
    setDownloadingPdf(true);
    try {
      await downloadMissionsRoutingPdf(buildInput());
    } catch {
      showToast('Téléchargement impossible — le backend FastAPI doit être démarré pour générer le PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <Modal
      title="Exporter les missions"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-secondary px-5">
            Annuler
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={sending}
            className="btn-premium px-6"
          >
            {sending ? 'Envoi en cours...' : 'Envoyer'}
          </button>
        </>
      }
    >
      <div className="mb-5 flex rounded-xl bg-[#F0F3F0] p-1">
        <button
          type="button"
          onClick={() => setTab('period')}
          className="flex-1 rounded-[9px] py-[9px] text-center text-[12.5px] font-bold transition-colors duration-150"
          style={{ background: tab === 'period' ? '#fff' : 'transparent', color: tab === 'period' ? '#051D15' : '#6B756F' }}
        >
          Par période
        </button>
        <button
          type="button"
          onClick={() => setTab('selection')}
          className="flex-1 rounded-[9px] py-[9px] text-center text-[12.5px] font-bold transition-colors duration-150"
          style={{ background: tab === 'selection' ? '#fff' : 'transparent', color: tab === 'selection' ? '#051D15' : '#6B756F' }}
        >
          Sélection ({selectedCount})
        </button>
      </div>

      {tab === 'period' ? (
        <div className="mb-4 grid grid-cols-2 gap-3.5">
          <div>
            <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Du</label>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="input-premium" />
          </div>
          <div>
            <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Au</label>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="input-premium" />
          </div>
        </div>
      ) : (
        <div className="mb-4 rounded-xl bg-app p-3.5 text-[12.5px] text-ink-muted">
          {selectedCount} mission(s) sélectionnée(s) dans la liste.
        </div>
      )}

      <div className="mb-4">
        <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Destinataire(s)</label>
        <input
          value={emails}
          onChange={(e) => setEmails(e.target.value)}
          placeholder="nom@entreprise.com, ..."
          className="input-premium"
        />
      </div>

      {/* Fichiers réels (générés par le backend) — distincts de "Envoyer" qui reste une confirmation d'email simulée. */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          onClick={downloadFile}
          disabled={downloading}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-border-input bg-white text-[12.5px] font-semibold text-ink transition-colors duration-150 hover:bg-app disabled:opacity-60"
        >
          <Download width={14} height={14} strokeWidth={2.25} />
          {downloading ? 'Génération...' : 'Fichier (.xlsx)'}
        </button>
        <button
          type="button"
          onClick={downloadRoutingPdf}
          disabled={downloadingPdf}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-border-input bg-white text-[12.5px] font-semibold text-ink transition-colors duration-150 hover:bg-app disabled:opacity-60"
        >
          <FileText width={14} height={14} strokeWidth={2.25} />
          {downloadingPdf ? 'Génération...' : 'Routing (.pdf)'}
        </button>
      </div>
    </Modal>
  );
}
