import { useState } from 'react';
import { exportBackup } from '../../application/backup/export-backup';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';

/** Eksport kopii z komunikatem — wspólny dla ekranu kopii i banera na Planie. */
export function useExportBackup() {
  const services = useServices();
  const toast = useToast();
  const [exporting, setExporting] = useState(false);

  const run = async () => {
    setExporting(true);
    try {
      const result = await exportBackup(services);
      if (!result.ok) {
        toast.showError(result.error);
        return;
      }
      if (result.value.outcome === 'saved') {
        toast.show(`Zapisano kopię: ${result.value.fileName}`, 'success');
      }
    } finally {
      setExporting(false);
    }
  };

  return { exporting, run };
}
