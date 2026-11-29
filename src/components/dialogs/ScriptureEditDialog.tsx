import type { Scripture } from '../../types';
import { Modal } from './Modal';
import { ScriptureEditor } from './ScriptureEditor';

export function ScriptureEditDialog({
  scripture,
  onSave,
  onClose,
}: {
  scripture: Scripture;
  onSave: (s: Scripture) => void;
  onClose: () => void;
}) {
  return (
    <Modal title={`Edit ${scripture.reference}`} onClose={onClose} wide>
      <ScriptureEditor initial={scripture} saveLabel="Save changes" onSave={onSave} />
    </Modal>
  );
}
