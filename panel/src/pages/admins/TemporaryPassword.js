import { Dialog } from 'ui/Dialog';
import { t } from 'ui/i18n';
import { Button } from 'ui/kit';
import { Secret } from 'ui/secrets';

/** `result` is the answer to a new admin or a password reset. */
const TemporaryPassword = ({ result, onClose }) => {
  const name = result.admin.username;
  return (
    <Dialog title={t('Temporary password of {name}', { name })}>
      <Secret value={result.temporary_password}>
        {t(
          'It will not be shown again. Give it to {name} in a safe way. They choose their own password when they sign in.',
          { name }
        )}
      </Secret>
      <div className="actions">
        <Button kind="pri" onClick={onClose}>
          {t('Done')}
        </Button>
      </div>
    </Dialog>
  );
};

export default TemporaryPassword;
