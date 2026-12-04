import { useEffect } from 'react';
import { Sheet } from '../components/Sheet';
import { useKeyStatus } from '../hooks';
import { UnlockForm } from '../voice/UnlockForm';

/** Asks for the passphrase, and closes as soon as the key is open. */
export function UnlockSheet({ onClose }: { onClose: () => void }) {
  const status = useKeyStatus();
  useEffect(() => {
    if (status !== 'locked') onClose();
  }, [status, onClose]);

  return (
    <Sheet title="Unlock your key" onClose={onClose}>
      <UnlockForm />
    </Sheet>
  );
}
